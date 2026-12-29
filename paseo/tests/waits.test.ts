import type { AgentToolContext } from "@getpaseo/plugin/server";
import type { PluginAgentSnapshot } from "@getpaseo/plugin";
import assert from "node:assert/strict";
import { test } from "node:test";
import { stateOf } from "../client/state.ts";
import { progressTool } from "../server/progress.ts";
import { recordTurns } from "../server/turn.ts";
import { fakePaseo } from "./paseo.ts";
import { fakeServer } from "./server.ts";

const PREVIEW = "Serve the preview";
const TESTS = "Run the tests";

/** A session that is played turn by turn, with its state in the sidebar after each one. */
function played(heartbeats = 0) {
  const { paseo, metadata, setCommands, startTurn } = fakePaseo({
    id: "a",
    heartbeats,
  });
  const { server, run } = fakeServer(paseo);
  recordTurns(server);
  const agent = { id: "a", background: false };
  const say = (input: object) =>
    progressTool.execute(input, { agent, paseo } as unknown as AgentToolContext) as Promise<{
      text: string;
    }>;
  const state = (count: number) =>
    stateOf(
      {
        status: "idle",
        requiresAttention: true,
        backgroundWork: { count },
        metadata: metadata("a"),
      } as unknown as PluginAgentSnapshot,
      false,
    );
  return {
    say,
    state,
    setCommands,
    async turn(by: "human" | "job", running: string[], says?: object) {
      // Two turns are never in the same millisecond.
      await new Promise((ok) => setTimeout(ok, 2));
      startTurn("a", by === "human" ? "user_message" : "tool_call");
      await run("agent.turn.before", { agent });
      setCommands("a", ...running);
      if (says) await say(says);
      await run("agent.turn.after", { agent, outcome: { kind: "completed" } });
      return state(running.length);
    },
  };
}

test("a session that waits for its job is at work until the job is over, a preview beside it or not", async () => {
  const { turn, state } = played();
  assert.equal(await turn("human", [PREVIEW], { now: "Look at it" }), "ready");
  assert.equal(await turn("human", [PREVIEW, TESTS], { waits: true }), "working");
  assert.equal(await turn("job", [PREVIEW, TESTS]), "working", "woken, and silent");
  assert.equal(state(1), "ready", "the tests ended, and no turn came");
  assert.equal(await turn("job", [PREVIEW]), "ready", "woken by their end, and silent");
});

test("a schedule of a session is no command that it left running", async () => {
  const { turn } = played(1);
  assert.equal(await turn("human", [], { now: "Every morning at 8" }), "ready");
  assert.equal(await turn("human", [TESTS], { waits: true }), "working");
});

test("a session is ready once it says something else, or answered the human", async () => {
  const { turn } = played();
  assert.equal(await turn("human", [TESTS], { waits: true }), "working");
  assert.equal(await turn("human", [TESTS]), "ready", "it answered");
  assert.equal(await turn("job", [TESTS], { waits: true }), "working", "it says it again");
  assert.equal(await turn("job", [PREVIEW], { now: "Look at it" }), "ready");
});

test("a session that says nothing of what it left running is ready", async () => {
  const { turn } = played();
  assert.equal(await turn("human", [TESTS]), "ready");
});

test("a session is asked once about what it leaves running", async () => {
  const { say, turn, setCommands } = played();
  setCommands("a", PREVIEW);
  assert.match((await say({ now: "Look at it" })).text, /Still running: "Serve the preview"/);
  await turn("human", [PREVIEW], { now: "Look at it" });
  assert.doesNotMatch((await say({ now: "Changes the colour" })).text, /Still running/);
  setCommands("a", PREVIEW, TESTS);
  assert.match((await say({ now: "Runs the tests" })).text, /Still running: "Run the tests"\./);
  assert.doesNotMatch((await say({ waits: true })).text, /Still running/);
});
