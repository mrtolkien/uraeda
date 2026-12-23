import { z } from "zod";
import type { Metadata } from "./stored.ts";

/**
 * The last turn of a session. Paseo's own time of the last activity also moves when the plugin
 * writes on the session, so it cannot say when something last happened.
 */
export const TURN = "uraeda.turn";
const turnSchema = z.object({
  from: z.string(),
  /** None while it runs. */
  to: z.string().optional(),
});
export type Turn = z.output<typeof turnSchema>;

export const readTurn = (metadata: Metadata): Turn | null =>
  turnSchema.safeParse(metadata[TURN]).data ?? null;

/** An end with no start is a turn that failed to start: it is a turn too. */
export const withEnd = (last: Turn | null, at: string): Turn =>
  last && !last.to ? { ...last, to: at } : { from: at, to: at };
