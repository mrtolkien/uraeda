import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { markFeatures } from "../server/feature.ts";
import { answerFiles } from "../server/files.ts";
import { answerReports } from "../server/report.ts";
import { filesIn } from "../server/walk.ts";
import { FEATURE, readFeature } from "../shared/feature.ts";
import { readFiles, readPicture } from "../shared/flow.ts";
import { PROGRESS } from "../shared/progress.ts";
import { readReport, readReportFile } from "../shared/report.ts";
import { fakePaseo } from "./paseo.ts";
import { fakeServer } from "./server.ts";

/** A folder with these files, each with its text. */
function folderWith(context: TestContext, files: Record<string, string>) {
  const folder = mkdtempSync(join(tmpdir(), "report-"));
  context.after(() => rmSync(folder, { recursive: true }));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), text);
  }
  return folder;
}
function answers(cwd: string, metadata: Record<string, unknown>) {
  const fake = fakePaseo({ id: "a", cwd, metadata });
  const { server, ask, run } = fakeServer(fake.paseo);
  answerReports(server);
  answerFiles(server);
  markFeatures(server);
  return { ask, run, metadata: () => fake.metadata("a") };
}
const data = (type: string, text: string) =>
  `data:${type};base64,${Buffer.from(text).toString("base64")}`;

test("a report's words, facts, pictures, and timeline", async (context) => {
  const cwd = folderWith(context, {
    "reports/7/report.md":
      "# Report 7\n\nThe badge stays at 1.\n- it says: a lot, in a line that is too long to be a fact\n\n- Build: 2.3\n- Phone: Pixel 9\n",
    "reports/7/timeline.txt": '12.400 press name="Done"\nnot a line\n 3 error\n',
    "reports/7/shots/one.png": "one",
    "reports/7/film.mp4": "film",
    "reports/7/notes.txt": "secret",
  });
  const { ask } = answers(cwd, { [PROGRESS]: { report: "reports/7" } });
  assert.deepEqual(await ask(readReport, { agentId: "a" }), {
    words: "The badge stays at 1.\n- it says: a lot, in a line that is too long to be a fact",
    facts: [
      { name: "Build", value: "2.3" },
      { name: "Phone", value: "Pixel 9" },
    ],
    pictures: ["one.png"],
    videos: ["film.mp4"],
    minute: [
      { before: 12.4, what: "press", more: 'name="Done"' },
      { before: 3, what: "error", more: "" },
    ],
  });
  const file = (name: string) => ask(readReportFile, { agentId: "a", name });
  assert.equal(await file("one.png"), data("image/png", "one"));
  assert.equal(await file("notes.txt"), null, "neither a picture nor a video");
  assert.equal(await file("../7/shots/one.png"), null, "a path, not a name");
});

test("a session below the root of its repository finds the feature's files", async (context) => {
  const root = folderWith(context, { "specs/one/images/x.png": "x", "app/readme.md": "" });
  execFileSync("git", ["-C", root, "init", "--quiet", "--initial-branch", "one"]);
  const cwd = join(root, "app");
  const { ask, run, metadata } = answers(cwd, {});
  await run("agent.turn.before", { agent: { id: "a", cwd, metadata: metadata() } });
  const files = await ask(readFiles, { agentId: "a" });
  assert.deepEqual(
    files.map(({ path }) => path),
    ["../specs/one/images/x.png"],
  );
  assert.equal(
    await ask(readPicture, { agentId: "a", path: files[0]!.path }),
    data("image/png", "x"),
  );
});

test("a long timeline is read from its end", async (context) => {
  const lines = Array.from({ length: 80_000 }, (_, index) => `${80_000 - index} press more="here"`);
  const cwd = folderWith(context, { "r/report.md": "Words", "r/timeline.txt": lines.join("\n") });
  const { ask } = answers(cwd, { [PROGRESS]: { report: "r" } });
  const report = await ask(readReport, { agentId: "a" });
  assert.deepEqual([report?.minute.length, report?.minute.at(-1)?.before], [2000, 1]);
});

