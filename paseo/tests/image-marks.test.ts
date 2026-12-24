import assert from "node:assert/strict";
import { test } from "node:test";
import { marksFor, withoutImage } from "../client/image-marks.ts";

test("a pasted picture is named by its place, apart from the word before it", () => {
  assert.equal(marksFor(0, 1, ""), "[Image 1] ");
  assert.equal(marksFor(1, 2, "See"), " [Image 2] [Image 3] ");
  assert.equal(marksFor(0, 1, "See\n"), "[Image 1] ");
});

test("a picture that is taken out takes its mark, and the next ones count one less", () => {
  const words = "[Image 1] is wide, [Image 2] is tall, as [Image 3]";
  assert.equal(withoutImage(words, 2), "[Image 1] is wide, is tall, as [Image 2]");
  assert.equal(withoutImage(words, 4), words);
});
