import assert from "node:assert/strict";
import { test } from "node:test";
import { marksFor, picturesFolded, withoutImage } from "../client/image-marks.ts";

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

test("a picture that is taken out takes the notes of its marks with it", () => {
  const notes = (place: number) =>
    `[Image ${place}] with my numbered marks:\n1. Wider\n2. (no note)`;
  assert.equal(withoutImage(`${notes(1)}\n\n`, 1), "");
  assert.equal(withoutImage(`See both\n\n${notes(1)}\n\nThanks`, 1), "See both\n\nThanks");
  assert.equal(withoutImage(`See\n\n${notes(1)}\n\n${notes(2)}\n\n`, 1), `See\n\n${notes(1)}\n\n`);
  assert.equal(withoutImage(`${notes(1)}\n\n${notes(2)}`, 2), notes(1));
});

test("the pictures of a folded line are counted from its name", () => {
  assert.equal(picturesFolded("4 attachments, 3 images, Comment"), 3);
  assert.equal(picturesFolded("12 attachments, 11 images, 1 PDF"), 11);
  assert.equal(picturesFolded("2 attachments, Comment"), 0);
});
