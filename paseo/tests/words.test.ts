import assert from "node:assert/strict";
import { test } from "node:test";
import { wordsChanged } from "../shared/words.ts";

test("a changed text keeps every word that it had, and every one that it has", () => {
  const [before, after] = ["A row is one line high, and is cut.", "A row is two lines high."];
  const pieces = wordsChanged(before, after);
  const without = (kind: string) =>
    pieces
      .filter((one) => one.kind !== kind)
      .map(({ text }) => text)
      .join("")
      .replace(/\s+/g, " ")
      .trim();
  assert.equal(without("new").replace(" .", "."), before);
  assert.equal(without("gone").replace(" .", "."), after);
  assert.deepEqual(wordsChanged("", "New."), [{ text: "New.", kind: "new" }]);
  assert.deepEqual(wordsChanged("Same.", "Same."), [{ text: "Same.", kind: "same" }]);
  assert.deepEqual(
    wordsChanged("a: b", "a:  b").map(({ kind }) => kind),
    ["gone", "new"],
  );
});

test("no letter of a changed text is lost beside spaces that changed too", () => {
  for (const [before, after] of [
    ["one\n\nfoo", "one bar"],
    ["a:\n    old: 1", "a:\n  new: 1"],
    ["a  b c", "a d c"],
    ["cut  ", "whole"],
  ] as const) {
    const text = (without: string) =>
      wordsChanged(before, after)
        .filter(({ kind }) => kind !== without)
        .map((one) => one.text)
        .join("");
    assert.equal(text("gone"), after);
    assert.equal(text("new").replace(/\s/g, ""), before.replace(/\s/g, ""));
  }
});
