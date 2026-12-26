import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

/** Claude Code writes the record of a run once it is over, and the files of its agents beside it. */
const RECORD = /^(.*)\/workflows\/(wf_[\w-]+)\.json$/;

/** The record and the folder of a run, from the log of its subagent: null when it is no workflow. */
export function runFiles(log: string | undefined): { record: string; folder: string } | null {
  const [record, session, run] = RECORD.exec(log ?? "") ?? [];
  return record && run ? { record, folder: `${session}/subagents/workflows/${run}` } : null;
}

/** What sort of thing a step did, for its icon. */
const KINDS = ["shell", "read", "edit", "search", "web", "agent", "answer", "other"] as const;
export type Kind = (typeof KINDS)[number];

export interface Did {
  kind: Kind;
  words: string;
}

/** The most words that a row says of a step. */
const WORDS = 200;
export const oneLine = (text: string) => text.replace(/\s+/g, " ").trim().slice(0, WORDS);

/** The last two names of a path: enough to know the file, and short enough for a row. */
const fileOf = (path: string) => path.split("/").filter(Boolean).slice(-2).join("/");
const addressOf = (url: string) => url.replace(/^\w+:\/\/(www\.)?/, "").replace(/\/$/, "");

type Input = Record<string, unknown>;
const text = (input: Input, key: string) =>
  typeof input[key] === "string" ? (input[key] as string) : "";

const TOOLS: Record<string, (input: Input) => Did> = {
  Bash: (input) => ({
    kind: "shell",
    words: text(input, "description") || text(input, "command").split("\n")[0]!,
  }),
  Read: (input) => ({ kind: "read", words: `Read ${fileOf(text(input, "file_path"))}` }),
  Write: (input) => ({ kind: "edit", words: `Write ${fileOf(text(input, "file_path"))}` }),
  Edit: (input) => ({ kind: "edit", words: `Edit ${fileOf(text(input, "file_path"))}` }),
  NotebookEdit: (input) => ({
    kind: "edit",
    words: `Edit ${fileOf(text(input, "notebook_path"))}`,
  }),
  Grep: (input) => ({ kind: "search", words: `Search for “${text(input, "pattern")}”` }),
  Glob: (input) => ({ kind: "search", words: `Find ${text(input, "pattern")}` }),
  WebSearch: (input) => ({ kind: "web", words: `Search the web for “${text(input, "query")}”` }),
  WebFetch: (input) => ({ kind: "web", words: `Read ${addressOf(text(input, "url"))}` }),
  Agent: (input) => ({ kind: "agent", words: text(input, "description") || "Start a subagent" }),
  Task: (input) => ({ kind: "agent", words: text(input, "description") || "Start a subagent" }),
  Skill: (input) => ({ kind: "other", words: `Use the skill ${text(input, "skill")}` }),
  ToolSearch: () => ({ kind: "other", words: "Look for a tool" }),
  StructuredOutput: () => ({ kind: "answer", words: "Write its answer" }),
};

/** A step in a few words, from the tool that it called. */
export function sayTool(name: string, given: unknown): Did {
  const input = (given && typeof given === "object" ? given : {}) as Input;
  const known = Object.hasOwn(TOOLS, name) ? TOOLS[name]!(input) : null;
  if (known) return { kind: known.kind, words: oneLine(known.words) };
  // A tool of a server is named `mcp__server__tool`.
  const tool = name.split("__").at(-1)!.replaceAll("_", " ");
  const about = Object.values(input).find((value) => typeof value === "string" && value);
  const words = `${tool.charAt(0).toUpperCase()}${tool.slice(1)}`;
  return { kind: "other", words: oneLine(about ? `${words}: ${String(about)}` : words) };
}

const stateSchema = z.enum(["working", "done", "failed", "stopped"]);
export type AgentState = z.output<typeof stateSchema>;

const didSchema = z.object({ kind: z.enum(KINDS), words: z.string() });

const rowSchema = z.object({
  id: z.string(),
  label: z.string(),
  state: stateSchema,
  from: z.string().optional(),
  to: z.string().optional(),
  /** The last step of one that is at work. */
  doing: didSchema.optional(),
  /** Why one failed, when Claude Code says it. */
  why: z.string().optional(),
});
export type AgentRow = z.output<typeof rowSchema>;

const phaseSchema = z.object({ title: z.string().optional(), agents: z.array(rowSchema) });
export type Phase = z.output<typeof phaseSchema>;

/** The agents of a run, by phase. Null when its files are gone. */
export const readRun = defineRpc({
  name: "run.read",
  input: z.object({ agentId: z.string(), run: z.string() }),
  output: z.object({ phases: z.array(phaseSchema) }).nullable(),
});

const stepSchema = z.object({
  id: z.string(),
  /** A step is a tool that it called, or words that it wrote between two. */
  kind: z.enum(KINDS).or(z.literal("words")),
  words: z.string(),
  failed: z.boolean().optional(),
});
export type Step = z.output<typeof stepSchema>;

const agentSchema = rowSchema.extend({
  phase: z.string().optional(),
  prompt: z.string(),
  /** The first steps of a very long run are left out, and their number kept. */
  earlier: z.number(),
  /** Its transcript is so long that its middle was not read: the number above is too low. */
  partly: z.boolean().optional(),
  steps: z.array(stepSchema),
  /** What it answered: words, or the data that its script asked for. */
  answer: z.object({ words: z.string().optional(), data: z.json().optional() }).optional(),
});
export type AgentPage = z.output<typeof agentSchema>;

/** One agent: what it was asked, its steps, and its answer. Null when its files are gone. */
export const readRunAgent = defineRpc({
  name: "run.agent",
  input: z.object({
    agentId: z.string(),
    run: z.string(),
    agent: z.string(),
    /** Of what the caller has: with no change since, `page` is null. */
    stamp: z.string().optional(),
  }),
  output: z.object({ stamp: z.string(), page: agentSchema.nullable() }).nullable(),
});

/** All that a step was given, and what came back, once it is unfolded. */
export const readRunStep = defineRpc({
  name: "run.step",
  input: z.object({ agentId: z.string(), run: z.string(), agent: z.string(), step: z.string() }),
  output: z.object({ input: z.string(), result: z.string().optional() }).nullable(),
});
