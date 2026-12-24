import { execFile } from "node:child_process";
import { access } from "node:fs/promises";
import { resolve } from "node:path";
import type { MainState } from "../shared/project.ts";

const REMOTE = "origin";
/** How long the remote has to answer. Only a fetch is ever cut: it leaves nothing half done. */
const ANSWERS = 45_000;
const SHOWN = 5;

/** Nobody sits at its terminal: git fails where it would ask for a password or open an editor. */
const ENV = { GIT_TERMINAL_PROMPT: "0", GIT_EDITOR: "true", LC_ALL: "C" };

/** What git says, without its hints, which are commands for a terminal. */
const plain = (said: string) =>
  said
    .split("\n")
    .filter((line) => !line.startsWith("hint:"))
    .map((line) => line.replace(/^(fatal|error): /, ""))
    .join("\n")
    .trim();

export const git = (cwd: string, args: readonly string[], timeout = 0) =>
  new Promise<string>((done, fail) => {
    const env = { ...process.env, ...ENV };
    execFile("git", args, { cwd, env, timeout, maxBuffer: 20_000_000 }, (error, out, said) => {
      if (!error) return done(out.trimEnd());
      const words = error.killed ? "The remote did not answer in time." : plain(said) || plain(out);
      fail(new Error(words || error.message));
    });
  });
const tried = (cwd: string, args: readonly string[]) => git(cwd, args).catch(() => null);
export const wordsOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** The branch that the remote calls its own, or else the usual names. */
async function mainOf(root: string): Promise<string | null> {
  const head = await tried(root, ["symbolic-ref", "--short", `refs/remotes/${REMOTE}/HEAD`]);
  if (head) return head.slice(REMOTE.length + 1);
  for (const name of ["main", "master"])
    if (await tried(root, ["rev-parse", "--verify", "-q", `refs/remotes/${REMOTE}/${name}`]))
      return name;
  return null;
}

const fetchMain = (root: string, branch: string) =>
  git(root, ["fetch", "--quiet", REMOTE, branch], ANSWERS);

/** Where the project's main branch stands. `ask` asks the remote first. */
export async function stateOfMain(root: string, ask: boolean): Promise<MainState | null> {
  const branch = await mainOf(root);
  if (!branch) return null;
  const unreached = ask ? await fetchMain(root, branch).then(() => "", wordsOf) : "";
  const [here, there] = [`refs/heads/${branch}`, `refs/remotes/${REMOTE}/${branch}`];
  const known = await tried(root, ["rev-parse", "--verify", "-q", here]);
  const counts = known
    ? await git(root, ["rev-list", "--left-right", "--count", `${here}...${there}`])
    : `0\t${await git(root, ["rev-list", "--count", there])}`;
  const [ahead = 0, behind = 0] = counts.split("\t").map(Number);
  const log = behind
    ? await git(root, [
        "log",
        `-${SHOWN}`,
        "--format=%h%x09%s",
        ...(known ? [`${here}..${there}`] : [there]),
        "--",
      ])
    : "";
  const coming = log
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [hash = "", ...title] = line.split("\t");
      return { hash, title: title.join("\t") };
    });
  return { branch, ahead, behind, coming, ...(unreached ? { unreached } : {}) };
}

/** The folder that has the branch checked out: the project's own, or one of its worktrees. */
async function folderOf(root: string, branch: string): Promise<string | null> {
  const list = await git(root, ["worktree", "list", "--porcelain"]);
  const place = list
    .split("\n\n")
    .map((entry) => entry.split("\n"))
    .find((lines) => lines.includes(`branch refs/heads/${branch}`));
  return place?.[0]?.slice("worktree ".length) ?? null;
}

const UNDER_WAY = { "rebase-merge": "rebase", "rebase-apply": "rebase", MERGE_HEAD: "merge" };
async function underWay(folder: string): Promise<string | null> {
  for (const [name, act] of Object.entries(UNDER_WAY)) {
    const path = await git(folder, ["rev-parse", "--git-path", name]);
    if (
      await access(resolve(folder, path)).then(
        () => true,
        () => false,
      )
    )
      return act;
  }
  return null;
}

/** Brings the remote's commits in, and leaves everything as it was when they do not fit. */
export async function pull(root: string): Promise<void> {
  const branch = await mainOf(root);
  if (!branch) throw new Error("This project has no remote to pull from.");
  await fetchMain(root, branch);
  const from = `refs/remotes/${REMOTE}/${branch}`;
  const folder = await folderOf(root, branch);
  // No folder shows the branch, so only the branch moves. Git refuses when it has its own commits.
  if (!folder) {
    await git(root, ["fetch", "--quiet", ".", `${from}:refs/heads/${branch}`]);
    return;
  }
  // A rebase has no branch checked out, so this is a merge that the user started.
  const busy = await underWay(folder);
  if (busy) throw new Error(`A ${busy} is under way in ${folder}. Finish it first.`);
  try {
    await git(folder, ["pull", "--quiet", ".", from]);
  } catch (error) {
    const left = await underWay(folder);
    if (!left) throw error;
    const files = await git(folder, ["diff", "--name-only", "--diff-filter=U"]);
    await git(folder, [left, "--abort"]);
    throw new Error(`Your commits conflict with the new ones. Nothing was changed.\n${files}`);
  }
}
