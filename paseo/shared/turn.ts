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
  /** It ended only to wait for a job of its own. */
  waits: z.boolean().optional(),
  /** How many commands it had left running for the human, such as a preview: none of them is the job. */
  left: z.number().optional(),
  /** Paseo's name of the reply that it ended with, which an unread chat opens at. */
  reply: z.string().optional(),
});
export type Turn = z.output<typeof turnSchema>;

export const readTurn = (metadata: Metadata): Turn | null =>
  turnSchema.safeParse(metadata[TURN]).data ?? null;

/** An end with no start is a turn that failed to start: it is a turn too. */
export function withEnd(
  last: Turn | null,
  at: string,
  work: Work = { running: 0 },
  reply: string | null = null,
): Turn {
  const from = startOf(last, at);
  return { from, to: at, ...waitOf(work, from, last?.left ?? 0), ...(reply ? { reply } : {}) };
}

/** The name of the reply that a chat ends with. None when nothing was said since the last message to it. */
export function lastReply(
  entries: readonly { item: { type: string; messageId?: string } }[],
): string | null {
  const last = entries.findLast(
    ({ item }) => item.type === "assistant_message" || item.type === "user_message",
  );
  return last?.item.type === "assistant_message" ? (last.item.messageId ?? null) : null;
}

const startOf = (last: Turn | null, at: string) => (last && !last.to ? last.from : at);

/** What goes on after a turn. */
export interface Work {
  /** Paseo gives the number of the commands alone. */
  running: number;
  /** When the session last said that it waits for a job, unless it said something else since. */
  said?: string;
  /** The human wrote in the turn, so it ends with their answer. */
  asked?: boolean;
}

export const saidIn = (from: string, said: string | undefined) =>
  said !== undefined && Date.parse(said) >= Date.parse(from);

/** A job that ends wakes the session, which often goes back to its wait without a word. */
function waitOf({ running, said, asked }: Work, from: string, left: number) {
  const now = saidIn(from, said);
  if (!now && (!said || asked)) return running ? { left: running } : {};
  // It waits for a command, so with none but those it had left, one of them is the job.
  const others = now && running <= left ? 0 : left;
  return { waits: true, ...(others ? { left: others } : {}) };
}

/** A new turn. It keeps what the last one left, which its own end compares with. */
export const withStart = (last: Turn | null, from: string): Turn => ({
  from,
  ...(last?.waits ? { waits: true } : {}),
  ...(last?.left ? { left: last.left } : {}),
});

/** The turn waits for a permission, or no longer does. */
export function withAsk(last: Turn | null, request: string, waits: boolean, at: string): Turn {
  const { asks = [], ...turn } = last ?? { from: at };
  const others = asks.filter((id) => id !== request);
  const next = waits ? [...others, request] : others;
  return { ...turn, ...(next.length ? { asks: next } : {}) };
}
