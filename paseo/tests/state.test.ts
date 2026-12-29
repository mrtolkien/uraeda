import type { PluginAgentSnapshot } from "@getpaseo/plugin";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  asksHere,
  backAt,
  linesOf,
  rankOf,
  type State,
  stateOf,
  unchecked,
} from "../client/state.ts";
import { recordTurns } from "../server/turn.ts";
import { answerTo, keptComments } from "../shared/comment.ts";
import { INBOX, READ, withArchived, withChecked, withSeen } from "../shared/inbox.ts";
import { fakePaseo } from "./paseo.ts";
import { fakeServer } from "./server.ts";

const session = (over: Partial<PluginAgentSnapshot> = {}) =>
  ({
    status: "idle",
    backgroundWork: { count: 0 },
    attentionReason: null,
    requiresAttention: false,
    updatedAt: "2026-12-01T10:00:00Z",
    metadata: {},
    ...over,
  }) as PluginAgentSnapshot;

const question = {
  kind: "question",
  id: "q",
  at: "2026-12-01T11:00:00Z",
  question: "Which day does a skipped task come back on?",
  why: "It decides the next date.",
  context: "",
  options: ["Monday", "Tuesday"].map((answer) => ({ answer, effect: "", pros: [], cons: [] })),
};
const message = {
  kind: "message",
  id: "m",
  at: "2026-12-01T11:00:00Z",
  about: "The slow import",
  message: "It reads each file twice.",
};

test("the state of a session: the first that holds wins", () => {
  const running = { status: "running" } as const;
  const left = { backgroundWork: { count: 1 } };
  const cases: [string, Partial<PluginAgentSnapshot>, boolean, State][] = [
    ["a permission in a turn", running, true, "needs"],
    [
      "an error, with a question",
      { status: "error", metadata: { [INBOX]: [question] } },
      false,
      "failed",
    ],
    ["a turn that ended with an error", { attentionReason: "error" }, false, "failed"],
    [
      "a question in a turn",
      { ...running, metadata: { [INBOX]: [message, question] } },
      false,
      "needs",
    ],
    ["a new message in a turn", { ...running, metadata: { [INBOX]: [message] } }, false, "ready"],
    ["a turn", running, false, "working"],
    ["a turn, with a command beside it", { ...running, ...left }, false, "working"],
    ["a turn that ended", { requiresAttention: true }, false, "ready"],
    [
      "a turn that ended, with a server left running",
      { ...left, requiresAttention: true },
      false,
      "ready",
    ],
    [
      "a question, with a server left running",
      { ...left, requiresAttention: true, metadata: { [INBOX]: [question] } },
      false,
      "needs",
    ],
    ["a server left running, once the chat was seen", left, false, "quiet"],
    ["nothing", {}, false, "quiet"],
  ];
  for (const [name, over, asks, state] of cases)
    assert.equal(stateOf(session(over), asks), state, name);
});

test("a session that works is blue again once its messages are marked as read or archived", () => {
  const nothing = { seen: [], answers: {} };
  const working = (read: object) =>
    stateOf(
      session({ status: "running", metadata: { [INBOX]: [message], [READ]: read } as never }),
      false,
    );
  // The session was opened, which reads nothing.
  assert.equal(working(withChecked(nothing, "2026-12-01T12:00:00Z")), "ready");
  assert.equal(working(withSeen(nothing, ["m"])), "working");
  assert.equal(working(withArchived(nothing, ["m"], true)), "working");
});

test("a session glows until it is opened, and again with a later question", () => {
  const around = { asks: false, since: null };
  const opened = (checked: string, ...items: object[]) =>
    session({ metadata: { [INBOX]: items, [READ]: { seen: [], answers: {}, checked } } as never });
  assert.equal(unchecked(session({ metadata: { [INBOX]: [question] } as never }), around), true);
  assert.equal(unchecked(opened("2026-12-01T12:00:00Z", question), around), false);
  const later = { ...question, id: "later", at: "2026-12-01T13:00:00Z" };
  assert.equal(unchecked(opened("2026-12-01T12:00:00Z", question, later), around), true);
});

test("a session names the first question that has no answer in the message box", () => {
  const later = { ...question, id: "later", question: "Which hour?" };
  const line = (...answered: (typeof question)[]) =>
    linesOf(
      session({
        metadata: {
          [INBOX]: [question, later],
          [keptComments.name]: answered.map((one) => answerTo(one, "A. Monday")),
        } as never,
      }),
      false,
    );
  assert.equal(line().now, question.question);
  assert.equal(line(question).now, "Which hour?");
  // The agent does not have them yet: the session still needs the human.
  const { state, now } = line(question, later);
  assert.deepEqual([state, now], ["needs", "Answered, not sent"]);
});

