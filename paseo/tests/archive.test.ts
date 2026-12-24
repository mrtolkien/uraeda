import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { guardArchive } from "../server/archive.ts";
import { INBOX, READ } from "../shared/inbox.ts";
import { PROGRESS } from "../shared/progress.ts";
import { fakePaseo } from "./paseo.ts";
import { fakeServer } from "./server.ts";

type Warning = { message: string; code: string };
type Session = Parameters<typeof fakePaseo>[0];

const at = "2026-12-24T10:00:00Z";
const question = (id: string, words: string) => ({
  kind: "question",
  id,
  at,
  question: words,
  why: "",
  context: "",
  options: ["Yes", "No"].map((answer) => ({ answer, effect: "", pros: [], cons: [] })),
});
const message = (id: string, about: string) => ({
  kind: "message",
  id,
  at,
  about,
  message: about,
});

/** What Paseo shows when the user archives the workspace "w". */
async function archive(...sessions: Session[]) {
  const { paseo } = fakePaseo(...sessions.map((one) => ({ workspaceId: "w", ...one })));
  const server = fakeServer(paseo);
  guardArchive(server.server);
  const [result] = await server.run("workspace.archive.before", {
    workspace: { id: "w", cwd: "/w" },
  });
  return (result as { warnings: Warning[] } | undefined)?.warnings.map((one) => one.message);
}

test("an archive says the question that waits and the message that is not read", async () => {
  const metadata = { [INBOX]: [question("q", "Which day?"), message("m", "The sync works")] };
  assert.deepEqual(await archive({ id: "a", metadata }), [
    "A question waits for your answer: “Which day?”",
    "A message is not read: “The sync works”.",
  ]);
});

test("an archive counts them, and quotes one line of the latest or oldest", async () => {
  const long = `Should the export keep every field ${"and more ".repeat(20)}?`;
  const metadata = {
    [INBOX]: [
      question("q", long),
      question("r", "Which month?"),
      message("m", "First"),
      message("n", "Second\nline"),
    ],
  };
  const said = await archive({ id: "a", metadata });
  assert.match(said![0]!, /^2 questions wait for your answer, such as “Should the export .*…”$/);
  assert.ok(said![0]!.length < 170);
  assert.equal(said![1], "2 messages are not read, such as “Second line”.");
});

test("an archive says nothing once all is read, answered, closed, or settled", async () => {
  const items = [question("q", "Which day?"), message("m", "Done")];
  const read = { seen: ["q", "m"], answers: { q: { answer: "Yes", at } } };
  assert.equal(await archive({ id: "a", metadata: { [INBOX]: items, [READ]: read } }), undefined);
  const closed = [{ ...items[0], closed: true }];
  assert.equal(await archive({ id: "a", metadata: { [INBOX]: closed } }), undefined);
  const settled = { seen: [], answers: {}, settled: { at, turn: "" } };
  assert.equal(
    await archive({ id: "a", metadata: { [INBOX]: items, [READ]: settled } }),
    undefined,
  );
});

test("an archive names each session of a workspace that has several", async () => {
  const said = await archive(
    { id: "a", metadata: { [INBOX]: [message("m", "Done")], [PROGRESS]: { title: "Sync" } } },
    { id: "b", title: "Export" },
  );
  assert.deepEqual(said, ["Sync: A message is not read: “Done”."]);
});

test("an archive leaves out other workspaces, and sessions that have no row", async () => {
  const metadata = { [INBOX]: [message("m", "Done")] };
  assert.equal(
    await archive(
      { id: "a", metadata, workspaceId: "other" },
      { id: "b", metadata, archivedAt: at },
      { id: "c", metadata, labels: { "paseo.parent-agent-id": "d" } },
    ),
    undefined,
  );
});

test("an archive reads the sessions that Paseo does not list, which have no project", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "uraeda-archive-"));
  const before = process.env.PASEO_HOME;
  process.env.PASEO_HOME = home;
  t.after(() => {
    if (before === undefined) delete process.env.PASEO_HOME;
    else process.env.PASEO_HOME = before;
    rmSync(home, { recursive: true });
  });
  const folder = join(home, "agents", "Users-me-.paseo-workspaces-w");
  mkdirSync(folder, { recursive: true });
  const stored = (name: string, record: object) =>
    writeFileSync(join(folder, `${name}.json`), JSON.stringify(record));
  const metadata = { [INBOX]: [message("m", "Done")] };
  stored("a", { workspaceId: "w", lastStatus: "closed", metadata });
  stored("b", { workspaceId: "w", archivedAt: at, metadata });
  stored("c", { workspaceId: "other", metadata });
  const { paseo } = fakePaseo({ id: "x", workspaceId: "other" });
  const server = fakeServer(paseo);
  guardArchive(server.server);
  const [result] = await server.run("workspace.archive.before", {
    workspace: { id: "w", cwd: "/Users/me/.paseo/workspaces/w" },
  });
  assert.deepEqual((result as { warnings: Warning[] }).warnings, [
    { code: "message", message: "A message is not read: “Done”." },
  ]);
});
