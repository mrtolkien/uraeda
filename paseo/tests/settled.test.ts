import assert from "node:assert/strict";
import { test } from "node:test";
import { changeInbox, changeProgress, type Paseo } from "../server/store.ts";
import { recordTurns } from "../server/turn.ts";
import { type Item, READ, readRead, withSeen } from "../shared/inbox.ts";
import { canSettle, isSettled, markOf, sorted, withSettled } from "../shared/settled.ts";
import { fakePaseo } from "./paseo.ts";
import { fakeServer } from "./server.ts";

const question: Item = {
  kind: "question",
  id: "q",
  at: "2026-12-01T10:00:00Z",
  question: "Which day?",
  why: "",
  context: "",
  options: ["Monday", "Tuesday"].map((answer) => ({ answer, effect: "", pros: [], cons: [] })),
};

/** A session that ran one turn, with the server's part, and what the human's device does. */
async function session(act: (server: Parameters<typeof recordTurns>[0]) => void = recordTurns) {
  const { paseo, metadata } = fakePaseo({ id: "a" });
  const { server, run } = fakeServer(paseo);
  act(server);
  let status = "idle";
  const agent = { id: "a", background: false };
  const own = () => ({ status, metadata: metadata("a") });
  const write = (next: (read: ReturnType<typeof readRead>) => object) => {
    metadata("a")[READ] = next(readRead(metadata("a")));
  };
  const start = async () => {
    status = "running";
    await run("agent.turn.before", { agent });
  };
  const end = async (kind = "completed") => {
    await run("agent.turn.after", { agent, outcome: { kind } });
    status = kind === "failed" ? "error" : "idle";
    // Two turns never start within one millisecond.
    await new Promise((resolve) => setTimeout(resolve, 2));
  };
  await start();
  await end();
  return {
    paseo: paseo as Paseo,
    start,
    end,
    write,
    settled: () => isSettled(own()),
    settle: (at = new Date().toISOString()) =>
      write((read) => withSettled(read, markOf(metadata("a"), at))),
    takeBack: () => write((read) => withSettled(read, null)),
  };
}

test("a turn brings a settled session back, and it stays back once the turn ends", async () => {
  for (const kind of ["completed", "failed", "canceled"]) {
    const { settle, settled, start, end } = await session();
    assert.equal(settled(), false);
    settle();
    assert.equal(settled(), true);
    await start();
    assert.equal(settled(), false, `${kind}: while it runs`);
    await end(kind);
    assert.equal(settled(), false, `${kind}: once it ended`);
  }
});

test("a session that asked something in its turn stays back", async () => {
  const { paseo, settle, settled, start, end } = await session();
  settle();
  await start();
  await changeInbox(paseo, "a", (items) => [...items, question]);
  await end();
  assert.equal(settled(), false);
});

test("a turn that failed to start brings it back", async () => {
  const { settle, settled, end } = await session();
  settle();
  await end("failed");
  assert.equal(settled(), false);
});

test("what the plugin writes does not bring it back", async () => {
  const { paseo, settle, settled, write } = await session();
  await changeInbox(paseo, "a", (items) => [...items, question]);
  settle();
  write((read) => ({ ...withSeen(read, ["q"]), checked: new Date().toISOString() }));
  await changeProgress(paseo, "a", (before) => ({ ...before, title: "Another title" }));
  assert.equal(settled(), true);
});

test("the clock of the device does not matter", async () => {
  for (const hours of [-1, 1]) {
    const { settle, settled, start, end } = await session();
    settle(new Date(Date.now() + hours * 3_600_000).toISOString());
    assert.equal(settled(), true);
    await start();
    await end();
    assert.equal(settled(), false);
  }
});

test("a session that came back can be settled again, and taken back", async () => {
  const { settle, settled, start, end, takeBack } = await session();
  settle();
  await start();
  await end();
  settle();
  assert.equal(settled(), true);
  takeBack();
  assert.equal(settled(), false);
});

test("a turn that starts while it is being settled brings it back when it ends", async () => {
  const { start, end, settled, settle } = await session();
  const starting = start();
  settle();
  await starting;
  await end();
  assert.equal(settled(), false);
});

test("a session whose turn runs is not settled, and one with a command left running is", () => {
  const left = { status: "idle", backgroundWork: { count: 1 }, metadata: {} };
  assert.deepEqual([canSettle({ ...left, status: "running" }), canSettle(left)], [false, true]);
});

test("a press on several sessions settles those that can be, and takes them back once all are", () => {
  const one = (id: string, status: string, settled: boolean) => ({
    id,
    status,
    metadata: settled ? { [READ]: { settled: { at: "2026-12-01T10:00:00Z", turn: "" } } } : {},
  });
  const [idle, runs, done] = [
    one("idle", "idle", false),
    one("runs", "running", false),
    one("done", "idle", true),
  ];
  const ids = (list: { id: string }[]) => list.map(({ id }) => id);
  const press = (...list: ReturnType<typeof one>[]) => {
    const { back, moved, refused } = sorted(list);
    return [back, ids(moved), ids(refused)];
  };
  assert.deepEqual(press(idle, runs, done), [false, ["idle"], ["runs"]]);
  assert.deepEqual(press(done, { ...done, id: "too" }), [true, ["done", "too"], []]);
  assert.deepEqual(press(), [false, [], []]);
});
