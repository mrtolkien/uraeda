import assert from "node:assert/strict";
import { test } from "node:test";
import { afterGone, besideOpen, firstUnread } from "../client/walk.ts";

const stops = (open: string, unread = "") =>
  ["a", "b", "c"].map((ref) => ({ ref, open: ref === open, unread: unread.includes(ref) }));

test("the keyboard goes through the sidebar in its order, and around its ends", () => {
  assert.equal(besideOpen(stops("a"), 1), "b");
  assert.equal(besideOpen(stops("c"), 1), "a");
  assert.equal(besideOpen(stops("a"), -1), "c");
  assert.equal(besideOpen(stops(""), 1), "a");
  assert.equal(besideOpen(stops(""), -1), "c");
  assert.equal(besideOpen([], 1), undefined);
});

test("the first unread session is the highest one that is not open", () => {
  assert.equal(firstUnread(stops("a", "bc")), "b");
  assert.equal(firstUnread(stops("b", "bc")), "c");
  assert.equal(firstUnread(stops("a", "a")), undefined);
});

test("after a session is settled comes the one under it, or the first one at the end", () => {
  const list = ["a", "b", "c"].map((id) => ({ ref: { id }, open: false, unread: false }));
  assert.equal(afterGone(list, ["b"])?.id, "c");
  assert.equal(afterGone(list, ["a", "b"])?.id, "c");
  assert.equal(afterGone(list, ["c"])?.id, "a");
  assert.equal(afterGone(list, ["a", "b", "c"]), undefined);
});
