import type { PluginAgentSnapshot } from "@getpaseo/plugin";
import assert from "node:assert/strict";
import { test } from "node:test";
import { type State, stateOf, unchecked } from "../client/state.ts";
import { INBOX, READ } from "../shared/inbox.ts";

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
    [
      "a command left running",
      { backgroundWork: { count: 1 }, requiresAttention: true },
      false,
      "working",
    ],
    ["a turn that ended", { requiresAttention: true }, false, "ready"],
    ["nothing", {}, false, "quiet"],
  ];
  for (const [name, over, asks, state] of cases)
    assert.equal(stateOf(session(over), asks), state, name);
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
