import assert from "node:assert/strict";
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  truncateSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { lineSplitter } from "../server/lines.ts";
import { answerRuns } from "../server/run-view.ts";
import { SUBAGENTS } from "../shared/flow.ts";
import { readRun, readRunAgent, readRunStep, sayTool } from "../shared/run.ts";
import { fakePaseo } from "./paseo.ts";
import { fakeServer } from "./server.ts";

const AT = "2026-12-01T10:00:00.000Z";
const at = (seconds: number) => new Date(Date.parse(AT) + seconds * 1000).toISOString();
const jsonl = (lines: object[]) => lines.map((line) => `${JSON.stringify(line)}\n`).join("");

const asked = (words: string) => ({
  type: "user",
  uuid: "asked",
  timestamp: at(0),
  message: {
    content: `[Workflow harness — computed task] Not from the user. The computed task text follows:\n  ${words.replaceAll("\n", "\n  ")}`,
  },
});
const calls = (id: string, name: string, input: object, seconds = 10) => ({
  type: "assistant",
  uuid: `uses-${id}`,
  timestamp: at(seconds),
  message: { stop_reason: "tool_use", content: [{ type: "tool_use", id, name, input }] },
});
const answers = (id: string, content: string, failed = false) => ({
  type: "user",
  uuid: `result-${id}`,
  timestamp: at(20),
  message: {
    content: [
      { type: "tool_result", tool_use_id: id, content, ...(failed ? { is_error: true } : {}) },
    ],
  },
});

/** A session with one workflow, the files that Claude Code writes of it, and the plugin's reader. */
function workflow(context: TestContext, state: "working" | "done" = "working") {
  const home = mkdtempSync(join(tmpdir(), "run-"));
  context.after(() => rmSync(home, { recursive: true }));
  const folder = join(home, "subagents", "workflows", "wf_1-a");
  mkdirSync(folder, { recursive: true });
  mkdirSync(join(home, "workflows"));
  const record = join(home, "workflows", "wf_1-a.json");
  const one = { id: "1", task: "Review the rules", state, at: AT, log: record };
  const other = { id: "2", task: "Read the docs", state: "done", at: AT };
  const fake = fakePaseo({ id: "a", metadata: { [SUBAGENTS]: [one, other] } });
  const { server, ask } = fakeServer(fake.paseo);
  answerRuns(server);
  const journal = join(folder, "journal.jsonl");
  return {
    folder,
    record,
    fake,
    add: (...lines: object[]) => appendFileSync(journal, jsonl(lines)),
    write: (agent: string, ...lines: object[]) =>
      appendFileSync(join(folder, `agent-${agent}.jsonl`), jsonl(lines)),
    run: () => ask(readRun, { agentId: "a", run: "1" }),
    agent: (agent: string, stamp?: string) =>
      ask(readRunAgent, { agentId: "a", run: "1", agent, ...(stamp ? { stamp } : {}) }),
    step: (agent: string, step: string) =>
      ask(readRunStep, { agentId: "a", run: "1", agent, step }),
    ask,
  };
}
const started = (agentId: string, label: string, phase: string) => ({
  type: "started",
  key: label,
  agentId,
  label,
  phase,
});
const ended = (type: "result" | "failed", agentId: string, label: string) => ({
  type,
  key: label,
  agentId,
});

test("a run that goes on lists its agents by phase, with their last step or why they failed", async (context) => {
  const { add, write, run, fake } = workflow(context);
  assert.deepEqual(await run(), { phases: [] }, "it has no journal yet");
  add(started("a1", "the dates", "Review"), started("a2", "the times", "Review"));
  add(started("a3", "the weeks", "Verify"), ended("failed", "a2", "the times"));
  write("a1", asked("Review the dates."), calls("t1", "Bash", { description: "Run the tests" }));
  write("a2", asked("Review the times."), {
    type: "assistant",
    uuid: "e",
    timestamp: at(30),
    isApiErrorMessage: true,
    message: { content: [{ type: "text", text: "API Error: 529 Overloaded" }] },
  });
  const listed = await run();
  assert.deepEqual(listed, {
    phases: [
      {
        title: "Review",
        agents: [
          {
            id: "a1",
            label: "the dates",
            state: "working",
            from: at(0),
            doing: { kind: "shell", words: "Run the tests" },
          },
          {
            id: "a2",
            label: "the times",
            state: "failed",
            from: at(0),
            to: at(30),
            why: "529 Overloaded",
          },
        ],
      },
      { title: "Verify", agents: [{ id: "a3", label: "the weeks", state: "working" }] },
    ],
  });
  assert.doesNotMatch(JSON.stringify(fake.metadata("a")), /dates|Overloaded/, "nothing is stored");
});

test("a run that is over is listed from its record, and the journal says which broke", async (context) => {
  const { add, record, run } = workflow(context, "done");
  add(started("a1", "first", "Review"), started("a2", "second", "Review"));
  add(ended("result", "a1", "first"), ended("failed", "a2", "second"));
  const agent = (agentId: string, state: string, more: object = {}) => ({
    type: "workflow_agent",
    agentId,
    label: agentId,
    phaseTitle: "Review",
    state,
    startedAt: Date.parse(AT),
    ...more,
  });
  writeFileSync(
    record,
    JSON.stringify({
      status: "completed",
      timestamp: at(100),
      workflowProgress: [
        { type: "workflow_phase", title: "Review" },
        agent("a1", "done", { durationMs: 42_000 }),
        // Done in the record, and failed in the journal: its answer did not fit.
        agent("a2", "done", { durationMs: 1000 }),
        agent("a3", "error", { durationMs: 2000, error: "Error: it broke\n    at run (x:1)" }),
        agent("a4", "progress"),
      ],
    }),
  );
  const [review] = (await run())!.phases;
  assert.deepEqual(
    review!.agents.map(({ id, state, to, why }) => [id, state, to, why]),
    [
      ["a1", "done", at(42), undefined],
      ["a2", "failed", at(1), undefined],
      ["a3", "failed", at(2), "It broke"],
      ["a4", "stopped", undefined, undefined],
    ],
  );
});

