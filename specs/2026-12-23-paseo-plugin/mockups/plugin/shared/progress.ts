import { z } from "zod";

/** What an agent says of its session, kept on the agent, so every device reads the same. */
export const PROGRESS = "uraeda.progress";
export const TOOL = "set_title_and_progress";

export const askSchema = z.object({
  question: z.string().describe("The question, in one sentence the user can answer alone"),
  found: z.string().optional().describe("What you found that makes it a question"),
  guessed: z.string().optional().describe("What you would assume without an answer"),
  tried: z.string().optional().describe("What you tried before asking"),
  options: z
    .array(z.object({ label: z.string(), effect: z.string(), recommended: z.boolean().optional() }))
    .max(4)
    .optional(),
});

export const progressSchema = z.object({
  title: z
    .string()
    .optional()
    .describe("What the session is for: starts with a verb, about 40 characters, no path"),
  now: z.string().optional().describe("What you do now, or what is ready, about 40 characters"),
  done: z.number().int().optional().describe("Tasks finished, when there is a list of tasks"),
  total: z.number().int().optional().describe("Tasks in the list"),
  ask: askSchema.nullish().describe("A question only the user can answer; null once they answered"),
});

export type Progress = z.output<typeof progressSchema>;
export type Ask = z.output<typeof askSchema>;

export function readProgress(metadata: Readonly<Record<string, unknown>>): Progress {
  const read = progressSchema.safeParse(metadata[PROGRESS]);
  return read.success ? read.data : {};
}
