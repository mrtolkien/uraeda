import assert from "node:assert/strict";
import { test } from "node:test";
import { ALONE, stepsOf } from "../client/steps.ts";
import type { Subagent } from "../shared/flow.ts";

const now = Date.UTC(2026, 11, 1, 12);
const hour = (at: number) => new Date(Date.UTC(2026, 11, 1, at)).toISOString();
const subagent = (id: string, stage?: string): Subagent => ({
  id,
  task: id,
  state: "done",
  at: hour(10),
  ...(stage ? { stage } : {}),
});

test("a file goes to the step that writes it, or to the last one before", () => {
  const progress = { stages: ["Proposal", "Spec", "Build"], stage: "Build" };
  const written = [
    { path: "specs/a/spec.md", role: "spec" },
    { path: "specs/a/plan.md", role: "plan" },
    { path: "specs/a/mockups/list.png", role: "views" },
  ];
  const [proposal, spec, build] = stepsOf(progress, written, [], now);
  assert.deepEqual(
    spec!.files.map(({ name }) => name),
    ["Spec", "Plan"],
  );
  assert.deepEqual(
    proposal!.pictures.map(({ name }) => name),
    ["List"],
  );
  assert.deepEqual(build!.files, []);
});

test("the agent's words for a file, and its step, win over the usual ones", () => {
  const steps = stepsOf(
    {
      stages: ["Views", "Build"],
      stage: "Build",
      artifacts: [{ target: "mockups/list.png", title: "The new list", stage: "Build" }],
    },
    [{ path: "mockups/list.png", role: "views" }],
    [],
    now,
  );
  assert.deepEqual(
    steps.map(({ pictures }) => pictures.map(({ name }) => name)),
    [[], ["The new list"]],
  );
});

test("a step says if it is over, and how long it took", () => {
  const since = { Spec: hour(9), Build: hour(11) };
  const steps = stepsOf(
    { stages: ["Spec", "Plan", "Build", "Ship"], stage: "Build", since },
    [],
    [],
    now,
  );
  assert.deepEqual(
    steps.map(({ mark, took }) => [mark, took]),
    [
      ["done", "2 h"],
      ["done", ""],
      ["now", "1 h"],
      ["next", ""],
    ],
  );
});

test("a subagent is under its step, and under the first one when it named none", () => {
  const since = { Spec: hour(9), Build: hour(11) };
  const progress = { stages: ["Spec", "Build"], stage: "Build", since };
  const steps = stepsOf(progress, [], [subagent("early"), subagent("builder", "Build")], now);
  assert.deepEqual(
    steps.map(({ subagents }) => subagents.map(({ id }) => id)),
    [["early"], ["builder"]],
  );
  const [alone] = stepsOf({}, [], [subagent("one")], now);
  assert.deepEqual([alone!.name, alone!.mark, alone!.subagents.length], [ALONE, "now", 1]);
});
