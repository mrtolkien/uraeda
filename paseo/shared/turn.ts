import { z } from "zod";
import { fenceAfter, partsIn } from "./reply.ts";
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
  /**
   * Paseo's name of the last real answer, which an unread chat opens at. While a turn runs, it is
   * that of the turns before.
   */
  reply: z.string().optional(),
  /** How many characters the answer has. */
  length: z.number().optional(),
  /** The small replies after the answer: see `isSmall`. */
  since: z
    .object({
      count: z.number(),
      /** Paseo's names of the first and the last one. */
      first: z.string(),
      last: z.string(),
      /** The words of the last one. */
      text: z.string(),
    })
    .optional(),
});
export type Turn = z.output<typeof turnSchema>;

export const readTurn = (metadata: Metadata): Turn | null =>
  turnSchema.safeParse(metadata[TURN]).data ?? null;

/** An end with no start is a turn that failed to start: it is a turn too. */
export function withEnd(
  last: Turn | null,
  at: string,
  work: Work = { running: 0 },
  said?: Said | null,
): Turn {
  const from = startOf(last, at);
  return { from, to: at, ...waitOf(work, from, last?.left ?? 0), ...answerOf(last, said) };
}

/** The reply that a chat ends with. */
export interface Said {
  id: string;
  text: string;
  /** The human wrote since the last answer, so this one is for them. */
  asked: boolean;
  /** It leaves the human a question, in its words or beside them. */
  asks: boolean;
}

type Row = { item: { type: string; text?: string; messageId?: string } };

/**
 * The reply that these rows end with. Null when nothing was said since the last message to the
 * session, and undefined when they tell neither: Paseo itself writes why a turn failed, with no name.
 */
export function lastSaid(
  rows: readonly Row[],
  last: Turn | null,
  asksBeside = false,
): Said | null | undefined {
  const said = rows.findLast(
    ({ item }) =>
      item.type === "user_message" ||
      (item.type === "assistant_message" && item.messageId && item.text?.trim()),
  )?.item;
  if (!said) return undefined;
  if (said.type === "user_message" || !said.messageId) return null;
  const text = said.text ?? "";
  // An answer that is no longer among the rows came before all of them.
  const isAnswer = ({ item }: Row) =>
    item.messageId !== undefined && item.messageId === last?.reply;
  const answer = rows.findLastIndex(isAnswer);
  const asked = rows.slice(answer + 1).some(({ item }) => item.type === "user_message");
  return { id: said.messageId, text, asked, asks: asksBeside || asksIn(text) };
}

/** A question outside of code and of quotes, or a block that asks one. */
const QUESTION = /？(?![」』”"])|\?(?:[)*_\s]|$)/;
function asksIn(text: string): boolean {
  if (partsIn(text).some(({ part }) => part.is === "ask")) return true;
  let open = "";
  return text.split("\n").some((line) => {
    const inCode = open !== "";
    open = fenceAfter(line, open);
    return !inCode && !open && QUESTION.test(line.replace(/`[^`]*`/g, ""));
  });
}

/** As short as “All good”, also beside an answer that is not long itself. */
const SMALL = 500;
const PART = 1 / 2;
const lengthOf = (text: string) => text.trim().length;

/**
 * A job, a subagent, or another session woke this one, and it had little to say. Such a reply never
 * takes the place of the answer that the human came for.
 */
const isSmall = ({ text, asked, asks }: Said, answer: number) =>
  !asked && !asks && lengthOf(text) < Math.min(SMALL, answer * PART);

type Answer = Pick<Turn, "reply" | "length" | "since">;
const answerIn = (last: Turn | null): Answer => ({
  ...(last?.reply ? { reply: last.reply } : {}),
  ...(last?.length ? { length: last.length } : {}),
  ...(last?.since ? { since: last.since } : {}),
});

/** What the human finds as the answer after a turn, and what was said after it. */
function answerOf(last: Turn | null, said: Said | null | undefined): Answer {
  if (said === null) return {};
  if (!said) return answerIn(last);
  const { reply, length = 0, since } = last ?? {};
  // The turn ended without a word.
  if (said.id === reply || said.id === since?.last) return answerIn(last);
  if (!reply || !isSmall(said, length)) return { reply: said.id, length: lengthOf(said.text) };
  const { count, first } = since ?? { count: 0, first: said.id };
  const text = said.text.trim();
  return { reply, length, since: { count: count + 1, first, last: said.id, text } };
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

/** A new turn. It keeps the answer, and what the last one left, which its own end compares with. */
export const withStart = (last: Turn | null, from: string): Turn => ({
  from,
  ...(last?.waits ? { waits: true } : {}),
  ...(last?.left ? { left: last.left } : {}),
  ...answerIn(last),
});

/** The turn waits for a permission, or no longer does. */
export function withAsk(last: Turn | null, request: string, waits: boolean, at: string): Turn {
  const { asks = [], ...turn } = last ?? { from: at };
  const others = asks.filter((id) => id !== request);
  const next = waits ? [...others, request] : others;
  return { ...turn, ...(next.length ? { asks: next } : {}) };
}
