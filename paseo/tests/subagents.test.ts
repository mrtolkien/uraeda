import assert from "node:assert/strict";
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { recordSubagents } from "../server/subagents.ts";
import { readSubagents } from "../shared/flow.ts";
import { PROGRESS } from "../shared/progress.ts";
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
