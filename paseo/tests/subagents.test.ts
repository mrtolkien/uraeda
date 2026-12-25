import assert from "node:assert/strict";
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { recordSubagents } from "../server/subagents.ts";
import type { PluginAgentSnapshot } from "@getpaseo/plugin";
import { stateOf } from "../client/state.ts";
import { readSubagents, SUBAGENTS } from "../shared/flow.ts";
import { PROGRESS } from "../shared/progress.ts";
import { TURN } from "../shared/turn.ts";
import { fakePaseo } from "./paseo.ts";
import { fakeServer, until } from "./server.ts";

/** A session in its build stage, whose turn runs, with the recorder on it. */
async function session(context: TestContext) {
  context.mock.timers.enable({ apis: ["setInterval"] });
  const folder = mkdtempSync(join(tmpdir(), "subagents-"));
  const fake = fakePaseo({ id: "a", metadata: { [PROGRESS]: { stage: "Build" } } });
  const { server, run } = fakeServer(fake.paseo);
  const stop = recordSubagents(server);
  context.after(() => {
    stop();
    rmSync(folder, { recursive: true });
  });
  const agent = { id: "a", workspaceId: "w", background: false, parentAgentId: null, title: "" };
  await run("agent.turn.before", { agent });
  const all = () => readSubagents(fake.metadata("a"));
  return {
    run,
    agent,
    all,
    folder,
    say: (item: object) => fake.say("a", item),
    setWorkspace: fake.setWorkspace,
    log: join(folder, "one.output"),
    one: (id: string) => all().find((subagent) => subagent.id === id),
    call: (callId: string, status: string, detail: object = {}) =>
      fake.say("a", {
        type: "tool_call",
        name: "Agent",
        callId,
        status,
        detail: { type: "unknown", input: { description: `Task ${callId}` }, ...detail },
      }),
    look: () => context.mock.timers.tick(4000),
  };
}
const line = (type: string, stop_reason: string | null, timestamp = "2026-12-01T10:05:00Z") =>
  `${JSON.stringify({ type, timestamp, message: { stop_reason } })}\n`;
const launched = (log: string) => ({
  output: `Async agent launched successfully. output_file: ${log}`,
});

test("a subagent that answers is done, and one that fails is failed", async (context) => {
  const { call, one } = await session(context);
  const card = { type: "sub_agent", description: "Read the docs", input: undefined };
  call("1", "running", card);
  await until(() => one("1")?.state === "working", "the first starts");
  assert.equal(one("1")?.stage, "Build");
  assert.equal(one("1")?.task, "Read the docs");
  call("1", "completed", card);
  call("2", "failed");
  await until(() => one("1")?.state === "done" && one("2")?.state === "failed", "both end");
  assert.ok(one("1")?.to);
});

test("one in the background ends when its log does", async (context) => {
  const { call, one, look, log } = await session(context);
  writeFileSync(log, line("user", null));
  call("1", "completed", launched(log));
  await until(() => one("1")?.log === log, "it starts");
  const still = async (why: string) => {
    look();
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(one("1")?.state, "working", why);
  };
  await still("it has only its task");
  appendFileSync(log, line("assistant", "tool_use"));
  await still("it calls a tool");
  appendFileSync(log, line("user", null) + '{"type":"assis');
  await still("its last line is still being written");
  writeFileSync(log, line("assistant", "end_turn") + line("user", null));
  await still("it was asked for more after an answer");
  writeFileSync(log, line("user", null) + line("assistant", "end_turn"));
  look();
  await until(() => one("1")?.state === "done", "its answer is seen");
  assert.equal(one("1")?.to, "2026-12-01T10:05:00Z");
});

test("the end of a long log is enough", async (context) => {
  const { call, one, look, log } = await session(context);
  writeFileSync(log, `${"x".repeat(1_000_000)}\n${line("assistant", "end_turn")}`);
  call("1", "completed", launched(log));
  await until(() => one("1")?.log === log, "it starts");
  look();
  await until(() => one("1")?.state === "done", "its answer is seen");
});

