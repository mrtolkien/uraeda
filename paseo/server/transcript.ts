import { lstat, stat } from "node:fs/promises";
import { type AgentPage, type Did, oneLine, sayTool, type Step } from "../shared/run.ts";
import { lineSplitter, readPieces } from "./lines.ts";

/** Of the transcript that Claude Code writes of one agent: what it was asked, did, and answered. */

/** The most that is shown of a prompt, and of each of what a step was given and answered. */
const PROMPT = 20_000;
const PART = 4000;
/** The most of an answer that is data: past it, it is shown as words. */
const DATA = 60_000;
const STEPS = 300;
/** A line past this is left out: a transcript can hold the whole requests that were sent. */
const LINE = 8_000_000;
/** Of a transcript past this, its start and its end are read. */
const WHOLE = 24_000_000;
const HEAD = 65_536;

const cut = (text: string, most: number) => (text.length > most ? `${text.slice(0, most)}…` : text);
/** The end of a long answer of a command says as much as its start. */
const middleCut = (text: string) =>
  text.length > PART ? `${text.slice(0, PART / 2)}\n…\n${text.slice(-PART / 2)}` : text;

/** The harness of a workflow frames the words of its script, each line indented. */
const FRAME = /^\[Workflow harness[^\]]*\][\s\S]*?The computed task text follows:\r?\n/;
const unframed = (prompt: string) => {
  const rest = prompt.replace(FRAME, "");
  return rest === prompt ? prompt : rest.replace(/^ {2}/gm, "");
};

/** An error as one reads it: without the stack under it. */
export const plainError = (error: string) =>
  cut(
    error
      .replace(/^(Error|API Error):\s*/, "")
      .split(/\n\s+at /)[0]!
      .trim()
      .replace(/^[a-z](?=[a-z]* )/, (first) => first.toUpperCase()),
    600,
  );

type Block = Record<string, unknown> & { type?: string };
const blocksOf = (content: unknown): Block[] =>
  typeof content === "string"
    ? [{ type: "text", text: content }]
    : Array.isArray(content)
      ? (content as Block[])
      : [];
const wordsOf = (content: unknown) =>
  blocksOf(content)
    .map((block) =>
      block.type === "text" ? String(block.text) : block.type === "image" ? "[A picture]" : "",
    )
    .filter(Boolean)
    .join("\n");

function given(name: string, input: unknown): string {
  const entries = Object.entries((input ?? {}) as Record<string, unknown>);
  if (name === "Bash") return String((input as { command?: unknown })?.command ?? "");
  if (entries.length === 1 && typeof entries[0]![1] === "string") return entries[0]![1];
  return entries
    .map(([key, value]) => `${key}: ${typeof value === "string" ? value : JSON.stringify(value)}`)
    .join("\n");
}

interface Kept extends Step {
  input?: string;
  result?: string;
}

interface Entry {
  type?: string;
  uuid?: string;
  timestamp?: string;
  isMeta?: boolean;
  isApiErrorMessage?: boolean;
  message?: { content?: unknown; stop_reason?: string | null };
}

interface Output {
  id: string;
  data: unknown;
  error?: string;
}

/** Takes the lines of a transcript, one after the other. */
function collector() {
  const steps = new Map<string, Kept>();
  let earlier = 0;
  let prompt: string | undefined;
  /** The data that the script asked for, and whether it was taken. */
  let output: Output | undefined;
  let apiError: string | undefined;
  /** The words that ended its last turn. */
  let last: { id: string; words: string } | undefined;
  let from: string | undefined;
  let to: string | undefined;

  const add = (step: Kept) => {
    steps.set(step.id, step);
    if (steps.size <= STEPS) return;
    steps.delete(steps.keys().next().value!);
    earlier += 1;
  };

  const back = (block: Block) => {
    const id = String(block.tool_use_id);
    const result = wordsOf(block.content);
    if (output?.id === id) {
      if (block.is_error) output.error = result;
      return;
    }
    const step = steps.get(id);
    if (!step) return;
    step.result = middleCut(result);
    if (block.is_error) step.failed = true;
  };

  const asked = ({ message, isMeta }: Entry) => {
    for (const block of blocksOf(message?.content)) {
      if (block.type === "tool_result") back(block);
      else if (block.type === "text" && !isMeta) prompt ??= unframed(String(block.text));
    }
  };

  const answered = ({ uuid = "", message, isApiErrorMessage }: Entry) => {
    const content = message?.content;
    if (isApiErrorMessage) {
      apiError = plainError(wordsOf(content));
      return;
    }
    apiError = undefined;
    for (const [index, block] of blocksOf(content).entries()) {
      if (block.type === "text" && String(block.text).trim()) {
        const words = String(block.text).trim();
        const id = `${uuid}-${index}`;
        add({ id, kind: "words", words: cut(words, PART) });
        last = message?.stop_reason === "end_turn" ? { id, words } : undefined;
      } else if (block.type === "tool_use") {
        const name = String(block.name);
        const id = String(block.id);
        last = undefined;
        if (name === "StructuredOutput") output = { id, data: block.input };
        else add({ id, ...sayTool(name, block.input), input: middleCut(given(name, block.input)) });
      }
    }
  };

  return {
    take(line: string) {
      // The requests that were sent are kept beside the conversation by some setups: no part of it.
      if (!line || line.startsWith('{"type":"api-request')) return;
      let entry: Entry;
      try {
        entry = JSON.parse(line);
      } catch {
        return;
      }
      if (entry.type !== "user" && entry.type !== "assistant") return;
      from ??= entry.timestamp;
      to = entry.timestamp ?? to;
      if (entry.type === "user") asked(entry);
      else answered(entry);
    },
    result: () =>
      summed({ steps: [...steps.values()], earlier, prompt, output, last, apiError, from, to }),
  };
}

