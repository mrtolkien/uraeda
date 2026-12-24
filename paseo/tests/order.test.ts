import assert from "node:assert/strict";
import { test } from "node:test";
import { byPlace, NO_PROJECT, withMoved, withPlaced } from "../client/order.ts";

const project = (projectId: string | null) => ({ projectId, projectDisplayName: projectId });
const sorted = (order: string[], ...ids: (string | null)[]) =>
  ids
    .map(project)
    .sort(byPlace(order))
    .map(({ projectId }) => projectId);

test("projects stay as they were placed, and the others follow by name", () => {
  assert.deepEqual(sorted([], "moyo", null, "books"), ["books", "moyo", null]);
  assert.deepEqual(sorted([NO_PROJECT, "moyo"], "books", "moyo", null, "app"), [
    null,
    "moyo",
    "app",
    "books",
  ]);
});

test("a project that is dragged takes its new place", () => {
  assert.deepEqual(withMoved(["a", "b", "c"], "a", 2), ["b", "c", "a"]);
  assert.deepEqual(withMoved(["a", "b", "c"], "c", 0), ["c", "a", "b"]);
  assert.deepEqual(withMoved(["a", "b", "c"], "b", 1), ["a", "b", "c"]);
});

test("a project that is not on screen keeps its place under the same project", () => {
  assert.deepEqual(withPlaced(["a", "gone", "b"], ["a", "b", "new"], ["b", "a", "new"]), [
    "b",
    "a",
    "gone",
    "new",
  ]);
  assert.deepEqual(withPlaced(["gone", "a"], ["a", "b"], ["b", "a"]), ["gone", "b", "a"]);
});
