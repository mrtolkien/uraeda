import assert from "node:assert/strict";
import { test } from "node:test";
import { changeInbox } from "../server/store.ts";
import { INBOX, type Item, openQuestions, READ, readItems, withClosed } from "../shared/inbox.ts";
import { fakePaseo } from "./paseo.ts";

const at = "2026-12-01T10:00:00Z";
const message = (id: string): Item => ({
  kind: "message",
  id,
  at,
  about: `Subject ${id}`,
  message: "Words",
});
const question = (id: string): Item => ({
  kind: "question",
  id,
  at,
  question: `Question ${id}?`,
  why: "",
  context: "",
  options: ["Yes", "No"].map((answer) => ({ answer, effect: "", pros: [], cons: [] })),
});
const idsOf = (items: Item[]) => items.map(({ id }) => id);

test("two messages sent at once are both kept", async () => {
  const { paseo, metadata } = fakePaseo({ id: "a" });
  await Promise.all(
    ["1", "2", "3"].map((id) => changeInbox(paseo, "a", (items) => [...items, message(id)])),
  );
  assert.deepEqual(idsOf(readItems(metadata("a"))), ["1", "2", "3"]);
});

test("the oldest go after 100, and a question that waits never does", async () => {
  const { paseo, metadata } = fakePaseo({ id: "a", metadata: { [INBOX]: [question("q")] } });
  const say = (id: string) => changeInbox(paseo, "a", (items) => [...items, message(id)]);
  for (let index = 0; index < 120; index++) await say(`${index}`);
  const ids = idsOf(readItems(metadata("a")));
  assert.equal(ids.length, 101);
  assert.deepEqual([ids[0], ids[1], ids.at(-1)], ["q", "20", "119"]);

  metadata("a")[READ] = { seen: [], answers: { q: { answer: "Yes", at } } };
  await say("120");
  assert.equal(idsOf(readItems(metadata("a")))[0], "21");
});

test("a question taken back no longer waits", async () => {
  const { paseo, metadata } = fakePaseo({
    id: "a",
    metadata: { [INBOX]: [question("p"), question("q")] },
  });
  await changeInbox(paseo, "a", (items) => withClosed(items, "Question p?"));
  assert.deepEqual(idsOf(openQuestions(metadata("a"))), ["q"]);
});

test("an entry that cannot be read leaves the others", () => {
  const stored = [message("1"), { kind: "poll", id: "2" }, null, question("3")];
  assert.deepEqual(idsOf(readItems({ [INBOX]: stored })), ["1", "3"]);
  assert.deepEqual(readItems({ [INBOX]: "nothing" }), []);
});
