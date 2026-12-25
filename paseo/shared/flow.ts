import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
import { listOf, type Metadata } from "./stored.ts";

/** The subagents of a session, recorded by the server while it runs. */
export const SUBAGENTS = "uraeda.subagents";

/**
 * How far a workflow is. `agents` has a letter for each agent that it started, in that order: done,
 * failed, or with no end. `phases` names those that agents are at work in, while it runs.
 */
const runSchema = z.object({ agents: z.string(), phases: z.string().optional() });
export type Run = z.output<typeof runSchema>;
/** The letters of `agents`. */
export const DONE = "d";
export const FAILED = "f";
export const OPEN = "w";

export interface Tally {
  started: number;
  done: number;
  failed: number;
}
export const tallyOf = ({ agents }: Run): Tally => ({
  started: agents.length,
  done: agents.split(DONE).length - 1,
  failed: agents.split(FAILED).length - 1,
});

/** What runs: more agents can still start, so their number is never given as a total. */
export function runWords(run: Run): { words: string; failed: string } {
  const { started, done, failed } = tallyOf(run);
  return {
    words: `${done} done of ${started} started`,
    failed: failed ? `${failed} failed` : "",
  };
}

/** What is left to say of one that is over, in a few words. */
export function overWords(run: Run): {
  words: string;
  failed: boolean;
  /** Each of its agents is done: it earns its tick. */
  whole: boolean;
} {
  const { started, done, failed } = tallyOf(run);
  const whole = done === started;
  if (failed) return { words: `${failed} of ${started} agents failed`, failed: true, whole };
  if (!whole) return { words: `${done} of ${started} done`, failed: false, whole };
  return { words: `${started} agent${started === 1 ? "" : "s"}`, failed: false, whole };
}

const subagentSchema = z.object({
  id: z.string(),
  task: z.string(),
  /** `apart` runs in the background of a provider that does not say when it ends. */
  state: z.enum(["working", "apart", "done", "failed"]),
  /** The stage that it was started in. */
  stage: z.string().optional(),
  at: z.string(),
  to: z.string().optional(),
  /** The log of one that runs in the background: its end says when it answered. */
  log: z.string().optional(),
  /** An agent of Paseo's own, with a chat of its own. */
  own: z.boolean().optional(),
  /** Of a workflow, which runs many agents. */
  run: runSchema.optional(),
});
export type Subagent = z.output<typeof subagentSchema>;

const subagents = listOf(subagentSchema);
export const readSubagents = (metadata: Metadata): Subagent[] =>
  subagents.safeParse(metadata[SUBAGENTS]).data ?? [];

/** What was heard of a subagent: its id, and what changed. */
export type SubagentNews = Partial<Subagent> & { id: string };

/** The subagents with the news of one: it ends once, and only what started it says its stage. */
export function withNews(
  before: Subagent[],
  { id, ...news }: SubagentNews,
  at: string,
  stage?: string,
): Subagent[] {
  const last = before.find((one) => one.id === id);
  const over = news.state === "done" || news.state === "failed";
  if (!last) {
    const started = {
      id,
      task: "Subagent",
      state: "working" as const,
      ...(stage ? { stage } : {}),
      at,
    };
    return [...before, { ...started, ...news, ...(over ? { to: at } : {}) }];
  }
  if (last.state !== "working") return before;
  // The card of one that was started in the background is completed as soon as it is started.
  if (last.log) return before;
  const same = (Object.keys(news) as (keyof typeof news)[]).every((key) => news[key] === last[key]);
  if (same) return before;
  return before.map((one) =>
    one === last ? { ...one, ...news, ...(over ? { to: at } : {}) } : one,
  );
}

/** The usual stages. A stage is named by the agent: its words say which one it is. */
export const ROLES = {
  proposal: /propos|idea|brief/i,
  questions: /question|discover|research|clarif/i,
  views: /\bview|design|\bui\b|mockup/i,
  spec: /spec/i,
  plan: /plan/i,
  build: /build|implement|code/i,
  check: /\breview|check|test/i,
  ship: /pull|merge|request|ship|release/i,
} as const;
export type Role = keyof typeof ROLES;
export const roleOf = (stage: string) =>
  (Object.keys(ROLES) as Role[]).find((role) => ROLES[role].test(stage));

/** The files of the feature's folder, each with the stage that writes it. */
export const readFiles = defineRpc({
  name: "flow.files",
  input: z.object({ agentId: z.string() }),
  output: z.array(z.object({ path: z.string(), role: z.string(), changed: z.number() })),
});

/** A picture that a stage made, as a `data:` address. */
export const readPicture = defineRpc({
  name: "flow.picture",
  input: z.object({ agentId: z.string(), path: z.string() }),
  output: z.string().nullable(),
});
