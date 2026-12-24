import { z } from "zod";
import type { Metadata } from "./stored.ts";

/** The Uraeda feature or change a session works on, found by the server from its branch. */
export const FEATURE = "uraeda.feature";
const featureSchema = z.object({
  folder: z.string(),
  /** From the session's folder to the root of the repository, when it is not that root. */
  up: z.string().optional(),
});
export type Feature = z.output<typeof featureSchema>;

export const readFeature = (metadata: Metadata) =>
  featureSchema.safeParse(metadata[FEATURE]).data ?? null;
