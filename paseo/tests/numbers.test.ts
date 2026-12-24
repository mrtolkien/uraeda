import assert from "node:assert/strict";
import { test } from "node:test";
import { createRowNumbers, digitOf, heldAfter, numberKeysOf, numberOf } from "../client/numbers.ts";

test("the number keys count the rows of the sidebar from the top, up to nine", () => {
  const rows = Array.from({ length: 11 }, (_, index) => `row ${index + 1}`);
  assert.equal(numberOf(rows, "row 1"), 1);
  assert.equal(numberOf(rows, "row 9"), 9);
  assert.equal(numberOf(rows, "row 10"), 0);
  assert.equal(numberOf(rows, "a settled one"), 0);
});

test("they are the keys that Paseo jumps with, on each device", () => {
  assert.equal(numberKeysOf({ browser: false, mac: true }), "Cmd");
  assert.equal(numberKeysOf({ browser: false, mac: false }), "Ctrl");
  assert.equal(numberKeysOf({ browser: true, mac: true }), "Alt");
});

test("the modifier is held from its press to its release, and not with Shift", () => {
  const down = (key: string, shiftKey = false) => ({ type: "keydown", key, shiftKey });
  assert.equal(heldAfter("Cmd", down("Meta")), true);
  assert.equal(heldAfter("Cmd", { type: "keyup", key: "Meta", shiftKey: false }), false);
  assert.equal(heldAfter("Cmd", down("Meta", true)), null);
  assert.equal(heldAfter("Cmd", down("Shift", true)), false);
  // A digit, or another modifier, changes nothing.
  assert.equal(heldAfter("Cmd", down("3")), null);
  assert.equal(heldAfter("Cmd", down("Control")), null);
  assert.equal(heldAfter("Ctrl", down("Control")), true);
  assert.equal(heldAfter("Alt", down("Alt")), true);
});

test("the numbers show while the modifier is held, and follow the rows", () => {
  let rows = ["a", "b"];
  const numbers = createRowNumbers(() => rows);
  let drawn = 0;
  const leave = numbers.subscribe(() => drawn++);
  assert.equal(numbers.of("b"), 0);
  numbers.hold(true);
  assert.equal(numbers.of("b"), 2);
  rows = ["b", "a"];
  numbers.changed();
  assert.equal(numbers.of("b"), 1);
  numbers.hold(false);
  assert.equal(numbers.of("b"), 0);
  leave();
  numbers.hold(true);
  assert.equal(drawn, 3);
});

test("a key says its digit by its place, whatever it types", () => {
  assert.equal(digitOf("Digit3"), 3);
  assert.equal(digitOf("Numpad9"), 9);
  assert.equal(digitOf("Digit0"), 0);
  assert.equal(digitOf("Enter"), 0);
});
