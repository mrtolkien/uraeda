import assert from "node:assert/strict";
import { test } from "node:test";
import { changeProgress } from "../server/store.ts";
import { FEATURE } from "../shared/feature.ts";
import { readSubagents, SUBAGENTS } from "../shared/flow.ts";
import { mergeParts, PROGRESS, progressInput, readProgress, withSaid } from "../shared/progress.ts";
import { TURN } from "../shared/turn.ts";
import { fakePaseo } from "./paseo.ts";

const minute = (at: number) => new Date(Date.UTC(2026, 11, 1, 10, at)).toISOString();

test("parts keep their place and their times", () => {
  const says = (parts: ReturnType<typeof mergeParts>, name: string, state: string, at: number) =>
    mergeParts(parts, [{ name, state: state as "done" }], minute(at));
  let parts = says([], "Linux", "working", 0);
  parts = says(parts, "Mac", "waiting", 1);
  parts = says(parts, "Linux", "failed", 5);
  assert.deepEqual(parts[0], { name: "Linux", state: "failed", from: minute(0), to: minute(5) });
  parts = says(parts, "Linux", "working", 8);
  assert.deepEqual(parts[0], { name: "Linux", state: "working", from: minute(8) });
  parts = says(parts, "Linux", "done", 12);
  parts = says(parts, "Linux", "done", 20);
  assert.deepEqual(parts[0], { name: "Linux", state: "done", from: minute(8), to: minute(12) });
  assert.deepEqual(parts[1], { name: "Mac", state: "waiting" });
});

test("a session waits for its own job until it says something else", () => {
  const waiting = withSaid({}, { now: "The tests run", waits: true }, minute(1)).progress;
  assert.equal(waiting.waits, minute(1));
  assert.equal(readProgress({ [PROGRESS]: waiting }).waits, minute(1));
  assert.equal("waits" in withSaid(waiting, { now: "Look at it" }, minute(2)).progress, false);
});

test("a session counts on others until it says something else", () => {
  const input = progressInput.parse({ now: "Read it", wait_for: [" b1 ", "CI of #345"] });
  const counting = withSaid({}, input, minute(1)).progress;
  const read = readProgress({ [PROGRESS]: counting });
  assert.deepEqual(read.waitFor, { at: minute(1), of: ["b1", "CI of #345"] });
  assert.equal("wait_for" in counting, false);
  assert.equal("waitFor" in withSaid(counting, { now: "Look at it" }, minute(2)).progress, false);
});

test("a step missing from the list goes after the current one", () => {
  const before = { stages: ["Spec", "Build", "Review"], stage: "Spec" };
  const { progress, added } = withSaid(before, { stage: "Plan" }, minute(0));
  assert.deepEqual(progress.stages, ["Spec", "Plan", "Build", "Review"]);
  assert.equal(added, "Plan");
  const same = withSaid(before, { stage: "build" }, minute(0));
  assert.deepEqual(
    [same.progress.stage, same.progress.stages, same.added],
    ["Build", before.stages, undefined],
  );
});

test("a step keeps when it started and its last words, and takes no tasks of the one before", () => {
  let { progress } = withSaid(
    {},
    { stages: ["Plan", "Build"], stage: "Plan", tasks: ["a", "b"], done: 1, now: "Reads" },
    minute(0),
  );
  ({ progress } = withSaid(progress, { stage: "Plan", now: "Two tasks" }, minute(3)));
  ({ progress } = withSaid(progress, { stage: "Build", now: "Task 1" }, minute(5)));
  assert.deepEqual(progress.since, { Plan: minute(0), Build: minute(5) });
  assert.deepEqual(progress.said, { Plan: "Two tasks", Build: "Task 1" });
  assert.deepEqual([progress.tasks, progress.done], [[], 0]);
  ({ progress } = withSaid(progress, { done: 3 }, minute(6)));
  ({ progress } = withSaid(progress, { stage: "Review", tasks: ["c"] }, minute(7)));
  assert.deepEqual([progress.tasks, progress.done], [["c"], 0]);
});

test("an artifact goes to the step that made it last, once", () => {
  let { progress } = withSaid(
    {},
    { stages: ["Views", "Build"], stage: "Views", artifacts: [{ target: "a.png" }] },
    minute(0),
  );
  ({ progress } = withSaid(
    progress,
    { stage: "Build", artifacts: [{ target: "a.png", title: "The list" }] },
    minute(1),
  ));
  assert.deepEqual(progress.artifacts, [{ target: "a.png", title: "The list", stage: "Build" }]);
});

test("a feature that goes on in a new session keeps its steps, but not the first message", async () => {
  const feature = { [FEATURE]: { folder: "specs/2026-12-01-reminders" } };
  const turn = (at: number) => ({ [TURN]: { from: minute(at) } });
  const own = { id: "own", task: "Review", state: "working", at: minute(9) };
  const { paseo, metadata } = fakePaseo(
    {
      id: "old",
      metadata: {
        ...feature,
        ...turn(5),
        [PROGRESS]: {
          stages: ["Spec", "Build"],
          stage: "Spec",
          ask: { words: "Hi", pictures: [] },
        },
        [SUBAGENTS]: [{ id: "s", task: "Research", state: "done", at: minute(0) }],
      },
    },
    {
      id: "older",
      // Only its last turn counts: a comment that is written on it today changes it too.
      updatedAt: "2026-12-02T10:00:00Z",
      metadata: { ...feature, ...turn(1), [PROGRESS]: { stage: "Old" } },
    },
    {
      id: "elsewhere",
      project: "notes",
      metadata: { ...feature, ...turn(8), [PROGRESS]: { stage: "Elsewhere" } },
    },
    { id: "new", metadata: { ...feature, [SUBAGENTS]: [own] } },
    { id: "other", metadata: {} },
  );
  const build = (id: string) =>
    changeProgress(paseo, id, (before) => ({ ...before, stage: "Build" }));
  await build("new");
  assert.deepEqual(readProgress(metadata("new")), { stages: ["Spec", "Build"], stage: "Build" });
  const tasks = readSubagents(metadata("new")).map(({ task }) => task);
  assert.deepEqual(tasks, ["Research", "Review"]);
  await build("other");
  assert.deepEqual(readProgress(metadata("other")), { stage: "Build" });
});

test("a field or an entry that cannot be read leaves the others", () => {
  const stored = {
    title: "Release 2.4",
    kind: "party",
    parts: [
      { name: "Mac", state: "done" },
      { name: "Linux", state: "green" },
    ],
  };
  assert.deepEqual(readProgress({ [PROGRESS]: stored }), {
    title: "Release 2.4",
    parts: [{ name: "Mac", state: "done" }],
  });
});
