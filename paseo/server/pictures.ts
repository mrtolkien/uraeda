import type { PluginServerContext } from "@getpaseo/plugin/server";
import { createHash } from "node:crypto";
import { readFile, realpath, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, extname, resolve } from "node:path";
import { listPictures, readChatPicture } from "../shared/pictures.ts";
import { LARGEST, PICTURES } from "./report.ts";
import { FINAL_TOOL, finalInput, isIn, readReplies } from "../shared/final.ts";
import type { Metadata } from "../shared/stored.ts";
import { readTurn } from "../shared/turn.ts";
import { sessionOf } from "./session.ts";
import type { Paseo } from "./store.ts";

/** A row of a chat, as much as this reads of it. */
export interface Row {
  type: string;
  text?: string;
  images?: readonly { path: string; fileName?: string }[];
  name?: string;
  detail?: { type: string; filePath?: string; input?: unknown };
}

/** `![words](target)`, `[words](target)`, and a path between backticks. */
const NAMED = /\]\(\s*<([^>\n]+)>\s*\)|\]\(\s*([^()\s]+)\s*\)|`([^`\n]+)`/g;
/** Where Paseo writes the pictures that a tool gave, to show them in the chat. */
const SHOWN = /[\\/]paseo-attachments[\\/]/;
const SAID = /(?:send_user_message|ask_user_question)$/;

const FINAL = new RegExp(`${FINAL_TOOL}$`);

const isPicture = (path: string) => Boolean(PICTURES[extname(path).toLowerCase()]);

/** The file that a text names, or null for what is not a picture of this machine. */
function fileOf(target: string, cwd: string): string | null {
  let path = target.trim();
  if (/^file:\/\//i.test(path)) path = decoded(path.slice(7));
  else if (/^[a-z][\w+.-]+:/i.test(path)) return null;
  else path = decoded(path);
  if (!isPicture(path) || /[*?{}$<>]/.test(path)) return null;
  return resolve(cwd, path.replace(/^~(?=\/)/, homedir()));
}
/** The files that a tool can mean, which gives a name as it is: `$1.png` and `a%20b.png` are names too. */
function filesOf(target: string, cwd: string): string[] {
  const plain = /^[a-z][\w+.-]+:/i.test(target) || !isPicture(target) ? [] : [resolve(cwd, target)];
  const read = fileOf(target, cwd);
  return [...new Set([...plain, ...(read ? [read] : [])])];
}
const decoded = (path: string) => {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
};

const textOf = ({ type, text, name, detail }: Row): string => {
  if (type === "assistant_message") return text ?? "";
  if (type !== "tool_call" || !SAID.test(name ?? "")) return "";
  const { message = "", context = "" } = (detail?.input ?? {}) as Record<string, string>;
  return `${message}\n${context}`;
};

/**
 * The pictures that a chat holds, in the order in which they come, each once: what the user
 * attached, what a tool showed, what the agent read, wrote, or edited, and what it named.
 */
export const picturesIn = (rows: readonly Row[], cwd: string): string[] => [
  ...new Set(
    foundIn(rows, cwd)
      .filter((one) => !one.shownInstead)
      .map(({ path }) => path),
  ),
];

const copiesIn = (rows: readonly Row[], cwd: string) =>
  new Set(foundIn(rows, cwd).flatMap(({ path, shownInstead }) => (shownInstead ? [path] : [])));

/** Each picture that a row names. A copy of Paseo's has the file that it shows in `of`. */
function foundIn(rows: readonly Row[], cwd: string) {
  const found: { path: string; of?: string; shownInstead?: boolean }[] = [];
  /** The reads whose picture can still be shown under another name. */
  let reads: typeof found = [];
  for (const row of rows) {
    if (row.type === "user_message") {
      reads = [];
      for (const { path } of row.images ?? []) found.push({ path });
    }
    const { type, filePath, input } = row.detail ?? {};
    if (row.type === "tool_call" && FINAL.test(row.name ?? "")) {
      const { data = [] } = finalInput.shape.pictures.safeParse(Object(input).pictures);
      for (const one of data) for (const path of filesOf(one.path, cwd)) found.push({ path });
    }
    if (filePath && isPicture(filePath) && /^(read|write|edit)$/.test(type ?? "")) {
      const one = { path: resolve(cwd, filePath) };
      found.push(one);
      if (type === "read") reads.push(one);
    }
    for (const [, angled, plain, quoted] of textOf(row).matchAll(NAMED)) {
      const path = fileOf(angled ?? plain ?? quoted!, cwd);
      if (!path) continue;
      // Paseo shows what was read as a copy of its own: the two are one picture.
      const read = SHOWN.test(path) ? reads.shift() : undefined;
      if (read) read.shownInstead = true;
      found.push({ path, ...(read ? { of: read.path } : {}) });
    }
  }
  return found;
}

/** The pictures that a text shows. One that it only names is not in sight. */
const EMBEDDED = /!\[[^\]]*\](\(\s*(?:<[^>\n]+>|[^()\s]+)\s*\))/g;
const shownIn = (row: Row): Row => ({
  ...row,
  ...(row.type === "assistant_message"
    ? { text: [...(row.text ?? "").matchAll(EMBEDDED)].map(([whole]) => whole).join("\n") }
    : {}),
});

/**
 * Of the rows of a turn that is over, the pictures that nobody sees without a press: Paseo folds all
 * that is above its last reply into one line. Those that a final reply shows are `given`.
 */
export function foldedIn(
  rows: readonly Row[],
  cwd: string,
  given: readonly string[] = [],
): string[] {
  const last = rows.findLastIndex(({ type }) => type === "assistant_message");
  if (last < 0) return [];
  const isSeen = ({ type }: Row, at: number) => type === "user_message" || at === last;
  const seen = new Set([...picturesIn(rows.filter(isSeen).map(shownIn), cwd), ...given]);
  const folded = foundIn(rows, cwd).filter(
    ({ path, of, shownInstead }) => !shownInstead && !seen.has(path) && !(of && seen.has(of)),
  );
  return [...new Set(folded.map(({ path }) => path))];
}

/** A picture that is there and can be shown, or null, also for a link that leads to something else. */
async function fileAt(path: string) {
  try {
    if (!isPicture(await realpath(path))) return null;
    const file = await stat(path);
    return file.isFile() && file.size <= LARGEST ? { size: file.size, at: file.mtimeMs } : null;
  } catch {
    return null;
  }
}

/** The same files without links in their folders: an agent can name one either way. */
const realOf = (paths: readonly string[]) =>
  Promise.all(paths.map((path) => realpath(path).catch(() => path)));

/** Without the copies, byte for byte, of one before: an agent can save a picture in two places. */
async function unlike<One extends { path: string; size: number }>(all: One[]) {
  const sizes = new Map<number, number>();
  for (const { size } of all) sizes.set(size, (sizes.get(size) ?? 0) + 1);
  const marks = await Promise.all(
    all.map(async ({ path, size }) => {
      // Only those of one size can be alike: the others are not read.
      if (sizes.get(size)! < 2) return path;
      const bytes = await readFile(path).catch(() => null);
      return bytes ? createHash("sha1").update(bytes).digest("hex") : path;
    }),
  );
  return all.filter((_, at) => marks.indexOf(marks[at]!) === at);
}

/** What the end of the chat shows of the last turn, once that is over. */
async function folded(rows: readonly Row[], cwd: string, metadata: Metadata): Promise<string[]> {
  const { from } = readTurn(metadata) ?? {};
  // Only the reply of this turn: another one can have shown a file that was written again since.
  const given = readReplies(metadata)
    .filter(({ at }) => isIn(from, at))
    .flatMap(({ pictures = [] }) => pictures)
    .flatMap(({ path }) => filesOf(path, cwd));
  return foldedIn(rows, cwd, [...given, ...(await realOf(given))]);
}

export function answerPictures(server: PluginServerContext) {
  /** What was listed for each session: nothing else of the disk can be asked for. */
  const listed = new Map<string, Set<string>>();
  /** The reads that a copy of Paseo's shows in their place: their rows need no picture. */
  const copied = new Map<string, Set<string>>();

  const list = async (agentId: string, paseo: Paseo, isFolded = false) => {
    const { cwd, metadata } = await sessionOf(paseo, agentId);
    if (isFolded && !readTurn(metadata)?.to) return [];
    // A limit of zero is the whole chat.
    const { entries } = await paseo.agents.ref(agentId).timeline.refetch({
      direction: "tail",
      ...(isFolded ? { limit: 1, wholeTurns: true } : { limit: 0 }),
    });
    const rows = entries.map(({ item }) => item as Row);
    const names = new Map(
      rows.flatMap(({ images = [] }) => images.map(({ path, fileName }) => [path, fileName])),
    );
    if (!isFolded) copied.set(agentId, copiesIn(rows, cwd));
    const paths = isFolded ? await folded(rows, cwd, metadata) : picturesIn(rows, cwd);
    const found = await Promise.all(
      [...new Set(paths)].map(async (path) => {
        const file = await fileAt(path);
        return file && { path, ...file, name: names.get(path) ?? basename(path) };
      }),
    );
    const there = await unlike(found.filter((one) => one !== null));
    // A view that is open has the list as it was: what it names stays readable.
    const allowed = listed.get(agentId) ?? new Set<string>();
    // One that is the copy of another is not listed, and its own row still shows it.
    for (const one of found) if (one) allowed.add(one.path);
    listed.set(agentId, allowed);
    return there;
  };
  server.handle(listPictures, ({ agentId, folded }, { paseo }) => list(agentId, paseo, folded));

  /** A row of the chat asks for its picture before anything listed it. Several do so at once. */
  const listing = new Map<string, Promise<unknown>>();
  const listOnce = (agentId: string, paseo: Paseo) => {
    const now = listing.get(agentId) ?? list(agentId, paseo);
    listing.set(agentId, now);
    return now.finally(() => {
      if (listing.get(agentId) === now) listing.delete(agentId);
    });
  };

  server.handle(readChatPicture, async ({ agentId, path: named }, { paseo }) => {
    const session = await sessionOf(paseo, agentId).catch(() => null);
    const names = session ? filesOf(named, session.cwd) : [];
    const there = await Promise.all(names.map(fileAt));
    const files = names.filter((_, at) => there[at]);
    const allowed = () => files.find((file) => listed.get(agentId)?.has(file));
    // The whole chat is read for it, so not for one that is known to have nothing to show.
    const isKnown = () => Boolean(allowed()) || files.every((one) => copied.get(agentId)?.has(one));
    // A list that was already being made can be from before it came.
    const wasListing = listing.has(agentId);
    if (!isKnown()) await listOnce(agentId, paseo);
    if (!isKnown() && wasListing) await listOnce(agentId, paseo);
    const path = allowed();
    if (!path) return null;
    const type = PICTURES[extname(path).toLowerCase()]!;
    return `data:${type};base64,${(await readFile(path)).toString("base64")}`;
  });
}
