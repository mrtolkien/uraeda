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
  /** The permissions that it waits for, by their requests. */
  asks: z.array(z.string()).optional(),
});
export type Turn = z.output<typeof turnSchema>;

export const readTurn = (metadata: Metadata): Turn | null =>
  turnSchema.safeParse(metadata[TURN]).data ?? null;

/** An end with no start is a turn that failed to start: it is a turn too. */
export const withEnd = (last: Turn | null, at: string): Turn => ({
  from: last && !last.to ? last.from : at,
  to: at,
});

/** The turn waits for a permission, or no longer does. */
export function withAsk(last: Turn | null, request: string, waits: boolean, at: string): Turn {
  const { asks = [], ...turn } = last ?? { from: at };
  const others = asks.filter((id) => id !== request);
  const next = waits ? [...others, request] : others;
  return { ...turn, ...(next.length ? { asks: next } : {}) };
}
