import type { PluginAgentSnapshot } from "@getpaseo/plugin";
import assert from "node:assert/strict";
import { test } from "node:test";
import { type Chat, openingOf, replyTop, ROOM, unreadReply } from "../client/open-at.ts";
import { recordTurns } from "../server/turn.ts";
import { INBOX, READ } from "../shared/inbox.ts";
import { lastSaid, readTurn, type Said, TURN, withEnd, withStart } from "../shared/turn.ts";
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

const said = (type: string, messageId?: string, text = "Done."): Entry => ({
  item: { type, text, ...(messageId ? { messageId } : {}) },
  timestamp: BEFORE,
});
const nameOfLast = (rows: Entry[]) => lastSaid(rows, null)?.id ?? null;

test("the reply of a turn is what was said last, and not what was said before a message", () => {
  const turn = [said("user_message"), said("assistant_message", "a"), said("tool_call")];
  assert.equal(nameOfLast(turn), "a");
  assert.equal(nameOfLast([...turn, said("assistant_message", "b")]), "b");
  assert.equal(nameOfLast([...turn, said("assistant_message", "b", " ")]), "a", "no words");
  assert.equal(nameOfLast([...turn, said("user_message")]), null);
  assert.equal(nameOfLast([]), null);
  assert.equal(lastSaid([], null), undefined, "nothing is known");
  const failed = said("assistant_message", undefined, "[System Error] The limit is reached");
  assert.equal(nameOfLast([...turn, failed]), "a", "Paseo said why it stopped");
  assert.equal(nameOfLast([...turn, said("user_message"), failed]), null);
});

/** What was said since an answer of so many characters: each reply is of a turn that a job started. */
const after = (length: number, ...replies: Partial<Said>[]) =>
  replies.reduce(
    (last, over, at) =>
      withEnd(withStart(last, BEFORE), AFTER, undefined, {
        id: `small-${at + 1}`,
        text: "All good.",
        asked: false,
        asks: false,
        ...over,
      }),
    withEnd(null, AFTER, undefined, {
      id: "answer",
      text: "a".repeat(length),
      asked: true,
      asks: false,
    }),
  );

test("small replies that nobody asked for leave the answer where it is", () => {
  const turn = after(2000, { text: "The build passed." }, {}, { text: " The release failed.\n" });
  assert.equal(turn.reply, "answer");
  assert.deepEqual(turn.since, {
    count: 3,
    first: "small-1",
    last: "small-3",
    text: "The release failed.",
  });
  const agent = session(null, { metadata: { [TURN]: turn } });
  assert.equal(unreadReply(agent), "answer", "the chat opens at it");
});

test("any other reply is the new answer", () => {
  const next = (length: number, over: Partial<Said>) => {
    const { reply, since } = after(length, {}, over);
    return since ? "small" : reply;
  };
  assert.equal(next(2000, {}), "small");
  assert.equal(next(2000, { asked: true }), "small-2", "the user wrote");
  assert.equal(next(2000, { asks: true }), "small-2", "it asks something");
  assert.equal(next(2000, { text: "a".repeat(499) }), "small");
  assert.equal(next(2000, { text: "a".repeat(500) }), "small-2", "it is long");
  assert.equal(next(400, { text: "a".repeat(199) }), "small");
  assert.equal(next(400, { text: "a".repeat(200) }), "small-2", "half as long as the answer");
});

test("a turn without a word leaves the answer, and a message without a reply takes it away", () => {
  const turn = after(2000, {});
  const again = (id: string): Said => ({ id, text: "All good.", asked: false, asks: false });
  assert.deepEqual(withEnd(withStart(turn, BEFORE), AFTER, undefined, again("small-1")), turn);
  assert.equal(withEnd(after(2000), AFTER, undefined, again("answer")).length, 2000);
  assert.deepEqual(withEnd(withStart(turn, BEFORE), AFTER), turn, "its rows tell nothing");
  assert.equal(withEnd(turn, AFTER, undefined, null).reply, undefined);
});

