import { z } from "zod";

/** What an agent says of its session, kept on the agent, so every device reads the same. */
export const PROGRESS = "uraeda.progress";
export const TOOL = "set_title_and_progress";

export const progressInput = z.object({
  title: z
    .string()
    .optional()
    .describe("What the session is for: starts with a verb, about 40 characters, no path"),
  now: z.string().optional().describe("What you do now, or what is ready, about 40 characters"),
  stages: z
    .array(z.string())
    .optional()
    .describe("The stages from start to end, a word or two each. Only when they change"),
  stage: z.string().optional().describe("The stage you are in, as it is written in stages"),
  tasks: z
    .array(z.string())
    .optional()
    .describe("The titles of the tasks of this stage, in order. Only when they change"),
  done: z.number().int().optional().describe("How many of the tasks are finished"),
});

const progressSchema = progressInput.extend({
  /** When each stage started, written by the plugin. */
  since: z.record(z.string(), z.string()).optional(),
});
export type Progress = z.output<typeof progressSchema>;

export function readProgress(metadata: Readonly<Record<string, unknown>>): Progress {
  return progressSchema.safeParse(metadata[PROGRESS]).data ?? {};
}
