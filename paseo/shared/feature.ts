import { z } from "zod";

/** The Uraeda feature or change a session works on, found by the server from its branch. */
export const FEATURE = "uraeda.feature";
const featureSchema = z.object({ folder: z.string() });

export const readFeature = (metadata: Readonly<Record<string, unknown>>) =>
  featureSchema.safeParse(metadata[FEATURE]).data ?? null;
