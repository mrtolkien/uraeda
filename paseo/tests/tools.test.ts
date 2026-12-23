import type { AgentToolContext } from "@getpaseo/plugin/server";
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { allowOwnTools } from "../server/allow.ts";
import { askTool, closeTool, messageTool } from "../server/inbox.ts";
import { PROGRESS_INSTRUCTIONS } from "../server/progress.ts";
import { openQuestions, readItems } from "../shared/inbox.ts";
import { fakePaseo } from "./paseo.ts";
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
    "set_title_and_progress",
    "send_user_message",
    "ask_user_question",
    "close_user_question",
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

test("agents are told the command in words that a shell can run anywhere", () => {
  assert.ok(PROGRESS_INSTRUCTIONS.includes('"${URAEDA_PROGRESS:-true}" <platform> <state>'));
});
