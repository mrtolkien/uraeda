import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { git } from "./git.ts";

const NOTES = "AGENTS.local.md";
const ANSWERS = 5_000;

const told = (path: string, text: string) =>
  `The user's own notes for this repository on this machine, kept out of git. They bind like the repository's AGENTS.md. This is the whole of ${path}: do not read it again.\n\n${text}`;

/** The folder of the session, then the main checkout: a new worktree never has a file that git ignores. */
async function checkoutsOf(cwd: string): Promise<string[]> {
  const [own, all] = await Promise.all([
    git(cwd, ["rev-parse", "--show-toplevel"], ANSWERS),
    git(cwd, ["worktree", "list", "--porcelain"], ANSWERS),
  ]);
  const [main = ""] = all.split("\n");
  return [...new Set([own, main.replace(/^worktree /, "")])];
}

/** What the user wrote in `AGENTS.local.md`, for a session that starts. Nothing here stops a start. */
export async function localNotes(cwd: string): Promise<string[]> {
  for (const folder of await checkoutsOf(cwd).catch(() => [])) {
    const path = join(folder, NOTES);
    const text = await readFile(path, "utf8").catch(() => "");
    if (text.trim()) return [told(path, text.trim())];
  }
  return [];
}
