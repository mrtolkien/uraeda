import type { AgentToolContext } from "@getpaseo/plugin/server";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mock, test } from "node:test";
import { allowOwnTools } from "../server/allow.ts";
import { askTool, closeTool, messageTool } from "../server/inbox.ts";
import { progressTool } from "../server/progress.ts";
import { openQuestions, readItems } from "../shared/inbox.ts";
import { readProgress } from "../shared/progress.ts";
import { fakePaseo, saveSession } from "./paseo.ts";
import { fakeServer } from "./server.ts";

const options = ["Yes", "No"].map((answer) => ({ answer, effect: "", pros: [], cons: [] }));
const ask = (question: string) => ({ question, why: "", context: "", options });

/** What a tool gets from Paseo, with the notifications that it sends. */
function session(send: (notification: object) => Promise<unknown> = async () => ({})) {
  const { paseo, metadata } = fakePaseo({ id: "a" });
  const context = { agent: { id: "a" }, paseo, notifications: { send } };
  return {
    context: context as unknown as AgentToolContext,
    metadata: () => metadata("a"),
  };
}

test("a notification that is refused does not lose the message, nor say that it failed", async () => {
  const logged = mock.method(console, "error", () => {});
  const { context, metadata } = session(async () => {
    throw new Error("Too many");
  });
  await messageTool.execute({ about: "Sync", message: "It works." }, context);
  await askTool.execute(ask("Which day?"), context);
  assert.equal(readItems(metadata()).length, 2);
  assert.equal(logged.mock.callCount(), 2);
});

test("a question is closed in its own words, and other words say which ones wait", async () => {
  const { context, metadata } = session();
  const close = async (question: string) => {
    const result = await closeTool.execute({ question }, context);
    return typeof result === "string" ? result : (result as { text: string }).text;
  };
  await askTool.execute(ask("Which day?"), context);
  await askTool.execute(ask("Which month?"), context);
  assert.match(await close("What day?"), /Nothing was closed.*\n- Which day\?\n- Which month\?$/);
  assert.equal(await close("Which day?"), "Closed.");
  assert.deepEqual(
    openQuestions(metadata()).map(({ question }) => question),
    ["Which month?"],
  );
  assert.match(await close("Which day?"), /Nothing was closed.*\n- Which month\?$/);
});

test("only the plugin's own tools run without a permission", async () => {
  const { paseo } = fakePaseo({ id: "a" });
  const allowed: string[] = [];
  const respondToPermission = async ({ requestId }: { requestId: string }) => {
    allowed.push(requestId);
  };
  const { server, run } = fakeServer({
    ...paseo,
    agents: { ref: () => ({ respondToPermission }) },
  } as never);
  allowOwnTools(server);
  const tools = [
    "final_reply",
    "set_title_and_progress",
    "send_user_message",
    "ask_user_question",
    "close_user_question",
    "record_decision",
  ];
  const others = [
    { kind: "tool", mcp: { server: "paseo", tool: "create_agent" } },
    { kind: "tool", mcp: { server: "other", tool: "send_user_message" } },
    { kind: "question", mcp: { server: "paseo", tool: "send_user_message" } },
    { kind: "tool" },
  ];
  const requests = [
    ...tools.map((tool) => ({ id: tool, kind: "tool", mcp: { server: "paseo", tool } })),
    ...others.map((other, index) => ({ id: `other ${index}`, ...other })),
  ];
  for (const request of requests)
    await run("agent.permission.before", { agent: { id: "a" }, request });
  assert.deepEqual(allowed, tools);

  const before = { kind: "mcp", server: "own", tool: "read" };
  const config = { model: "m", toolPolicy: { preapproved: [before] } };
  const [changed] = await run("agent.create.before", { request: { config } });
  assert.deepEqual((changed as { config: object }).config, {
    model: "m",
    toolPolicy: {
      preapproved: [before, ...tools.map((tool) => ({ kind: "mcp", server: "paseo", tool }))],
    },
  });
});

test("a session without a project, which Paseo hides from plugins, keeps all that it said", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "a home-"));
  const last = process.env.PASEO_HOME;
  process.env.PASEO_HOME = home;
  t.after(() => {
    if (last === undefined) delete process.env.PASEO_HOME;
    else process.env.PASEO_HOME = last;
    rmSync(home, { recursive: true });
  });
  const { paseo, metadata } = fakePaseo({ id: "a", hidden: true });
  const send = async () => ({});
  const context = { agent: { id: "a" }, paseo, notifications: { send } } as never;
  const stages = ["Install", "Run"];
  // Nothing can be read: nothing is written over it.
  await assert.rejects(async () => progressTool.execute({ stage: "Run" }, context), /no session a/);
  assert.deepEqual(metadata("a"), {});
  saveSession({ id: "a", cwd: "/", metadata: {} });
  await progressTool.execute({ kind: "job", title: "Try it", stages, stage: "Install" }, context);
  await progressTool.execute({ stage: "Run", now: "Downloads" }, context);
  const { kind, title, stage, stages: kept } = readProgress(metadata("a"));
  assert.deepEqual(
    { kind, title, stage, kept },
    { kind: "job", title: "Try it", stage: "Run", kept: stages },
  );
  await messageTool.execute({ about: "One", message: "1" }, context);
  await messageTool.execute({ about: "Two", message: "2" }, context);
  assert.equal(readItems(metadata("a")).length, 2);
});

test("a session without a name is asked for one", async () => {
  const { context } = session();
  const say = async (input: object) => JSON.stringify(await progressTool.execute(input, context));
  assert.match(await say({ now: "Reads" }), /pass title and kind/);
  assert.doesNotMatch(await say({ title: "Try it", kind: "job" }), /pass title/);
  assert.doesNotMatch(await say({ now: "Builds" }), /pass title/);
});