test("a report that is not there is nothing", async (context) => {
  const { ask } = answers(folderWith(context, {}), { [PROGRESS]: { report: "gone" } });
  assert.equal(await ask(readReport, { agentId: "a" }), null);
});

test("a folder too large is read up to its bound", async (context) => {
  const many = Array.from({ length: 700 }, (_, index) => [`many/${index}.png`, ""]);
  const folder = folderWith(context, {
    "report.md": "",
    "node_modules/x/readme.md": "",
    ".git/config.md": "",
    "a/b/c/near.md": "",
    "a/b/c/d/far.md": "",
    ...Object.fromEntries(many),
  });
  const files = await filesIn(folder);
  assert.ok(files.length <= 500 && files.length > 400, `${files.length} files`);
  assert.ok(files.includes(join(folder, "report.md")), "the nearest come first");
  rmSync(join(folder, "many"), { recursive: true });
  const names = (await filesIn(folder)).map((file) => basename(file)).sort();
  assert.deepEqual(names, ["near.md", "report.md"]);
});

test("a link out of a folder is not followed", async (context) => {
  const away = folderWith(context, { "private.png": "private", "deep/other.png": "other" });
  const cwd = folderWith(context, { "specs/one/mockups/own.png": "own" });
  const mockups = join(cwd, "specs/one/mockups");
  symlinkSync(join(away, "private.png"), join(mockups, "link.png"));
  symlinkSync(away, join(mockups, "folder"));
  symlinkSync(mockups, join(mockups, "round"));
  const { ask } = answers(cwd, { [FEATURE]: { folder: "specs/one" } });
  const listed = await ask(readFiles, { agentId: "a" });
  assert.deepEqual(
    listed.map(({ path }) => path),
    ["specs/one/mockups/own.png"],
  );
  const read = (path: string) => ask(readPicture, { agentId: "a", path });
  assert.equal(await read("specs/one/mockups/own.png"), data("image/png", "own"));
  assert.equal(await read("specs/one/mockups/link.png"), null);
  assert.equal(await read("specs/one/mockups/folder/private.png"), null);
});

test("only a picture that the overview lists can be read", async (context) => {
  const root = folderWith(context, {
    "secret.png": "secret",
    "work/shots/named.png": "named",
    "work/shots/other.png": "other",
    "work/specs/one/spec.md": "words",
    "work/specs/one-more/images/x.png": "x",
  });
  const { ask } = answers(join(root, "work"), {
    [FEATURE]: { folder: "specs/one" },
    [PROGRESS]: { artifacts: [{ target: "shots/named.png" }] },
  });
  const read = (path: string) => ask(readPicture, { agentId: "a", path });
  assert.equal(await read("shots/named.png"), data("image/png", "named"));
  for (const path of [
    "shots/other.png",
    "../secret.png",
    "specs/one/../../../secret.png",
    "specs/one-more/images/x.png",
    "specs/one/spec.md",
    join(root, "secret.png"),
  ])
    assert.equal(await read(path), null, path);
});

test("a branch finds its folder", async (context) => {
  const cwd = folderWith(context, {
    "specs/2026-12-01-sync/spec.md": "",
    "specs/changes/2026-12-02-badge/proposal.md": "",
    "app/readme.md": "",
  });
  const git = (...words: string[]) => execFileSync("git", ["-C", cwd, ...words], { stdio: "pipe" });
  const { run, metadata } = answers(join(cwd, "app"), {});
  const folderOn = async (branch?: string) => {
    if (branch) git("switch", "--quiet", "--create", branch);
    const agent = { id: "a", cwd: join(cwd, "app"), metadata: metadata() };
    await run("agent.turn.before", { agent });
    return readFeature(metadata())?.folder;
  };
  assert.equal(await folderOn(), undefined, "no repository");
  git("init", "--quiet", "--initial-branch", "main");
  assert.equal(await folderOn(), undefined, "no feature");
  assert.equal(await folderOn("2026-12-01-sync"), "specs/2026-12-01-sync");
  assert.equal(await folderOn("change/2026-12-02-badge"), "specs/changes/2026-12-02-badge");
  assert.equal(await folderOn("other"), undefined, "the mark goes with the branch");
});
