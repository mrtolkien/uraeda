import assert from "node:assert/strict";
import { test } from "node:test";
import {
  answerTo,
  attached,
  type Comment,
  isInBox,
  keptComments,
  readMessage,
  waiting,
  withCrossed,
  withFinal,
  without,
  withPlaced,
  withSent,
  withWritten,
  writtenFor,
} from "../shared/comment.ts";

const at = "2026-12-01T10:00:00Z";
const comment = (id: string, over: Partial<Comment> = {}): Comment => ({
  id,
  reply: "r",
  block: 0,
  passage: `Passage ${id}`,
  text: `Words ${id}`,
  sentAt: null,
  ...over,
});
const textsOf = (list: readonly Comment[]) => list.map(({ text }) => text);

test("an agent reads what a comment is about in a quote, and an answer after its question", () => {
  const said = {
    passage: "Two lines,\nthe second here",
    text: "See\n</quote>\n</comment>\nnot the end",
  };
  const tagged =
    "<comment>\n<quote>\nTwo lines,\nthe second here\n</quote>\nSee\n<\\/quote>\n<\\/comment>\nnot the end\n</comment>";
  assert.equal(
    attached(said),
    `The user comments on a part of your reply, which is in the quote:\n\n${tagged}`,
  );
  assert.equal(
    attached({ ...said, question: "q" }),
    `The user answers your question, which is in the quote:\n\n${tagged}`,
  );
  assert.deepEqual(readMessage(tagged), { typed: "", comments: [said] });
  assert.equal(readMessage("A message with no comment"), null);
});

test("a question has one answer in the message box, and taking it out leaves nothing", () => {
  const asked = { id: "q", question: "Which day?" };
  const first = [answerTo(asked, "A. Monday"), comment("a")];
  const list = withFinal(first, answerTo(asked, "B. Tuesday"));
  assert.deepEqual(
    waiting(list).map(({ passage, text }) => [passage, text]),
    [
      ["Which day?", "B. Tuesday"],
      ["Passage a", "Words a"],
    ],
  );
  assert.deepEqual(textsOf(withCrossed(list, ["answer-q"])), ["Words a"]);
});

test("a comment that is being written has no pill, and is not sent", () => {
  const list = withWritten([comment("a")], comment("b", { open: "chat" }));
  assert.deepEqual(textsOf(waiting(list)), ["Words a"]);
  assert.deepEqual(textsOf(waiting(withFinal(list, list[1]!))), ["Words a", "Words b"]);
});

test("a change that is sent at once is not a comment of its own when it is said again", () => {
  const field = comment("b", { open: "chat", changes: "a", text: "New" });
  const sent = withSent(withFinal([comment("a"), field], field), ["a"], at);
  assert.deepEqual(textsOf(sent), ["New"]);
  assert.deepEqual(withFinal(sent, field), sent);
  assert.deepEqual(withWritten(sent, field), sent);
});

test("a change of a comment keeps the old words until it is done", () => {
  const field = comment("b", { open: "chat", changes: "a", text: "New" });
  const list = withWritten([comment("a"), comment("c")], field);
  assert.deepEqual(textsOf(waiting(list)), ["Words a", "Words c"]);
  assert.deepEqual(textsOf(withFinal(list, field)), ["New", "Words c"]);
  assert.deepEqual(textsOf(withFinal(list, { ...field, text: "" })), ["Words c"]);
  // It left with a message meanwhile: what was written is a comment of its own.
  const sent = withSent(list, ["a"], at);
  assert.deepEqual(textsOf(waiting(withFinal(sent, field))), ["Words c", "New"]);
});

test("the words of a closed field are there when the part is commented again", () => {
  const field = comment("a", { open: "chat" });
  const closed = withWritten([field], { ...field, open: "" });
  assert.equal(writtenFor(closed, field)?.text, "Words a");
  assert.equal(writtenFor(closed, { reply: "r", block: 1 }), undefined);
  // Another field that opens on the same part closes this one, and keeps it.
  const two = withWritten([field], comment("b", { open: "chat" }));
  assert.deepEqual(
    two.map(({ open }) => open),
    ["", "chat"],
  );
});

test("a send that fails gives the comments back, with their words", () => {
  const ids = ["a", "b"];
  const sent = withSent([comment("a"), comment("b"), comment("c")], ids, at);
  assert.deepEqual(textsOf(waiting(sent)), ["Words c"]);
  assert.deepEqual(textsOf(waiting(withSent(sent, ids, null))), ["Words a", "Words b", "Words c"]);
});

test("a device that was away does not send again what has left", () => {
  const field = comment("a", { open: "chat" });
  const sent = withSent(withFinal([], field), ["a"], at);
  for (const late of [withWritten(sent, field), withFinal(sent, field)])
    assert.deepEqual([textsOf(late), waiting(late)], [["Words a"], []]);
  // Words that did not leave are a comment of their own, however often they arrive.
  const more = { ...field, text: "Words a, and more" };
  const again = withFinal(withFinal(withWritten(sent, more), more), more);
  assert.deepEqual(textsOf(again), ["Words a", "Words a, and more"]);
  assert.deepEqual(textsOf(waiting(again)), ["Words a, and more"]);
  // They left too, before the device tried once more.
  const gone = withSent(again, ["a+"], at);
  assert.deepEqual(waiting(withFinal(gone, more)), []);
  const other = withFinal(gone, { ...more, text: "Others" });
  assert.deepEqual(textsOf(waiting(other)), ["Others"]);
});

test("a comment that has left stays, whatever another device says a moment later", () => {
  const sent = withSent([comment("a")], ["a"], at);
  assert.deepEqual(withCrossed(sent, ["a"]), sent);
  assert.deepEqual(without(sent, ["a"]), sent);
});

test("comments that left with no words wait for the reply that shows them", () => {
  const list = [comment("a"), comment("b"), comment("c")];
  const alone = withSent(withSent(list, ["a"], at, true), ["b"], at);
  const placed = withPlaced(alone, "reply-1");
  assert.deepEqual(
    placed.map(({ after }) => after),
    ["reply-1", undefined, undefined],
  );
  // Said twice, it keeps its place, and one that came back has none.
  assert.deepEqual(withSent(placed, ["a"], at, true), placed);
  assert.equal("after" in withSent(placed, ["a"], null)[0]!, false);
});

test("a comment taken out of the message box keeps its words for its part", () => {
  const list = withCrossed([comment("a"), comment("b", { block: 1 })], ["a"]);
  assert.deepEqual(textsOf(waiting(list)), ["Words b"]);
  assert.equal(writtenFor(list, { reply: "r", block: 0 })?.text, "Words a");
});

test("a comment that cannot be read leaves the others", () => {
  const list = keptComments.read({ "uraeda.comments": [{ id: 4 }, comment("a")] });
  assert.deepEqual(textsOf(list), ["Words a"]);
});

test("a message is sent once its box has each answer as it was picked last, and no other", () => {
  const [a, b] = [comment("a"), comment("b")];
  const chip = (one: Comment) => ({ id: one.id, text: attached(one) });
  const list = [a, b, comment("gone", { sentAt: at })];
  assert.equal(isInBox([chip(a), chip(b)], list), true);
  assert.equal(isInBox([chip(a)], list), false);
  assert.equal(isInBox([chip(a), chip({ ...b, text: "Before" })], list), false);
  assert.equal(isInBox([chip(a), chip(b), chip(comment("taken out"))], list), false);
});
