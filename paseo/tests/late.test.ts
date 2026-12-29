import assert from "node:assert/strict";
import { test } from "node:test";
import { blocks, plain } from "../client/blocks.ts";
import { changeKept } from "../server/store.ts";
import { recordTurns } from "../server/turn.ts";
import { type End, withEnds } from "../shared/asked.ts";
import { answerTo, keptComments } from "../shared/comment.ts";
import { openQuestions, READ, readDecisions, readItems, readRead } from "../shared/inbox.ts";
import type { Metadata } from "../shared/stored.ts";
import { TURN } from "../shared/turn.ts";
import { fakePaseo } from "./paseo.ts";
import { fakeServer } from "./server.ts";

const ask = (question: string, ...answers: string[]) =>
  `:::ask ${question}\n${answers.map((one) => `- ${one} | It is so.`).join("\n")}\n:::`;
const clock = (time: string) => `2026-12-01T${time}:00Z`;
const end = (name: string, text: string, from = "10:00", more: Partial<End> = {}): End => ({
  name,
  text,
  at: clock(from),
  from: clock(from),
  ...more,
});
const after = (metadata: Metadata, ...ends: End[]): Metadata => ({
  ...metadata,
  ...withEnds(metadata, ends),
});
const ids = (metadata: Metadata) => openQuestions(metadata).map(({ id }) => id);
const SHIP = ask("Ship it?", "Now", "Later");
const said = (metadata: Metadata) =>
  keptComments.read(metadata).map(({ question, text }) => [question, text]);

test("an answer that was given while the turn ran is one to the same question of its reply", () => {
  const first = after({}, end("one", SHIP));
  const answers = { "reply:one:0": { answer: "B. Later", at: clock("11:05") } };
  const given = { ...first, [READ]: { seen: [], answers } };
  const next = after(given, end("two", SHIP, "11:00"));
  assert.deepEqual(ids(next), []);
  assert.equal(readRead(next).answers["reply:two:0"]?.answer, "B. Later");
  // One from before the turn was read by the agent, who asks once more.
  assert.deepEqual(ids(after(given, end("two", SHIP, "11:10"))), ["reply:two:0"]);
});

test("what a device still writes to a question that was asked again is said of the one that waits", async () => {
  const next = after({}, end("one", SHIP), end("two", SHIP, "11:00"));
  const fake = fakePaseo({ id: "a", metadata: next });
  const act = (name: "draft" | "finish" | "remove" | "see", ...args: unknown[]) =>
    changeKept(fake.paseo, "a", name, args);
  await act("draft", "reply:one:0", { option: 1, words: "reply:one:0" });
  const draft = { option: 1, words: "reply:one:0" };
  assert.deepEqual(readRead(fake.metadata("a")).drafts, { "reply:two:0": draft });
  const old = { id: "reply:one:0", question: "Ship it?" };
  await act("finish", { ...answerTo(old, "A. Now"), open: "chat" });
  await act("finish", { ...answerTo(old, "B. Later"), open: "chat" });
  assert.deepEqual(said(fake.metadata("a")), [["reply:two:0", "B. Later"]]);
  await act("remove", ["answer-reply:one:0"]);
  assert.deepEqual(said(fake.metadata("a")), []);
  await act("see", ["reply:one:0"]);
  assert.deepEqual(readRead(fake.metadata("a")).seen, ["reply:one:0"]);
});

test("an answer that waits is no answer to a question with other choices, and its words stay", () => {
  const first = after({}, end("one", SHIP));
  const [ship] = openQuestions(first);
  const other = end("two", ask("Ship it?", "Never", "Now"), "11:00");
  const waits = (text: string) =>
    after({ ...first, [keptComments.name]: [answerTo(ship!, text)] }, other);
  const next = waits("B. Later\n\nAfter the feast");
  assert.deepEqual(said(next), []);
  assert.deepEqual(readRead(next).drafts?.["reply:two:0"], {
    option: null,
    words: "After the feast",
  });
  assert.deepEqual(said(waits("After the feast")), [["reply:two:0", "After the feast"]]);
});

test("two questions with the same words in one reply both wait", () => {
  const text = `${ask("Which look?", "Round", "Square")}\n\n${ask("Which look?", "Dark", "Light")}`;
  assert.deepEqual(ids(after({}, end("one", text))), ["reply:one:0", "reply:one:1"]);
});

const row = (type: string, time: string, turnId: string, text = "", messageId = "") => ({
  item: { type, text, messageId },
  timestamp: clock(time),
  turnId,
});
async function ended(timeline: object[], event: object, metadata: Metadata = {}) {
  const fake = fakePaseo({
    id: "a",
    metadata: { [TURN]: { from: clock("10:00") }, ...metadata },
    timeline: timeline as never,
  });
  const { server, run } = fakeServer(fake.paseo);
  recordTurns(server);
  await run("agent.turn.after", { agent: { id: "a" }, outcome: { kind: "completed" }, ...event });
  return fake.metadata("a");
}

test("a turn has the rows that Paseo says are of it: one that overtook it, and words that came into it", async () => {
  const rows = [
    row("user_message", "09:00", "old"),
    row("assistant_message", "09:01", "old", ask("Never stored?", "Yes", "No"), "old"),
    row("user_message", "10:00", "one"),
    row("assistant_message", "10:03", "one", "Looking.", "mid"),
    row("user_message", "10:04", "one", "Quickly"),
    row("assistant_message", "10:10", "one", SHIP, "last"),
    row("user_message", "10:11", "two"),
    row("assistant_message", "10:12", "two", ask("Too early?", "Yes", "No"), "next"),
  ];
  const made = { id: "d", at: clock("10:02"), decision: "It is so", why: "So", instead: ["Not"] };
  const next = await ended(rows, { turnId: "one" }, { "uraeda.decisions": [made] });
  assert.deepEqual(ids(next), ["reply:last:0"]);
  assert.equal(readDecisions(next)[0]?.reply, "last");
});

test("a reply that was stopped asks what is whole in it", async () => {
  const cut = `${SHIP}\n\n:::ask Which database?\n- Postgres | You ke`;
  const rows = [
    row("user_message", "10:00", "one"),
    row("assistant_message", "10:03", "one", cut, "m"),
  ];
  const outcome = { kind: "canceled", reason: "stop" };
  assert.deepEqual(ids(await ended(rows, { turnId: "one", outcome })), ["reply:m:0"]);
  assert.equal(readItems(await ended(rows, { turnId: "one" })).length, 2);
});

test("the parts of a reply go on after code in one line, and after code with a fence in it", () => {
  const all = `\`\`\`just try\`\`\`\n\n${SHIP}\n\n\`\`\`\`md\n\`\`\`md\n${SHIP}\n\`\`\`\n\`\`\`\`\n\nEnd.`;
  assert.deepEqual(
    blocks(all).map(({ text }) => text.split("\n")[0]),
    ["```just try```", ":::ask Ship it?", "````md", "End."],
  );
  assert.equal(plain(":::missing\n- No test on Android\n:::"), "No test on Android");
  assert.equal(plain(":::run\njust try\n:::"), "just try");
});
