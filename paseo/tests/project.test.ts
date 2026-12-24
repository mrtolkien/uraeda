import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, beforeEach, test } from "node:test";
import { pull, stateOfMain } from "../server/git.ts";
import { fits, iconsOf, socketOf } from "../server/icon.ts";

const folder = mkdtempSync(join(tmpdir(), "a project-"));
process.env.GIT_CONFIG_GLOBAL = join(folder, "gitconfig");
process.env.GIT_CONFIG_NOSYSTEM = "1";
after(() => rmSync(folder, { recursive: true }));

let [here, there] = ["", ""];
let count = 0;
const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", args, { cwd, encoding: "utf8", stdio: "pipe" }).trim();
const commit = (cwd: string, file: string, text: string, title = file) => {
  writeFileSync(join(cwd, file), text);
  git(cwd, "add", "-A");
  git(cwd, "commit", "-qm", title);
};
const configure = (more = "") =>
  writeFileSync(
    join(folder, "gitconfig"),
    `[user]\n name = Test\n email = test@example.com\n[init]\n defaultBranch = main\n${more}`,
  );

/** `there` pushes to a remote, and `here` is the project. */
beforeEach(() => {
  configure();
  const at = join(folder, `${count++}`);
  [here, there] = [join(at, "here"), join(at, "there")];
  mkdirSync(at);
  git(at, "init", "-q", "--bare", "remote.git");
  git(at, "clone", "-q", "remote.git", "there");
  commit(there, "a", "1");
  git(there, "push", "-q", "origin", "main");
  git(at, "clone", "-q", "remote.git", "here");
});
const arrives = (file: string, text: string, title?: string) => {
  commit(there, file, text, title);
  git(there, "push", "-q", "origin", "main");
};

test("the state says what the remote has more, once it is asked", async () => {
  arrives("b", "1", "Adds b");
  assert.equal((await stateOfMain(here, false))?.behind, 0);
  const state = await stateOfMain(here, true);
  assert.deepEqual([state?.branch, state?.behind, state?.ahead], ["main", 1, 0]);
  assert.equal(state?.coming[0]?.title, "Adds b");
});

test("a project without a remote has nothing to pull, and one that is away says so", async () => {
  git(there, "remote", "remove", "origin");
  assert.equal(await stateOfMain(there, true), null);
  rmSync(join(here, "../remote.git"), { recursive: true });
  assert.ok((await stateOfMain(here, true))?.unreached);
});

test("a pull brings the commits in, and keeps files that are not committed", async () => {
  arrives("b", "1");
  writeFileSync(join(here, "a"), "mine");
  await pull(here);
  assert.equal(readFileSync(join(here, "b"), "utf8"), "1");
  assert.equal(readFileSync(join(here, "a"), "utf8"), "mine");
  assert.equal((await stateOfMain(here, false))?.behind, 0);
});

test("a pull moves main while the project is on another branch", async () => {
  git(here, "switch", "-qc", "work");
  arrives("b", "1");
  await pull(here);
  assert.equal(git(here, "rev-parse", "main"), git(there, "rev-parse", "main"));
  assert.equal(git(here, "branch", "--show-current"), "work");
});

test("a pull goes to the worktree that has main", async () => {
  git(here, "switch", "-qc", "work");
  git(here, "worktree", "add", "-q", "../tree", "main");
  arrives("b", "1");
  await pull(here);
  assert.equal(readFileSync(join(here, "../tree/b"), "utf8"), "1");
});

test("commits of one's own are kept as git is set, and refused when it is not set", async () => {
  commit(here, "own", "1");
  arrives("b", "1");
  await assert.rejects(pull(here), {
    message: "Need to specify how to reconcile divergent branches.",
  });
  configure("[pull]\n rebase = true\n");
  await pull(here);
  const state = await stateOfMain(here, false);
  assert.deepEqual([state?.behind, state?.ahead], [0, 1]);
});

test("a pull that conflicts leaves everything as it was", async () => {
  for (const settings of [
    "[pull]\n rebase = true\n[rebase]\n autostash = true\n",
    "[pull]\n rebase = false\n",
  ]) {
    configure(settings);
    commit(here, "c", `mine ${settings}`);
    arrives("c", `theirs ${settings}`);
    appendFileSync(join(here, "a"), "not committed");
    const before = [git(here, "rev-parse", "HEAD"), git(here, "status", "--porcelain")];
    await assert.rejects(pull(here), /conflict.*Nothing was changed\.\nc$/s);
    assert.deepEqual([git(here, "rev-parse", "HEAD"), git(here, "status", "--porcelain")], before);
    assert.equal(git(here, "branch", "--show-current"), "main");
    git(here, "reset", "-q", "--hard", "origin/main");
  }
});

const png = (width: number, height: number) => {
  const bytes = Buffer.alloc(40);
  bytes.write("\u0089PNG\r\n\u001a\n", "latin1");
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
};

test("the icons of a project are its pictures with such a name, each one once", async () => {
  mkdirSync(join(here, "app"));
  writeFileSync(join(here, "app/logo.svg"), "<svg/>");
  writeFileSync(join(here, "icon.png"), png(64, 64));
  writeFileSync(join(here, "app/icon-copy.png"), png(64, 64));
  writeFileSync(join(here, "app/favicon.png"), png(64, 32));
  writeFileSync(join(here, "photo.png"), png(8, 8));
  writeFileSync(join(here, "icon.ts"), "");
  git(here, "add", "-A");
  const icons = await iconsOf(here);
  assert.deepEqual(
    icons.map((icon) => [icon.path, icon.fits]),
    [
      ["icon.png", true],
      ["app/favicon.png", false],
      ["app/logo.svg", false],
    ],
  );
  assert.equal(fits(png(2048, 2048)), false);
});

test("Paseo is reached on the address that it listens to", () => {
  assert.equal(socketOf("127.0.0.1:6767"), "ws://127.0.0.1:6767/ws");
  assert.equal(socketOf("0.0.0.0:6767"), "ws://127.0.0.1:6767/ws");
  assert.equal(socketOf("[::]:6767"), "ws://[::1]:6767/ws");
  assert.equal(socketOf("6767"), "ws://127.0.0.1:6767/ws");
  assert.equal(socketOf("/tmp/paseo.sock"), null);
});
