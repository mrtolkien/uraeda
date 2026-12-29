import { z } from "zod";
import type { Question } from "./inbox.ts";
import { listOf, type Metadata } from "./stored.ts";

export const FINAL_TOOL = "final_reply";
/** The last replies that the agent gave with the tool. Only the server side writes them. */
export const REPLIES = "uraeda.replies";

const optionSchema = z.object({
  answer: z.string().min(1).max(60).describe("The answer itself, in one to five words"),
  effect: z
    .string()
    .min(1)
    .max(240)
    .describe("What then happens to the user, in one sentence with real names and values"),
  recommended: z
    .string()
    .max(160)
    .optional()
    .describe("On the one answer you would pick, which goes first: why, in under fifteen words"),
});

const askedSchema = z.object({
  question: z
    .string()
    .min(1)
    .max(200)
    .describe("One question, short, clear with nothing else read"),
  why: z
    .string()
    .max(400)
    .optional()
    .describe(
      "The one fact that it takes to decide, when the question and the answers do not say it",
    ),
  holds: z
    .string()
    .max(60)
    .optional()
    .describe("How far the answer reaches: “For this feature only”, “For every project”"),
  options: z.array(optionSchema).min(2).max(4),
});

const pictureSchema = z.object({
  path: z.string().max(2000).describe("Its path, in the project or whole"),
  title: z.string().max(60).optional().describe("Two to four words: “Before”, “On a phone”"),
});

const measureSchema = z.object({
  name: z.string().min(1).max(80),
  before: z.number().min(0),
  after: z.number().min(0),
  unit: z.string().max(20).optional().describe("ms, MB, lines"),
});

const changeSchema = z.object({
  where: z.string().min(1).max(200).describe("The file or the rule"),
  before: z.string().max(4000).describe("The words as they were. Empty for a new text"),
  after: z.string().max(4000).describe("The words as they are now. Empty for a text that is gone"),
});

export const finalInput = z.object({
  headline: z
    .string()
    .min(1)
    .max(120)
    .describe("Where it stands now, as one sentence. Your turn then ends with these same words"),
  lead: z
    .string()
    .max(300)
    .optional()
    .describe("What they do with it now: what to open, or what goes on by itself. One sentence"),
  questions: z
    .array(askedSchema)
    .max(6)
    .optional()
    .describe("Decisions that only the user can take. Not one that you asked already"),
  pictures: z
    .array(pictureSchema)
    .max(24)
    .optional()
    .describe("What it looks like now. Two of them stand side by side, such as before and after"),
  measures: z
    .array(measureSchema)
    .max(8)
    .optional()
    .describe("Numbers that you measured before and after, drawn as bars"),
  result: z
    .string()
    .max(12_000)
    .optional()
    .describe(
      "What they could not have predicted, in Markdown: what came out, what surprised you, what they will meet. A comparison is a table",
    ),
  changes: z
    .array(changeSchema)
    .max(8)
    .optional()
    .describe("Texts whose exact words matter to them, such as a rule: drawn as a diff"),
  missing: z
    .array(z.string().min(1).max(400))
    .max(8)
    .optional()
    .describe("What is not there, not tested, or could go wrong, one fact each"),
});
export type Final = z.output<typeof finalInput>;

const { questions: _, ...shown } = finalInput.shape;
const replies = listOf(
  z.object({
    id: z.string(),
    at: z.string(),
    /** When its turn started. */
    from: z.string().optional(),
    /** The turn did not end with its headline, so no reply of the chat shows it. */
    loose: z.boolean().optional(),
    ...shown,
  }),
);
export type FinalReply = z.output<typeof replies>[number];

export const readReplies = (metadata: Metadata): FinalReply[] =>
  replies.safeParse(metadata[REPLIES]).data ?? [];

/** Every device reads them all at each change of one: the chat keeps the older ones, folded. */
const KEPT = 12;

/** A second one in the same turn takes the place of the first. */
export const withReply = (
  list: readonly FinalReply[],
  reply: FinalReply,
  from: string,
): FinalReply[] => [...list.filter(({ at }) => !isIn(from, at)), reply].slice(-KEPT);

/** Whether it was given in the turn that started then. */
export const isIn = (from: string | undefined, at: string) =>
  from !== undefined && Date.parse(at) >= Date.parse(from);

