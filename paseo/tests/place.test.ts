import assert from "node:assert/strict";
import { test } from "node:test";
import { isPushed, isRead } from "../client/place.ts";

test("the card that fills the middle of the chat is the one that is read", () => {
  assert.equal(isRead({ top: 100, height: 400 }, 600), true);
  assert.equal(isRead({ top: -900, height: 1300 }, 600), true);
  assert.equal(isRead({ top: 350, height: 400 }, 600), false);
  assert.equal(isRead({ top: -500, height: 600 }, 600), false);
});

test("a card is put back when the chat moved it, and never when it grew or the window changed", () => {
  const last = { top: 300, height: 400, pane: 600, from: 1000, whole: 2000 };
  const cases: [string, Partial<typeof last>, boolean][] = [
    ["nothing changed", {}, false],
    ["a turn was folded above it", { top: -500, from: 200, whole: 1200 }, true],
    ["the chat follows a reply that comes under it", { top: 180, whole: 2120 }, true],
    ["it grew at the end of the chat", { top: 277, height: 423, whole: 2023 }, false],
    ["the window is smaller", { top: 200, pane: 500 }, false],
    ["the user scrolled", { top: 180 }, false],
    ["something came above it, and it stayed", { from: 1100, whole: 2100 }, false],
  ];
  for (const [name, change, pushed] of cases)
    assert.equal(isPushed(last, { ...last, ...change }), pushed, name);
});