test("a session is placed by when it came back, which no act of the user changes", () => {
  const around = { asks: false, since: null };
  const at = (metadata: object, over: Partial<PluginAgentSnapshot> = {}) =>
    backAt(session({ createdAt: "2026-12-01T09:00:00Z", metadata, ...over } as never), around);
  const ended = {
    "uraeda.turn": { from: "2026-12-01T10:30:00Z", to: "2026-12-01T10:45:00Z" },
    [INBOX]: [{ ...message, at: "2026-12-01T10:40:00Z" }],
  };
  const read = withChecked(withSeen({ seen: [], answers: {} }, ["m"]), "2026-12-01T12:00:00Z");
  assert.equal(at(ended, { requiresAttention: true }), "2026-12-01T10:45:00Z");
  // Paseo's own times move as the read is written.
  const later = { updatedAt: "2026-12-01T12:00:00Z", lastActivityAt: "2026-12-01T12:00:00Z" };
  assert.equal(at({ ...ended, [READ]: read }, later), "2026-12-01T10:45:00Z");
  // A question in its next turn brings it back again, and the answer to it changes nothing.
  const asked = { ...ended, "uraeda.turn": { from: "2026-12-01T10:50:00Z" }, [INBOX]: [question] };
  assert.equal(at(asked, { status: "running" }), question.at);
  const answers = { q: { answer: "Monday", at: "2026-12-01T12:00:00Z" } };
  assert.equal(at({ ...asked, [READ]: { ...read, answers } }), question.at);
  assert.equal(at({}, later), "2026-12-01T09:00:00Z");
  const since = "2026-12-01T13:00:00Z";
  assert.equal(backAt(session({ metadata: asked as never }), { asks: true, since }), since);
});

test("a session that ended its turn glows with a server left running, until it is opened", () => {
  const ended = (metadata: object) =>
    session({ backgroundWork: { count: 1 }, requiresAttention: true, metadata } as never);
  const around = { asks: false, since: "2026-12-01T11:00:00Z" };
  const read = { seen: [], answers: {}, checked: "2026-12-01T12:00:00Z" };
  assert.equal(unchecked(ended({}), around), true);
  assert.equal(unchecked(ended({ [READ]: read }), around), false);
});

test("a session that waits for its own job works, until nothing of it runs or it has a question", () => {
  const at = "2026-12-01T10:05:00Z";
  const over = (count: number, turn: object, metadata: object = {}) =>
    session({
      backgroundWork: { count },
      requiresAttention: true,
      metadata: { "uraeda.turn": { from: at, to: at, ...turn }, ...metadata },
    } as never);
  const subagent = (state: string) => ({
    "uraeda.subagents": [{ id: "s", task: "Review", state, at }],
  });
  const cases: [string, PluginAgentSnapshot, State][] = [
    ["a job", over(1, { waits: true }), "working"],
    ["a job beside a preview", over(2, { waits: true, left: 1 }), "working"],
    ["the preview alone, once the job is over", over(1, { waits: true, left: 1 }), "ready"],
    ["nothing runs any more", over(0, { waits: true }), "ready"],
    ["a question", over(1, { waits: true }, { [INBOX]: [question] }), "needs"],
    ["a subagent", over(0, { waits: true }, subagent("apart")), "working"],
    ["a subagent that is done", over(0, { waits: true }, subagent("done")), "ready"],
  ];
  const around = { asks: false, since: "2026-12-01T11:00:00Z" };
  for (const [name, agent, state] of cases) {
    assert.equal(stateOf(agent, false), state, name);
    assert.equal(unchecked(agent, around), state !== "working", name);
  }
});

test("what needs the human is above the rest, with its question", () => {
  const states = ["quiet", "working", "ready", "failed", "needs"] as const;
  const ranked = [...states].sort((a, b) => rankOf(a) - rankOf(b));
  assert.deepEqual(ranked, ["needs", "failed", "ready", "working", "quiet"]);
  const progress = { title: "Add recurring tasks", now: "Task 5", tasks: ["a", "b"], done: 1 };
  const metadata = { "uraeda.progress": progress, [INBOX]: [question] } as never;
  assert.deepEqual(linesOf(session({ status: "running", metadata }), false), {
    state: "needs",
    title: "Add recurring tasks",
    now: question.question,
    said: true,
    done: 1,
    total: 2,
  });
});

test("a session is said to ask for a permission until the answer, and never after its turn", async () => {
  const { paseo, metadata } = fakePaseo({ id: "a" });
  const { server, run } = fakeServer(paseo);
  recordTurns(server);
  const agent = { id: "a", background: false };
  const asks = (status: "running" | "idle" = "running") =>
    asksHere(session({ status, metadata: metadata("a") as never }));
  await run("agent.turn.before", { agent });
  assert.equal(asks(), false);
  await run("agent.permission.before", { agent, request: { id: "1" } });
  await run("agent.permission.before", { agent, request: { id: "2" } });
  await run("agent.permission.after", { agent, requestId: "1" });
  assert.deepEqual([asks(), asks("idle")], [true, false]);
  await run("agent.permission.after", { agent, requestId: "2" });
  assert.equal(asks(), false);
  await run("agent.permission.before", { agent, request: { id: "3" } });
  await run("agent.turn.after", { agent, outcome: { kind: "completed" } });
  assert.equal(asks(), false);
});

test("a session with nothing to say has no line under its title", () => {
  assert.equal(linesOf(session(), false).now, "");
  assert.equal(linesOf(session({ status: "running" }), false).now, "");
  assert.equal(linesOf(session({ status: "error" }), false).now, "Stopped with an error");
});