test("an agent's page has what it was asked, its steps, and its answer, and each step its details", async (context) => {
  const { add, write, agent, step } = workflow(context, "done");
  add(started("a1", "the dates", "Review"), ended("result", "a1", "the dates"));
  write(
    "a1",
    asked("Review the dates.\nReport what is wrong."),
    // What was sent to the model, which some setups keep beside the conversation.
    { type: "api-request", params: {} },
    calls("t1", "Bash", { command: "cargo test", description: "Run the tests" }),
    answers("t1", "1 failed", true),
    calls("t2", "Read", { file_path: "/home/x/todo/src/due.rs" }),
    answers("t2", "fn parse_due"),
    calls("t3", "StructuredOutput", { wrong: ["31 February"] }),
    answers("t3", "Structured output provided successfully"),
  );
  const first = await agent("a1");
  assert.equal(first!.page!.prompt, "Review the dates.\nReport what is wrong.");
  assert.deepEqual(first!.page!.steps, [
    { id: "t1", kind: "shell", words: "Run the tests", failed: true },
    { id: "t2", kind: "read", words: "Read src/due.rs" },
  ]);
  assert.deepEqual(first!.page!.answer, { data: { wrong: ["31 February"] } });
  assert.deepEqual(await step("a1", "t1"), { input: "cargo test", result: "1 failed" });
  assert.equal((await agent("a1", first!.stamp))!.page, null, "nothing changed since");
  write("a1", calls("t4", "Grep", { pattern: "due" }));
  assert.equal((await agent("a1", first!.stamp))!.page!.steps.length, 3);
});

test("of a transcript too long to read whole, the start and the end are shown, with no count", async (context) => {
  const { add, write, agent, folder } = workflow(context);
  add(started("a1", "long", "Review"));
  write("a1", asked("Review."), calls("t1", "Read", { file_path: "/a/first" }));
  // A hole of 25 MB, which takes no room on the disk, is one line that is too long to be kept.
  const log = join(folder, "agent-a1.jsonl");
  truncateSync(log, 25_000_000);
  appendFileSync(log, "\n");
  write("a1", calls("t2", "Read", { file_path: "/a/last" }));
  const { page } = (await agent("a1"))!;
  assert.equal(page!.partly, true);
  assert.equal(page!.prompt, "Review.");
  assert.equal(page!.steps.at(-1)!.words, "Read a/last");
});

test("words are the answer of an agent that ended with them", async (context) => {
  const { add, write, agent } = workflow(context, "done");
  add(started("a1", "the dates", "Review"), ended("result", "a1", "the dates"));
  write("a1", asked("Review."), {
    type: "assistant",
    uuid: "w",
    timestamp: at(5),
    message: { stop_reason: "end_turn", content: [{ type: "text", text: "All dates are right." }] },
  });
  const { page } = (await agent("a1"))!;
  assert.deepEqual([page!.answer, page!.steps], [{ words: "All dates are right." }, []]);
});

test("only the agents of a run that the session recorded are read", async (context) => {
  const { add, write, folder, ask, agent, step } = workflow(context);
  add(started("a1", "one", "Review"), started("../../secret", "two", "Review"));
  write("a1", asked("Review."), calls("t1", "Read", { file_path: "/etc/x" }));
  write("unlisted", asked("Secret."));
  assert.equal(await ask(readRun, { agentId: "a", run: "2" }), null, "it is no workflow");
  assert.equal(await ask(readRun, { agentId: "a", run: "9" }), null, "the session has none");
  assert.equal(await agent("unlisted"), null);
  assert.equal(await agent("../../secret"), null);
  assert.equal(await step("unlisted", "t1"), null);
  // A link is not followed, wherever it leads.
  const outside = join(folder, "outside.txt");
  writeFileSync(outside, jsonl([asked("Secret.")]));
  add(started("a2", "linked", "Review"));
  symlinkSync(outside, join(folder, "agent-a2.jsonl"));
  assert.equal((await agent("a2"))!.page!.prompt, "");
});

test("a line that is too long is left out, and the ones after it are read", () => {
  const lines: string[] = [];
  const take = lineSplitter((line) => lines.push(line), 10);
  for (const piece of ["one\ntwo is far too ", "long for it\nthr", "ee\nfour\n"])
    take(Buffer.from(piece));
  assert.deepEqual(lines, ["one", "three", "four"]);
});

test("a step is said in a few words, whatever its tool", () => {
  assert.deepEqual(sayTool("Bash", { command: "ls -a\npwd" }), { kind: "shell", words: "ls -a" });
  assert.deepEqual(sayTool("WebFetch", { url: "https://www.example.com/a/" }), {
    kind: "web",
    words: "Read example.com/a",
  });
  assert.deepEqual(sayTool("mcp__paseo__browser_click", { ref: "@e1" }), {
    kind: "other",
    words: "Browser click: @e1",
  });
  assert.deepEqual(sayTool("constructor", {}), { kind: "other", words: "Constructor" });
});
