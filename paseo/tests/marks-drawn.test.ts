import assert from "node:assert/strict";
import { test } from "node:test";
import {
  badgeAt,
  headOf,
  type Mark,
  markOf,
  marksIn,
  nameOf,
  notesIn,
  notesText,
  wordsWith,
} from "../client/marks-drawn.ts";

const size = { width: 1000, height: 500 };
const mark = (kind: Mark["kind"], ...points: [number, number][]): Mark => ({
  id: 1,
  kind,
  points: points.map(([x, y]) => ({ x, y })),
});

test("a drag is a mark, and a press with no drag is a number alone", () => {
  const from = { x: 10, y: 10 };
  const to = { x: 90, y: 60 };
  assert.deepEqual(markOf(1, "box", [from, { x: 40, y: 20 }, to], 6)?.points, [from, to]);
  assert.equal(markOf(1, "arrow", [from, { x: 12, y: 11 }], 6)?.kind, "pin");
  // A pen that comes back to its start has still drawn a line.
  assert.equal(markOf(1, "pen", [from, to, from], 6)?.kind, "pen");
  assert.equal(markOf(1, "pen", [], 6), null);
});

test("a number stays whole at the edge of the picture", () => {
  const { x, y } = badgeAt(mark("box", [990, 499], [0, 0]), size);
  assert.ok(x > 0 && y > 0 && x === y);
  const low = badgeAt(mark("arrow", [1000, 500], [20, 20]), size);
  assert.ok(low.x < 1000 && low.y < 500);
});

test("an arrow's head points where it was dragged to, and fits a short arrow", () => {
  const [one, other] = headOf({ x: 0, y: 0 }, { x: 100, y: 0 }, 4);
  assert.ok(one.x < 100 && other.x < 100);
  assert.ok(Math.abs(one.y + other.y) < 0.001);
  assert.ok(headOf({ x: 0, y: 0 }, { x: 5, y: 0 }, 4)[0].x > 0);
});

test("the notes have the numbers of the marks, one line each", () => {
  assert.equal(
    notesText(2, ["Too close\nto the edge", "  "]),
    "[Image 2] with my numbered marks:\n1. Too close to the edge\n2. (no note)",
  );
});

test("the notes go after what was typed", () => {
  const text = notesText(1, ["Here"]);
  assert.equal(wordsWith("", 1, ["Here"]), text);
  assert.equal(wordsWith("Look at this ", 1, ["Here"]), `Look at this\n\n${text}`);
});

test("a picture that is drawn on keeps its name in the words, and the others follow", () => {
  // The second of three is taken out, and comes back as the last one.
  assert.equal(
    wordsWith("[Image 1] before, [Image 2] now, [Image 3] later", 3, ["Here"], {
      place: 2,
      notes: [],
    }),
    `[Image 1] before, [Image 3] now, [Image 2] later\n\n${notesText(3, ["Here"])}`,
  );
  assert.equal(
    wordsWith("[Image 1] ", 1, ["Here"], { place: 1, notes: [] }),
    notesText(1, ["Here"]),
  );
});

test("a picture that is drawn on again has its new notes in the place of the old ones", () => {
  const before = `${notesText(1, ["Old $&"])}\n\nThen this.`;
  assert.equal(
    wordsWith(before, 1, ["New $&", "More"], { place: 1, notes: ["Old $&"] }),
    `${notesText(1, ["New $&", "More"])}\n\nThen this.`,
  );
});

test("the notes that a picture has already are read back from the words", () => {
  const notes = ["One", "(no note)", "3. three"];
  const words = `See\n\n${notesText(2, notes)}\n\n${notesText(1, ["Other"])}`;
  assert.deepEqual(notesIn(words, 2), { first: 1, notes });
  assert.equal(notesIn(words, 3), null);
});

test("a picture that came with marks goes on with the next number", () => {
  assert.equal(marksIn(`${nameOf(12)}PNG`), 12);
  assert.equal(marksIn("Screenshot 2.png"), 0);
  const words = wordsWith("", 1, ["Fourth"], undefined, 4);
  assert.equal(words, "[Image 1] with my numbered marks:\n4. Fourth");
  assert.deepEqual(notesIn(words, 1), { first: 4, notes: ["Fourth"] });
  assert.equal(
    wordsWith(words, 1, ["Fourth", "Fifth"], { place: 1, notes: ["Fourth"] }, 4),
    "[Image 1] with my numbered marks:\n4. Fourth\n5. Fifth",
  );
});
