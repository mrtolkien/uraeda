import type { PluginAgentSnapshot } from "@getpaseo/plugin";
import assert from "node:assert/strict";
import { test } from "node:test";
import { type Chat, openingOf, replyTop, ROOM, unreadReply } from "../client/open-at.ts";
import { recordTurns } from "../server/turn.ts";
import { READ } from "../shared/inbox.ts";
import { lastReply, readTurn, TURN } from "../shared/turn.ts";
import { type Entry, fakePaseo } from "./paseo.ts";
import { fakeServer } from "./server.ts";

const BEFORE = "2026-12-01T10:00:00Z";
const AFTER = "2026-12-01T11:00:00Z";

/** A session that ended its turn at `AFTER`, and that the user last checked at `checked`. */
const session = (checked: string | null, over: Partial<PluginAgentSnapshot> = {}) =>
  ({
    status: "idle",
    requiresAttention: true,
    attentionReason: "finished",
    metadata: {
      [TURN]: { from: BEFORE, to: AFTER, reply: "reply-2" },
      ...(checked ? { [READ]: { seen: [], answers: {}, checked } } : {}),
    },
    ...over,
  }) as unknown as PluginAgentSnapshot;

test("only a finished reply that the user did not read is one to open at", () => {
  assert.equal(unreadReply(session(null)), "reply-2");
  assert.equal(unreadReply(session(BEFORE)), "reply-2", "checked before it ended");
  assert.equal(unreadReply(session("2026-12-01T12:00:00Z")), null, "checked since");
  assert.equal(unreadReply(session(null, { requiresAttention: false })), null, "read in Paseo");
  assert.equal(unreadReply(session(null, { attentionReason: "error" })), null, "stopped");
  assert.equal(unreadReply(session(null, { status: "running" })), null, "it follows its end");
  assert.equal(unreadReply(session(null, { metadata: {} })), null, "no reply was noted");
});

test("a turn whose end is not noted yet is waited for, and no other", () => {
  const unnoted = (
    over: Partial<PluginAgentSnapshot>,
    turn: Record<string, string> = { from: BEFORE },
  ) => openingOf(session(null, { metadata: { [TURN]: turn }, ...over })).unnoted;
  assert.equal(unnoted({}), true);
  assert.equal(unnoted({}, { from: BEFORE, to: AFTER }), false, "noted");
  assert.equal(unnoted({ status: "running" }), false);
  assert.equal(unnoted({ requiresAttention: false }), false, "read");
  assert.equal(unnoted({ metadata: {} }), false, "the plugin saw no turn");
});

/** A pane of 600, at the end of a chat of 3000. */
const chat = (over: Partial<Chat> = {}): Chat => ({
  top: 2400,
  height: 600,
  total: 3000,
  start: 1000,
  ...over,
});

test("a reply longer than the pane is read from its first line, under a little room", () => {
  assert.equal(replyTop(chat()), 1000 - ROOM);
  assert.equal(replyTop(chat({ top: 400 })), 1000 - ROOM, "from above it too");
  assert.equal(replyTop(chat({ top: 992 })), null, "it stands there");
});

test("a reply that fits the pane is read at the end of the chat", () => {
  assert.equal(replyTop(chat({ start: 2700 })), null);
  assert.equal(replyTop(chat({ top: 400, start: 2700 })), 2400);
  assert.equal(replyTop(chat({ top: 0, total: 500, start: 100 })), null, "a short chat");
});

const said = (type: string, messageId?: string): Entry => ({
  item: { type, text: "", ...(messageId ? { messageId } : {}) },
  timestamp: BEFORE,
});

test("the reply of a turn is what was said last, and not what was said before a message", () => {
  const turn = [said("user_message"), said("assistant_message", "a"), said("tool_call")];
  assert.equal(lastReply(turn), "a");
  assert.equal(lastReply([...turn, said("assistant_message", "b")]), "b");
  assert.equal(lastReply([...turn, said("user_message")]), null);
  assert.equal(lastReply([]), null);
});

test("the end of a turn notes its reply, and the next turn forgets it", async () => {
  const { paseo, metadata } = fakePaseo({
    id: "a",
    timeline: [said("user_message"), said("assistant_message", "reply-1")],
  });
  const { server, run } = fakeServer(paseo);
  recordTurns(server);
  const agent = { id: "a", background: false };
  await run("agent.turn.before", { agent });
  await run("agent.turn.after", { agent, outcome: { kind: "completed" } });
  assert.equal(readTurn(metadata("a"))?.reply, "reply-1");
  await run("agent.turn.before", { agent });
  assert.equal(readTurn(metadata("a"))?.reply, undefined);
});
