import type { AgentToolContext } from "@getpaseo/plugin/server";
import assert from "node:assert/strict";
import { test } from "node:test";
import { decideTool } from "../server/inbox.ts";
import { attached } from "../shared/comment.ts";
import { DECISIONS, readDecisions, replyOfDecision } from "../shared/inbox.ts";
import { fakePaseo } from "./paseo.ts";

function session() {
  const { paseo, metadata } = fakePaseo({ id: "a" });
  const notifications = {
    send: async () => assert.fail("A decision notifies nobody"),
  };
  const context = { agent: { id: "a" }, paseo, notifications } as unknown as AgentToolContext;
  const record = async (decision: string, more: { replaces?: string } = {}) => {
    const input = { decision, why: "It is simpler.", instead: ["Two of them"], ...more };
    const result = await decideTool.execute(input, context);
    return typeof result === "string" ? result : (result as { text: string }).text;
  };
  return {
    record,
    list: () => readDecisions(metadata("a")),
    words: () => readDecisions(metadata("a")).map(({ decision }) => decision),
    metadata: () => metadata("a"),
  };
}

test("a decision is kept in order, and notifies nobody", async () => {
  const { record, words } = session();
  assert.equal(await record("Kept one adapter."), "Recorded. Go on with the work.");
  await record("Named it Sync.");
  assert.deepEqual(words(), ["Kept one adapter.", "Named it Sync."]);
});

test("one that takes the place of another keeps its name, with what the human said of it", async () => {
  const { record, list, words } = session();
  await record("Kept one adapter.");
  await record("Named it Sync.");
  const [adapter] = list();
  await record("Made two adapters.", { replaces: "Kept one adapter." });
  assert.deepEqual(words(), ["Named it Sync.", "Made two adapters."]);
  assert.equal(list()[1]!.id, adapter!.id);
  assert.equal(replyOfDecision(list()[1]!), replyOfDecision(adapter!));
  // Said again, as after the agent forgot that it had: it is one line.
  await record("Named it Sync.");
  assert.deepEqual(words(), ["Made two adapters.", "Named it Sync."]);
});

test("words that no decision has add one, and say which are there", async () => {
  const { record, words } = session();
  assert.match(await record("A.", { replaces: "Nothing." }), /^Recorded as a new one/);
  assert.match(await record("B.", { replaces: "Other." }), /These are in it:\n- A\.$/);
  assert.deepEqual(words(), ["A.", "B."]);
});

test("the last hundred stay, and an entry that cannot be read leaves the others", async () => {
  const { record, words } = session();
  for (let index = 0; index < 105; index++) await record(`${index}`);
  assert.equal(words().length, 100);
  assert.equal(words()[0], "5");
  const one = { id: "1", at: "2026-12-01T10:00:00Z", decision: "A.", why: "B.", instead: ["C"] };
  const stored = { [DECISIONS]: [one, { id: "2" }, null, { ...one, id: "3" }] };
  assert.deepEqual(
    readDecisions(stored).map(({ id }) => id),
    ["1", "3"],
  );
  assert.deepEqual(readDecisions({ [DECISIONS]: "nothing" }), []);
});

test("the agent reads that a comment on a decision is about its own choice", () => {
  const comment = { passage: "Kept one adapter.", text: "Make two." };
  assert.match(
    attached({ ...comment, reply: replyOfDecision({ id: "x" }) }),
    /^The user comments on a choice that you made for them, which is in the quote:\n\n<comment>\n<quote>\nKept one adapter\.\n<\/quote>\nMake two\.\n<\/comment>$/,
  );
  assert.match(attached({ ...comment, reply: "r" }), /on a part of your reply/);
});