/** What the lines said, once they are all taken. */
function summed(all: {
  steps: Kept[];
  earlier: number;
  prompt: string | undefined;
  output: Output | undefined;
  apiError: string | undefined;
  last: { id: string; words: string } | undefined;
  from: string | undefined;
  to: string | undefined;
}) {
  const { steps, earlier, output, last, from, to } = all;
  let answer: AgentPage["answer"];
  if (output && output.error === undefined) {
    const written = JSON.stringify(output.data);
    answer =
      written.length > DATA
        ? { words: cut(written, DATA) }
        : { data: output.data as NonNullable<AgentPage["answer"]>["data"] };
  } else if (last) {
    answer = { words: cut(last.words, DATA) };
    steps.splice(
      steps.findIndex(({ id }) => id === last.id),
      1,
    );
  }
  const why = all.apiError ?? (output?.error ? plainError(output.error) : undefined);
  const lastStep = steps.filter(({ kind }) => kind !== "words").at(-1);
  const doing: Did | undefined = output
    ? sayTool("StructuredOutput", {})
    : lastStep && { kind: lastStep.kind as Did["kind"], words: oneLine(lastStep.words) };
  return { prompt: cut(all.prompt ?? "", PROMPT), steps, earlier, answer, why, doing, from, to };
}

export type Transcript = ReturnType<typeof summed>;

/** Only a file of its own: a link could lead anywhere, and anything else could keep a read waiting. */
export async function fileAt(path: string) {
  const found = await lstat(path).catch(() => null);
  return found?.isFile() ? found : null;
}

/** `partly`: its middle was not read, so how many steps are left out is not known. */
export async function readTranscript(
  path: string,
): Promise<(Transcript & { partly?: true }) | null> {
  const found = await fileAt(path);
  if (!found) return null;
  const { take, result } = collector();
  const whole = found.size <= WHOLE;
  if (!whole) {
    // Its first lines say what it was asked.
    await readPieces(path, 0, HEAD * 16, lineSplitter(take, LINE));
  }
  await readPieces(path, whole ? 0 : found.size - WHOLE, found.size, lineSplitter(take, LINE));
  return whole ? result() : { ...result(), partly: true };
}

/** What a row says of an agent, without reading all of its transcript. */
export interface Summary {
  from?: string | undefined;
  to?: string | undefined;
  doing?: Did | undefined;
  why?: string | undefined;
}

const TAIL = 256_000;
const FAR = 4_000_000;
/** The most transcripts whose summaries are kept, in memory alone, so that each is read once. */
const REMEMBERED = 1000;

const summaries = new Map<string, { as: string; summary: Summary }>();
const starts = new Map<string, string>();

function remember<Value>(kept: Map<string, Value>, key: string, value: Value) {
  kept.delete(key);
  kept.set(key, value);
  if (kept.size > REMEMBERED) kept.delete(kept.keys().next().value!);
}

async function startOf(path: string, size: number): Promise<string | undefined> {
  const known = starts.get(path);
  if (known) return known;
  let head = "";
  await readPieces(path, 0, Math.min(size, HEAD), (piece) => (head += piece.toString("utf8")));
  // In the words of a message the quotes are escaped, so only a field of a line matches.
  let start: string | undefined = /"timestamp":"([^"]+)"/.exec(head)?.[1];
  // Its first line is longer than what was read: its note beside it was written as it started.
  start ??= await stat(path.replace(/\.jsonl$/, ".meta.json")).then(
    (note) => note.mtime.toISOString(),
    () => undefined,
  );
  if (start) remember(starts, path, start);
  return start;
}

/** When an agent started and last wrote, and its last step, from the end of its transcript. */
export async function summaryOf(path: string): Promise<Summary> {
  const found = await fileAt(path);
  if (!found) return {};
  const { size } = found;
  const as = `${size}:${found.mtimeMs}`;
  const known = summaries.get(path);
  if (known?.as === as) return known.summary;
  let seen: Transcript | undefined;
  // Further back when the end holds no step: one long result can fill it.
  for (let far = TAIL; ; far *= 4) {
    const { take, result } = collector();
    await readPieces(path, Math.max(0, size - far), size, lineSplitter(take, LINE));
    seen = result();
    if (seen.doing || far >= Math.min(size, FAR)) break;
  }
  const summary = {
    from: await startOf(path, size),
    to: seen.to,
    doing: seen.doing,
    why: seen.why,
  };
  remember(summaries, path, { as, summary });
  return summary;
}
