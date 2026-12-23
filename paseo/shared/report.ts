import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

/** What started a fix or a feedback: a report's folder, or the user's own message and pictures. */
export const readReport = defineRpc({
  name: "report.read",
  input: z.object({ agentId: z.string() }),
  output: z
    .object({
      words: z.string(),
      facts: z.array(z.object({ name: z.string(), value: z.string() })),
      /** The names to ask `readReportFile` for. */
      pictures: z.array(z.string()),
      videos: z.array(z.string()),
      /** The last seconds before it was sent, oldest first. */
      minute: z.array(z.object({ before: z.number(), what: z.string(), more: z.string() })),
    })
    .nullable(),
});
export type Report = NonNullable<z.output<(typeof readReport)["output"]>>;

/** A picture or a video of it, as a `data:` address. */
export const readReportFile = defineRpc({
  name: "report.file",
  input: z.object({ agentId: z.string(), name: z.string() }),
  output: z.string().nullable(),
});
