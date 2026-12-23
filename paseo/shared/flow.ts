import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

/** The subagents of a session, recorded by the server while it runs. */
export const SUBAGENTS = "uraeda.subagents";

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
});
export type Subagent = z.output<typeof subagentSchema>;

export const readSubagents = (metadata: Readonly<Record<string, unknown>>): Subagent[] =>
  z.array(subagentSchema).safeParse(metadata[SUBAGENTS]).data ?? [];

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
