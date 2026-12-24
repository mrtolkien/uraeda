import type { PluginServerContext } from "@getpaseo/plugin/server";
import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, extname, resolve } from "node:path";
import { listPictures, readChatPicture } from "../shared/pictures.ts";
import { LARGEST, PICTURES } from "./report.ts";
import { sessionOf } from "./session.ts";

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
export function picturesIn(rows: readonly Row[], cwd: string): string[] {
  const found: { path: string; shownInstead?: boolean }[] = [];
  /** The reads whose picture can still be shown under another name. */
  let reads: typeof found = [];
  for (const row of rows) {
    if (row.type === "user_message") {
      reads = [];
      for (const { path } of row.images ?? []) found.push({ path });
    }
    const { type, filePath } = row.detail ?? {};
    if (filePath && isPicture(filePath) && /^(read|write|edit)$/.test(type ?? "")) {
      const one = { path: resolve(cwd, filePath) };
      found.push(one);
      if (type === "read") reads.push(one);
    }
    for (const [, angled, plain, quoted] of textOf(row).matchAll(NAMED)) {
      const path = fileOf(angled ?? plain ?? quoted!, cwd);
      if (!path) continue;
      // Paseo shows what was read as a copy of its own: the two are one picture.
      if (SHOWN.test(path)) {
        const read = reads.shift();
        if (read) read.shownInstead = true;
      }
      found.push({ path });
    }
  }
  return [...new Set(found.filter((one) => !one.shownInstead).map((one) => one.path))];
}

/** A picture that is there and can be shown, or null. */
const fileAt = (path: string) =>
  stat(path).then(
    (file) =>
      file.isFile() && file.size <= LARGEST ? { size: file.size, at: file.mtimeMs } : null,
    () => null,
  );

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

export function answerPictures(server: PluginServerContext) {
  /** What was listed for each session: nothing else of the disk can be asked for. */
  const listed = new Map<string, Set<string>>();

  server.handle(listPictures, async ({ agentId }, { paseo }) => {
    const { cwd } = await sessionOf(paseo, agentId);
    // A limit of zero is the whole chat.
    const { entries } = await paseo.agents
      .ref(agentId)
      .timeline.refetch({ direction: "tail", limit: 0 });
    const rows = entries.map(({ item }) => item as Row);
    const names = new Map(
      rows.flatMap(({ images = [] }) => images.map(({ path, fileName }) => [path, fileName])),
    );
    const found = await Promise.all(
      picturesIn(rows, cwd).map(async (path) => {
        const file = await fileAt(path);
        return file && { path, ...file, name: names.get(path) ?? basename(path) };
      }),
    );
    const there = await unlike(found.filter((one) => one !== null));
    // A view that is open has the list as it was: what it names stays readable.
    const allowed = listed.get(agentId) ?? new Set<string>();
    for (const { path } of there) allowed.add(path);
    listed.set(agentId, allowed);
    return there;
  });

  server.handle(readChatPicture, async ({ agentId, path }) => {
    if (!listed.get(agentId)?.has(path) || !(await fileAt(path))) return null;
    const type = PICTURES[extname(path).toLowerCase()]!;
    return `data:${type};base64,${(await readFile(path)).toString("base64")}`;
  });
}
