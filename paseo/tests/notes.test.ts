import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { localNotes } from "../server/notes.ts";

const root = realpathSync(mkdtempSync(join(tmpdir(), "notes-")));
after(() => rmSync(root, { recursive: true }));

const main = join(root, "main");
const worktree = join(root, "worktree");
const run = (...args: string[]) =>
  execFileSync("git", ["-c", "user.name=a", "-c", "user.email=a@example.com", ...args], {
    cwd: main,
  });

test("a session in a worktree gets the main checkout's notes, or its own when it has some", async () => {
  mkdirSync(join(main, "src"), { recursive: true });
  run("init", "-q");
  run("commit", "-q", "--allow-empty", "-m", "start");
  run("worktree", "add", "-q", worktree);
  assert.deepEqual(await localNotes(worktree), []);

  const shared = join(main, "AGENTS.local.md");
  writeFileSync(shared, "\nThe server is `home`.\n");
  for (const cwd of [main, join(main, "src"), worktree]) {
    const [text = "", ...more] = await localNotes(cwd);
    assert.ok(text.includes(shared) && text.endsWith("\n\nThe server is `home`."), cwd);
    assert.deepEqual(more, []);
  }

  writeFileSync(join(worktree, "AGENTS.local.md"), "Another server.");
  assert.match((await localNotes(worktree))[0] ?? "", /Another server\.$/);
  assert.match((await localNotes(main))[0] ?? "", /`home`\.$/);
});

test("a folder outside of git, or one that is gone, starts without notes", async () => {
  writeFileSync(join(root, "AGENTS.local.md"), "Not in a repository.");
  assert.deepEqual(await localNotes(root), []);
  assert.deepEqual(await localNotes(join(root, "gone")), []);
});
