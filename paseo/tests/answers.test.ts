import assert from "node:assert/strict";
import { test } from "node:test";
import { draftOf, inOneLine, nextToAnswer, textOf, wordsBeside } from "../client/answers.ts";

const options = [
  { answer: "Keep `logs` for a **year**" },
  { answer: "Keep" },
  { answer: "Keep all" },
];

test("an answer that is changed again has its option and its words back", () => {
  for (const draft of [
    { option: 0, words: "" },
    { option: 1, words: "but only\n\nthe big ones" },
    { option: 2, words: "" },
    { option: null, words: "None of these" },
  ])
    assert.deepEqual(draftOf(options, textOf(options, draft)), draft);
  assert.deepEqual(draftOf(options, "B. Keep nothing"), { option: null, words: "B. Keep nothing" });
  assert.equal(inOneLine("B. Keep\n\nbut only\nthe big ones"), "B. Keep · but only · the big ones");
  assert.equal(textOf(options, { option: null, words: "  " }), "");
});

test("the next question is the first one below with no answer, then one above", () => {
  const list = [
    { item: { id: "a" }, waits: true, placed: null },
    { item: { id: "b" }, waits: true, placed: null },
    { item: { id: "message" }, waits: false, placed: null },
    { item: { id: "c" }, waits: true, placed: "A. Yes" },
    { item: { id: "d" }, waits: true, placed: null },
  ];
  assert.deepEqual(
    ["a", "b", "d"].map((id) => nextToAnswer(list, id)),
    ["b", "d", "a"],
  );
  assert.equal(nextToAnswer(list.slice(0, 1), "a"), null);
});

test("another answer takes the place of a line that was changed by hand, and keeps other words", () => {
  const options = [{ answer: "Ship today" }, { answer: "Wait" }];
  assert.equal(wordsBeside(options, "A. Ship today, but tomorrow"), "");
  assert.equal(wordsBeside(options, "Not on a Friday"), "Not on a Friday");
});
