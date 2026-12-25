import assert from "node:assert/strict";
import { test } from "node:test";
import {
  areaOf,
  fitOf,
  readLine,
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
  radiusFor,
  wordsWith,
  wordsWithout,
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

test("a drag marks a box, whichever corner it starts from, and a tap marks a point", () => {
  const box = { x: 100, y: 50, far: { x: 300, y: 200 } };
  assert.deepEqual(areaOf({ x: 100, y: 50 }, { x: 300, y: 200 }, size, 8), box);
  assert.deepEqual(areaOf({ x: 300, y: 50 }, { x: 100, y: 200 }, size, 8), box);
  assert.deepEqual(areaOf({ x: 100, y: 50 }, { x: 105, y: 53 }, size, 8), { x: 105, y: 53 });
  // One that leaves the picture ends at its edge.
  assert.deepEqual(areaOf({ x: 900, y: 50 }, { x: 1400, y: 60 }, size, 8)?.far, {
    x: 1000,
    y: 60,
  });
});

test("a drag can start beside the picture, and marks nothing when it stays there", () => {
  assert.deepEqual(areaOf({ x: -20, y: -9 }, { x: 40, y: 30 }, size, 8), {
    x: 0,
    y: 0,
    far: { x: 40, y: 30 },
  });
  assert.equal(areaOf({ x: -40, y: 10 }, { x: -20, y: 90 }, size, 8), null);
  assert.equal(areaOf({ x: -4, y: 10 }, { x: -4, y: 10 }, size, 8), null);
  // A press on the very edge that slips off is still on the picture.
  assert.deepEqual(areaOf({ x: 2, y: 10 }, { x: -3, y: 10 }, size, 8), { x: 0, y: 10 });
});

test("a picture is shown whole, and never over 100% of the screen's pixels", () => {
  const room = { width: 1056, height: 1000 };
  assert.equal(fitOf(size, room, 28, 1), 1);
  assert.equal(fitOf(size, room, 28, 2), 0.5);
  assert.equal(fitOf({ width: 100, height: 40 }, room, 28, 2), 0.5);
  assert.equal(fitOf({ width: 4000, height: 500 }, room, 28, 2), 0.25);
  assert.equal(fitOf(size, { width: 0, height: 0 }, 28, 2), 0);
});

test("a line of the message box says its place, unless that was taken out", () => {
  assert.deepEqual(readLine("(1, 2) to (3, 4) Wide"), {
    place: { x: 1, y: 2, far: { x: 3, y: 4 } },
    words: "Wide",
  });
  assert.deepEqual(readLine("(0, 0) to (9, 0) Up").place, { x: 0, y: 0, far: { x: 9, y: 0 } });
  assert.deepEqual(readLine("(0, 2) Here"), { place: { x: 0, y: 2 }, words: "Here" });
  assert.deepEqual(readLine("Here"), { place: null, words: "Here" });
});

test("a note on a box says both corners, and is read back without them", () => {
  const boxed = { ...pin(100, 50, "Too wide"), far: { x: 300, y: 200 } };
  assert.equal(lineOf(boxed), "(100, 50) to (300, 200) Too wide");
  const had = { first: 1, lines: [], pins: [boxed] };
  const now = notesIn(text(1, "(100, 50) to (300, 200) Too tall"), 1);
  assert.deepEqual(pinsWith(had, now).pins, [{ ...boxed, words: "Too tall" }]);
});

test("the number of a box is out of the box", () => {
  for (const [x, y] of [
    [500, 250],
    [500, 0],
    [0, 250],
  ] as const) {
    const badge = badgeAt({ x, y, far: { x: x + 200, y: y + 100 } }, size, 20);
    assert.ok(badge.x + 20 <= x || badge.y + 20 <= y, `${x}, ${y}`);
  }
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

test("the card of a note covers its box only when there is no room beside it", () => {
  const room = { width: 1000, height: 600 };
  const box = { x: 100, y: 100, far: { x: 500, y: 300 } };
  assert.deepEqual(cardAt(box, room, 300, 40), { left: 510, top: 100 });
  const foot = { x: 100, y: 450, far: { x: 500, y: 550 } };
  assert.deepEqual(cardAt(foot, room, 300, 40), { left: 510, bottom: 50 });
  assert.ok(cardAt({ ...box, x: 400, far: { x: 900, y: 300 } }, room, 300, 40).left + 300 < 400);
  const phone = { width: 390, height: 700 };
  const wide = (y: number, to: number) =>
    cardAt({ x: 20, y, far: { x: 370, y: to } }, phone, 300, 22);
  assert.deepEqual(wide(50, 200), { left: 45, top: 210 });
  assert.deepEqual(wide(500, 650), { left: 45, bottom: 232 });
  assert.deepEqual(wide(50, 600), { left: 45, bottom: 8 });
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

test("a picture with no notes is only named, and one that lost its notes keeps its name", () => {
  assert.equal(wordsWithout("", 1), "[Image 1] ");
  assert.equal(wordsWithout("Look at this", 2), "Look at this [Image 2] ");
  assert.equal(
    wordsWithout(`See\n\n${text(1, "(1, 2) Here")}\n\nThen this.`, 1, 1),
    "See\n\n[Image 1]\n\nThen this.",
  );
  assert.equal(wordsWithout("[Image 1] and [Image 2] ", 2, 1), "[Image 2] and [Image 1] ");
  assert.equal(pinsIn(nameOf(0)), 0);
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

test("a number is whole on a picture that is hardly larger", () => {
  for (const size of [
    { width: 160, height: 20 },
    { width: 24, height: 24 },
    { width: 1200, height: 760 },
  ]) {
    const radius = radiusFor(size);
    for (const y of [0, size.height / 2, size.height]) {
      const badge = badgeAt({ x: size.width / 2, y }, size, radius);
      assert.ok(badge.y - radius >= 0 && badge.y + radius <= size.height, `${size.height}: ${y}`);
    }
  }
});