const bare = (text: string) =>
  text
    .replace(/[*_`#>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!…]+$/, "")
    .toLowerCase();

/**
 * What a reply of the chat says after the headline, or null when it is not that reply. A reply that
 * is still written starts to be it with its first words.
 */
export function afterHeadline(headline: string, text: string, whole = true): string | null {
  const [first = "", ...rest] = text.trim().split(/\n\s*\n/);
  const [wanted, said] = [bare(headline), bare(first)];
  if (!said) return null;
  if (said === wanted) return rest.join("\n\n").trim();
  return !whole && !rest.length && wanted.startsWith(said) ? "" : null;
}

/** The reply that a text of the chat ends its turn with: two can have one headline, and time tells them apart. */
export function finalOf(
  list: readonly FinalReply[],
  text: string,
  { at, whole = true }: { at: number; whole?: boolean },
): { final: FinalReply; rest: string } | null {
  let found: { final: FinalReply; rest: string; away: number } | null = null;
  for (const final of list) {
    const rest = afterHeadline(final.headline, text, whole);
    const away = Math.abs(Date.parse(final.at) - at);
    if (rest !== null && (!found || away <= found.away)) found = { final, rest, away };
  }
  return found && { final: found.final, rest: found.rest };
}

/** Says of the reply of a turn that ended whether the chat shows it. */
export const withShown = (
  list: readonly FinalReply[],
  from: string | undefined,
  text: string,
): FinalReply[] =>
  list.map((one) =>
    isIn(from, one.at) && afterHeadline(one.headline, text) === null
      ? { ...one, loose: true }
      : one,
  );

/** Its questions, as the inbox keeps them: they can be answered there too. */
export const questionsOf = (
  { questions = [] }: Final,
  { id, at }: { id: string; at: string },
): Question[] =>
  questions.map(({ question, why = "", holds, options }, index) => ({
    kind: "question",
    id: `${id}-${index}`,
    at,
    question,
    why,
    context: "",
    ...(holds ? { holds } : {}),
    reply: id,
    options: options.map((option) => ({ ...option, pros: [], cons: [] })),
  }));

/** One bar of a measure, as a part of the longer one. */
export const barsOf = ({ before, after }: { before: number; after: number }) => {
  const most = Math.max(before, after) || 1;
  return { before: before / most, after: after / most };
};

type Piece = { text: string; kind: "same" | "gone" | "new" };
const WORDS = /\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu;
/** Two texts of more words than this are shown one after the other: comparing them takes too long. */
const LONGEST = 900;

/** The words of a text that changed: what is gone, what is new, and what stayed around them. */
export function wordsChanged(before: string, after: string): Piece[] {
  const [a, b] = [before.match(WORDS) ?? [], after.match(WORDS) ?? []];
  if (!a.length || !b.length || a.length > LONGEST || b.length > LONGEST)
    return joined([
      { text: before, kind: "gone" },
      { text: after, kind: "new" },
    ]);
  const long = a.map(() => new Uint16Array(b.length + 1));
  long.push(new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      long[i]![j] =
        a[i] === b[j] ? long[i + 1]![j + 1]! + 1 : Math.max(long[i + 1]![j]!, long[i]![j + 1]!);
  const pieces: Piece[] = [];
  let [i, j] = [0, 0];
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      pieces.push({ text: a[i++]!, kind: "same" });
      j++;
    } else if (j >= b.length || (i < a.length && long[i + 1]![j]! >= long[i]![j + 1]!))
      pieces.push({ text: a[i++]!, kind: "gone" });
    else pieces.push({ text: b[j++]!, kind: "new" });
  }
  return joined(pieces);
}

/** A space that stayed between two changed words belongs to both, so that a phrase reads whole. */
function joined(pieces: readonly Piece[]): Piece[] {
  const runs: Piece[] = [];
  let [gone, fresh] = ["", ""];
  const flush = () => {
    // The space around a changed phrase is not a part of what changed.
    const before = [gone, fresh].every((text) => !text || /^\s/.test(text))
      ? (/^\s*/.exec(gone || fresh)?.[0] ?? "")
      : "";
    if (before) runs.push({ text: before, kind: "same" });
    gone = gone.slice(before.length);
    fresh = fresh.slice(before.length);
    const after = /\s*$/.exec(fresh || gone)?.[0] ?? "";
    if (gone.trimEnd()) runs.push({ text: gone.trimEnd(), kind: "gone" });
    if (fresh.trimEnd()) runs.push({ text: fresh.trimEnd(), kind: "new" });
    if (after) runs.push({ text: after, kind: "same" });
    [gone, fresh] = ["", ""];
  };
  pieces.forEach(({ text, kind }, index) => {
    const next = pieces[index + 1];
    if (kind === "gone") gone += text;
    else if (kind === "new") fresh += text;
    else if ((gone || fresh) && /^\s+$/.test(text) && next && next.kind !== "same") {
      gone += text;
      fresh += text;
    } else {
      flush();
      const last = runs.at(-1);
      if (last?.kind === "same") last.text += text;
      else runs.push({ text, kind });
    }
  });
  flush();
  return runs.filter(({ text }) => text);
}