test("a log is no longer read once its session is closed", async (context) => {
  const { call, one, look, log, run, agent } = await session(context);
  call("1", "completed", launched(log));
  await until(() => one("1")?.log === log, "it starts");
  await run("agent.close.after", { agent });
  writeFileSync(log, line("assistant", "end_turn"));
  look();
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(one("1")?.state, "working");
});

test("one that never says its end is over when nothing runs any more", async (context) => {
  const { call, one, run, agent, setWorkspace } = await session(context);
  call("1", "completed", { output: "Async agent launched successfully." });
  await until(() => one("1")?.state === "apart", "it starts");
  await run("agent.turn.after", { agent, outcome: { kind: "completed" } });
  assert.equal(one("1")?.state, "apart", "the workspace still runs");
  setWorkspace("done");
  await run("agent.turn.after", { agent, outcome: { kind: "completed" } });
  assert.equal(one("1")?.state, "done");
});

test("an agent of Paseo's own works again with each of its turns", async (context) => {
  const { run, one } = await session(context);
  const agent = { id: "c", parentAgentId: "a", title: "Review", background: false };
  await run("agent.turn.before", { agent });
  assert.equal(one("c")?.state, "working");
  await run("agent.turn.after", { agent, outcome: { kind: "failed" } });
  assert.equal(one("c")?.state, "failed");
  await run("agent.turn.before", { agent });
  assert.deepEqual(
    [one("c")?.state, one("c")?.to, one("c")?.stage],
    ["working", undefined, "Build"],
  );
});

/** Starts a workflow as Claude answers it in Paseo, and gives the record that its end writes. */
async function workflow(context: TestContext) {
  const all = await session(context);
  const { folder, say, one } = all;
  mkdirSync(join(folder, "workflows"));
  const record = join(folder, "workflows", "wf_1a-2.json");
  const words = [
    "Workflow launched in background. Task ID: w1",
    "Summary: Score the apps",
    `Transcript dir: ${folder}/subagents/workflows/wf_1a-2`,
    `Script file: ${folder}/workflows/scripts/score-wf_1a-2.js`,
  ].join("\n");
  const detail = { type: "unknown", input: { script: "…" }, output: { output: words } };
  const start = async () => {
    say({ type: "tool_call", name: "Workflow", callId: "1", status: "completed", detail });
    await until(() => one("1")?.log === record, "it starts");
  };
  const ends = (status: string, timestamp = new Date(Date.now() + 1000).toISOString()) =>
    writeFileSync(record, JSON.stringify({ status, timestamp }));
  const still = async (why: string) => {
    all.look();
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(one("1")?.state, "working", why);
  };
  return { ...all, start, ends, still };
}

test("a session that waits for a workflow is at work until the workflow is over", async (context) => {
  const { start, ends, still, look, one, all } = await workflow(context);
  const state = () =>
    stateOf(
      {
        status: "idle",
        requiresAttention: true,
        backgroundWork: { count: 0 },
        metadata: { [TURN]: { from: "", to: "", waits: true }, [SUBAGENTS]: all() },
      } as unknown as PluginAgentSnapshot,
      false,
    );
  await start();
  assert.equal(one("1")?.task, "Score the apps");
  assert.equal(state(), "working");
  await still("it has no record yet");
  ends("running");
  await still("its record says that it runs");
  ends("completed");
  look();
  await until(() => one("1")?.state === "done", "its end is seen");
  assert.equal(state(), "ready");
});

test("a workflow that is resumed is not over by the record of its last run", async (context) => {
  const { start, ends, still, look, one } = await workflow(context);
  ends("completed", "2026-12-01T10:00:00Z");
  await start();
  await still("the record is older than its start");
  ends("failed");
  look();
  await until(() => one("1")?.state === "failed", "its own end is seen");
});

test("a workflow that is stopped without a record is over when nothing runs any more", async (context) => {
  const { start, still, look, one, setWorkspace } = await workflow(context);
  await start();
  await still("the workspace runs");
  setWorkspace("done");
  look();
  await until(() => one("1")?.state === "done", "its end is seen");
});