test("a reply says whether the user asked for it, and whether it asks them", () => {
  const last = after(2000);
  const read = (text: string, ...before: Entry[]) =>
    lastSaid([...before, said("assistant_message", "b", text)], last);
  const answer = said("assistant_message", "answer");
  const user = said("user_message", "u");
  assert.equal(read("Done.", user, answer)?.asked, false, "that was for the answer");
  assert.equal(read("Done.", user, answer, user)?.asked, true);
  assert.equal(read("Done.", said("tool_call"))?.asked, false, "the answer is far up");
  assert.equal(read("Done.", user)?.asked, true);
  const asks = (text: string) => read(text)?.asks;
  assert.equal(asks("All good."), false);
  assert.equal(asks("It passed. **Shall I merge it?**\n\nIt is ready."), true);
  assert.equal(asks("It passed. Shall I merge it now? I would wait for the release."), true);
  assert.equal(asks("Merge it? (yes/no)"), true);
  assert.equal(asks("終わりました。マージしますか？"), true);
  assert.equal(asks("I ran `is it?` and more."), false);
  assert.equal(asks("It is at http://localhost/?a=1"), false);
  assert.equal(asks("The other session asked “may I take the emulator?”\nI said yes."), false);
  assert.equal(asks("It says:\n\n```\nready?\n```\n\nAll good."), false, "it is code");
  assert.equal(
    asks(":::ask Merge it?\nIt is ready.\n- Yes | it goes out\n- No | it stays\n:::"),
    true,
  );
  assert.equal(lastSaid([answer], null, true)?.asks, true, "a question of the inbox");
});

test("a chat opens at the answer after a job woke its session, and forgets it at a message", async () => {
  const long = "The widget shows whole names. ".repeat(20);
  const timeline = [said("user_message", "u"), said("assistant_message", "answer", long)];
  const { paseo, metadata } = fakePaseo({ id: "a", timeline });
  const { server, run } = fakeServer(paseo);
  recordTurns(server);
  const agent = { id: "a", background: false };
  const turn = async (...rows: Entry[]) => {
    await run("agent.turn.before", { agent });
    timeline.push(...rows);
    await run("agent.turn.after", { agent, outcome: { kind: "completed" } });
    const { reply, since } = readTurn(metadata("a")) ?? {};
    return [reply, since?.count];
  };
  assert.deepEqual(await turn(), ["answer", undefined]);
  assert.deepEqual(await turn(said("tool_call"), said("assistant_message", "b")), ["answer", 1]);
  assert.deepEqual(await turn(said("tool_call")), ["answer", 1], "not a word");
  assert.deepEqual(await turn(said("assistant_message", "c")), ["answer", 2]);
  await run("agent.turn.before", { agent });
  const running = session(null, { metadata: metadata("a") as never });
  assert.equal(openingOf(running).last, null, "until its end is noted, nothing is known");
  const asked = [said("user_message", "v"), said("assistant_message", "d")];
  assert.deepEqual(await turn(...asked), ["d", undefined]);
});

test("the end of a turn is not told by what the next one said already", async () => {
  const long = "The widget shows whole names. ".repeat(20);
  const of = (turnId: string, entry: Entry) => ({ ...entry, turnId });
  const timeline = [
    of("1", said("user_message", "u")),
    of("1", said("assistant_message", "answer", long)),
    of("2", said("assistant_message", "b", "All good.")),
  ];
  const { paseo, metadata } = fakePaseo({ id: "a", timeline });
  const { server, run } = fakeServer(paseo);
  recordTurns(server);
  const agent = { id: "a", background: false };
  const end = async (turnId: string) => {
    await run("agent.turn.after", { agent, turnId, outcome: { kind: "completed" } });
    const { reply, since } = readTurn(metadata("a")) ?? {};
    return [reply, since?.count];
  };
  assert.deepEqual(await end("1"), ["answer", undefined]);
  assert.deepEqual(await end("2"), ["answer", 1]);
});

test("a question that was asked beside a short reply makes it the answer, though the next turn runs", async () => {
  const long = "The widget shows whole names. ".repeat(20);
  const of = (turnId: string, timestamp: string, entry: Entry) => ({ ...entry, turnId, timestamp });
  const later = (seconds: number) => new Date(Date.now() + seconds * 1000).toISOString();
  const timeline = [
    of("1", later(-60), said("user_message", "u")),
    of("1", later(-50), said("assistant_message", "answer", long)),
  ];
  const { paseo, metadata } = fakePaseo({ id: "a", timeline });
  const { server, run } = fakeServer(paseo);
  recordTurns(server);
  const agent = { id: "a", background: false };
  const end = (turnId: string) =>
    run("agent.turn.after", { agent, turnId, outcome: { kind: "completed" } });
  await end("1");
  timeline.push(of("2", later(-20), said("assistant_message", "b", "It is in your inbox.")));
  const question = { why: "", context: "", options: [] };
  metadata("a")[INBOX] = [
    { kind: "question", id: "q", at: later(-15), question: "Which one?", ...question },
  ];
  await run("agent.turn.before", { agent });
  await end("2");
  assert.equal(readTurn(metadata("a"))?.reply, "b");
});
