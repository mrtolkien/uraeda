import { z } from "zod";
import type { Metadata } from "./stored.ts";

/** The Uraeda feature or change a session works on, found by the server from its branch. */
export const FEATURE = "uraeda.feature";
const featureSchema = z.object({ folder: z.string() });

export const readFeature = (metadata: Metadata) =>
  featureSchema.safeParse(metadata[FEATURE]).data ?? null;
