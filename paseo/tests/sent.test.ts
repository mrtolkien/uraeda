import assert from "node:assert/strict";
import { test } from "node:test";
import { answerActs } from "../server/acts.ts";
import { showComments } from "../server/sent.ts";
import { holdPaseo } from "../server/store.ts";
import { doAct } from "../shared/acts.ts";
import { attached, type Comment, keepSent, keptComments, nameOf, SENT } from "../shared/comment.ts";
import { type Entry, fakePaseo } from "./paseo.ts";
import { fakeServer, until } from "./server.ts";

const user = (text: string, ago = 0): Entry => ({
  item: { type: "user_message", text },
  timestamp: new Date(Date.now() - ago).toISOString(),
});
const reply = (messageId: string | undefined, text: string): Entry => ({
  item: { type: "assistant_message", text, ...(messageId ? { messageId } : {}) },
  timestamp: new Date().toISOString(),
});
const comment: Comment = {
  id: "c",
  reply: "r",
  block: 0,
  passage: "Old logs",
  text: "Which folder?",
  sentAt: null,
};

const entries: Record<string, Entry[]> = {
  told: [user("Why?"), reply("m1", "Old logs"), user(""), reply("m2", "Read")],
  nameless: [user("Why?"), reply(undefined, "Old logs"), user("")],
  // It waits behind the turn that runs: the last message with no words is an older one.
  queued: [user("Why?"), reply("m1", "Old logs"), user("", 60_000), reply("m2", "Works on it")],
  typed: [user("Why?"), reply("m1", "Old logs"), user("One question.")],
  behind: [user("Why?"), reply("m1", "Old logs")],
  dropped: [user("Why?", 60_000), reply("m1", "Old logs")],
  back: [user("Why?", 60_000), reply("m1", "Old logs")],
};
const { paseo, metadata, setQueue, waitsForQueue } = fakePaseo(
  ...Object.entries(entries).map(([id, timeline]) => ({
    id,
    timeline,
    metadata: { [keptComments.name]: [comment] },
  })),
);
holdPaseo(paseo);
const { server, run, ask } = fakeServer(paseo);
answerActs(server);
showComments(server);
const after = (id: string) => keptComments.read(metadata(id))[0]?.after;
const send = (agentId: string, ...alone: boolean[]) =>
  ask(doAct, { agentId, name: "send", args: [["c"], new Date().toISOString(), ...alone] });

test("comments sent with no words are shown by the reply before their message", async () => {
  await Promise.all([send("told", true), send("nameless", true)]);
  await until(() => Boolean(after("told") && after("nameless")), "both have a reply");
  assert.deepEqual([after("told"), after("nameless")], ["m1", nameOf(undefined, "Old logs")]);
});

test("a message that is queued places its comments when its turn starts", async () => {
  await send("queued", true);
  await run("agent.turn.before", { agent: { id: "queued", metadata: metadata("queued") } });
  assert.equal(after("queued"), "");
  entries.queued!.push(user(""));
  await run("agent.turn.before", { agent: { id: "queued", metadata: metadata("queued") } });
  assert.equal(after("queued"), "m2");
});

const row = (agentId: string, comments: Comment[] = [comment]) =>
  ask(keepSent, { agentId, id: "sent-c", ids: ["c"], comments });
const rows = (id: string) =>
  entries[id]!.map(({ item }) => ("kind" in item ? String(item.kind) : item.text));
const inQueue = [{ text: "Then this.", attachments: [{ type: "text", text: attached(comment) }] }];

test("comments sent with typed words have a row under their message", async () => {
  await row("typed");
  await until(() => entries.typed!.length === 4, "the row is there");
  assert.deepEqual(rows("typed").slice(2), ["One question.", SENT]);
});

test("the row of a message that is queued comes with that message", async () => {
  setQueue("behind", inQueue);
  await row("behind");
  await until(() => waitsForQueue("behind"), "it waits");
  setQueue("behind", [...inQueue, "another message"]);
  assert.deepEqual(rows("behind"), ["Why?", "Old logs"]);
  setQueue("behind", ["another message"]);
  entries.behind!.push(user("Then this."));
  await until(() => entries.behind!.length === 4, "the row is there");
  assert.deepEqual(rows("behind").slice(2), ["Then this.", SENT]);
  assert.equal(waitsForQueue("behind"), false);
});

test("a queued message that is taken out, or comes back, leaves no row", async () => {
  for (const id of ["dropped", "back"]) {
    setQueue(id, inQueue);
    await row(id);
    await until(() => waitsForQueue(id), "it waits");
  }
  setQueue("dropped", []);
  await row("back", []);
  setQueue("back", []);
  entries.back!.push(user("Something else."));
  await new Promise((ok) => setTimeout(ok, 4500));
  assert.deepEqual(rows("dropped"), ["Why?", "Old logs"]);
  assert.deepEqual(rows("back"), ["Why?", "Old logs", "Something else."]);
});
