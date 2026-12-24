import assert from "node:assert/strict";
import { test } from "node:test";
import { isTable, longestCells, shortColumns, plain, plainLines } from "../client/blocks.ts";
import { draw } from "../server/reading.ts";
import { LEAST } from "../shared/reading.ts";

const PIE = `pie showData title What the disk held
  "Photos" : 82
  "Old logs" : 61`;
const drawn = (source: string, width?: number) => {
  const picture = draw({ source, ...(width ? { width } : {}) });
  assert.ok(picture.ok);
  return picture;
};
const radius = ({ svg, width }: { svg: string; width: number }) => {
  const [, own] = /viewBox="0 0 ([\d.]+)/.exec(svg) ?? [];
  const [, slice] = /class="pele-slice"[^>]* d="M0,0L[^A]*A([\d.]+)/.exec(svg) ?? [];
  return (Number(slice) * width) / Number(own);
};

test("a pie is drawn large where it has the room, and never wider than it", () => {
  assert.ok(radius(drawn(PIE, 780)) > 180);
  assert.ok(drawn(PIE, 500).width <= 500);
  assert.ok(radius(drawn(PIE, 500)) > 120);
  assert.ok(drawn(PIE, 200).width <= 200 / LEAST);
});

test("the other diagrams keep their size", () => {
  const flow = "flowchart LR\n  A --> B";
  assert.equal(drawn(flow, 780).width, drawn(flow).width);
});

const TABLE = `| Part | Tokens | What is in it |
| --- | --: | --- |
| Claude \\| Code's prompt | **2.6k** | 1.6k of basic rules, and 1.0k on how to write memories |
| Everything else | 4.5k | [Names](https://example.com/a/long/address) |`;

test("a table is told from a line with a bar, and from a heading", () => {
  assert.equal(isTable(TABLE), true);
  assert.equal(isTable("a | b\n--- | ---"), true);
  assert.equal(isTable("a | b\nand more"), false);
  assert.equal(isTable("A heading\n---"), false);
  assert.equal(isTable("| Part | Tokens |"), false);
});

test("the short columns stay on one line, the narrowest first, while the others have room", () => {
  const longest = longestCells(TABLE);
  assert.deepEqual(longest.slice(1), [6, 54]);
  assert.deepEqual(shortColumns(longest, 110), [1, 2]);
  assert.deepEqual(shortColumns(longest, 43), [2]);
  assert.deepEqual(shortColumns(longest, 0), []);
});

test("a table with many columns gives its words the room", () => {
  assert.deepEqual(shortColumns([15, 6, 82, 74], 43), []);
  assert.deepEqual(shortColumns([7, 7, 105], 43), [1, 2]);
  assert.deepEqual(shortColumns([7, 7, 7], 43), [1, 2, 3]);
});

test("a quoted table keeps its cells apart, and a line with a bar is no table", () => {
  const table = "| Service | Size |\n| --- | :--- |\n| `Photos` | 38 GB |\n| | none |";
  assert.equal(plain(table), "Service · Size");
  assert.equal(plainLines(table), "Service · Size\nPhotos · 38 GB\nnone");
  assert.equal(plain("Run `a | b` first"), "Run a  b first");
});
