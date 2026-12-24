import assert from "node:assert/strict";
import { test } from "node:test";
import {
  badgeAt,
  cardAt,
  inside,
  lineOf,
  nameOf,
  notesIn,
  notesText,
  type Pin,
  pinAt,
  pinsIn,
  pinsWith,
  wordsWith,
} from "../client/pins.ts";

const size = { width: 1000, height: 500 };
const pin = (x: number, y: number, words = "", id = 1): Pin => ({ id, x, y, words });
const text = (place: number, ...lines: string[]) => notesText(place, size, lines);

test("a note says its number, its place, and how large the picture is", () => {
  assert.equal(
    text(2, lineOf(pin(412, 230, "Too close\nto the edge ")), lineOf(pin(0, 9, "Here"))),
    "[Image 2] (1000×500), my notes at x, y:\n1. (412, 230) Too close to the edge\n2. (0, 9) Here",
  );
});

test("a place is in whole pixels, and in the picture", () => {
  assert.deepEqual(inside({ x: 12.6, y: -4 }, size), { x: 13, y: 0 });
  assert.deepEqual(inside({ x: 1003, y: 700 }, size), { x: 1000, y: 500 });
});

test("a number is whole in the picture, and never over its place", () => {
  const places = [
    [500, 250],
    [0, 0],
    [1000, 0],
    [0, 500],
    [1000, 500],
  ] as const;
  for (const [x, y] of places) {
    const badge = badgeAt({ x, y }, size, 20);
    assert.ok(badge.x >= 20 && badge.x <= 980 && badge.y >= 20 && badge.y <= 480, `${x}, ${y}`);
    assert.ok(Math.hypot(badge.x - x, badge.y - y) > 20);
  }
});

test("a press on a number is about the note that is on top", () => {
  const pins = [pin(100, 100, "a", 1), pin(110, 100, "b", 2)];
  assert.equal(pinAt(pins, { x: 122, y: 85 }, size, 20)?.id, 2);
  assert.equal(pinAt(pins, { x: 300, y: 85 }, size, 20), undefined);
});

test("the card of a note is in the room, and beside its place when it can be", () => {
  const room = { width: 1000, height: 600 };
  assert.ok(cardAt({ x: 100, y: 100 }, room, 300, 40).left >= 150);
  assert.ok(cardAt({ x: 950, y: 100 }, room, 300, 40).left + 300 < 950);
  const phone = { width: 390, height: 700 };
  for (const x of [5, 195, 385]) {
    const { left } = cardAt({ x, y: 100 }, phone, 300, 22);
    assert.ok(left >= 8 && left + 300 <= 382);
  }
  // No side has the width: it is under the place, or over the number when it is low.
  assert.equal(cardAt({ x: 195, y: 100 }, phone, 300, 22).top, 132);
  assert.equal(cardAt({ x: 195, y: 600 }, phone, 300, 22).bottom, 132);
});

test("the notes go after what was typed", () => {
  const notes = text(1, "(1, 2) Here");
  assert.equal(wordsWith("", 1, notes), notes);
  assert.equal(wordsWith("Look at this ", 1, notes), `Look at this\n\n${notes}`);
});

test("a picture that gets notes keeps its name in the words, and the others follow", () => {
  // The second of three is taken out, and comes back as the last one.
  const notes = text(3, "(1, 2) Here");
  assert.equal(
    wordsWith("[Image 1] before, [Image 2] now, [Image 3] later", 3, notes, 2),
    `[Image 1] before, [Image 3] now, [Image 2] later\n\n${notes}`,
  );
  assert.equal(wordsWith("[Image 1] ", 1, text(1, "(1, 2) Here"), 1), text(1, "(1, 2) Here"));
});

test("new notes take the place of the old ones, also when those were changed by hand", () => {
  const before = `See\n\n${text(1, "(1, 2) Old, by hand $&")}\n\nThen this.`;
  const notes = text(1, "(1, 2) New $&", "(3, 4) More");
  assert.equal(wordsWith(before, 1, notes, 1), `See\n\n${notes}\n\nThen this.`);
});

test("notes are read back from the words, with what was changed in them", () => {
  const words = `See\n\n${text(2, "(1, 2) One", "(3, 4) 3. three")}\n\n${text(1, "(5, 6) Other")}`;
  const found = notesIn(words, 2);
  assert.deepEqual(found, { first: 1, lines: ["(1, 2) One", "(3, 4) 3. three"] });
  assert.equal(notesIn(words, 3), null);
  const pins = [pin(1, 2, "Before", 1), pin(3, 4, "Before", 2)];
  const had = { first: 1, lines: [], pins };
  const wordsOf = (now: typeof found) => pinsWith(had, now).pins.map((one) => one.words);
  assert.deepEqual(wordsOf(found), ["One", "3. three"]);
  // A line that was taken out leaves no way to tell which note it was.
  assert.equal(pinsWith(had, { first: 1, lines: ["(1, 2) One"] }), had);
  assert.equal(pinsWith(had, null), had);
});

test("a note stays open to changes when the picture came with numbers already", () => {
  const had = { first: 1, lines: ["(1, 2) One"], pins: [pin(3, 4, "Before", 7)] };
  assert.deepEqual(pinsWith(had, { first: 1, lines: ["(1, 2) By hand", "(3, 4) After"] }), {
    first: 1,
    lines: ["(1, 2) By hand"],
    pins: [pin(3, 4, "After", 7)],
  });
});

test("a picture that came with notes goes on with the next number", () => {
  assert.equal(pinsIn(`${nameOf(12)}PNG`), 12);
  assert.equal(pinsIn("Screenshot 2.png"), 0);
  const words = wordsWith("", 1, notesText(1, size, ["(1, 2) Fourth"], 4));
  assert.deepEqual(notesIn(words, 1), { first: 4, lines: ["(1, 2) Fourth"] });
});
