import { z } from "zod";
import type { Question } from "./inbox.ts";
import { listOf, type Metadata } from "./stored.ts";

export const FINAL_TOOL = "final_reply";
/** The last replies that the agent gave with the tool. Only the server side writes them. */
export const REPLIES = "uraeda.replies";

const optionSchema = z.object({
  answer: z.string().min(1).max(60).describe("The answer itself, in one to five words"),
  effect: z
    .string()
    .min(1)
    .max(240)
    .describe("What then happens to the user, in one sentence with real names and values"),
  recommended: z
    .string()
    .max(160)
    .optional()
    .describe("On the one answer you would pick, which goes first: why, in under fifteen words"),
});

const askedSchema = z.object({
  question: z
    .string()
    .min(1)
    .max(200)
    .describe("One question, short, clear with nothing else read"),
  why: z
    .string()
    .max(400)
    .optional()
    .describe(
      "The one fact that it takes to decide, when the question and the answers do not say it",
    ),
  holds: z
    .string()
    .max(60)
    .optional()
    .describe("How far the answer reaches: “For this feature only”, “For every project”"),
  options: z.array(optionSchema).min(2).max(4),
});

const pictureSchema = z.object({
  path: z.string().max(2000).describe("Its path, in the project or whole"),
  title: z.string().max(60).optional().describe("Two to four words: “Before”, “On a phone”"),
});

const measureSchema = z.object({
  name: z.string().min(1).max(80),
  before: z.number().min(0),
  after: z.number().min(0),
  unit: z.string().max(20).optional().describe("ms, MB, lines"),
});

const changeSchema = z.object({
  where: z.string().min(1).max(200).describe("The file or the rule"),
  before: z.string().max(4000).describe("The words as they were. Empty for a new text"),
  after: z.string().max(4000).describe("The words as they are now. Empty for a text that is gone"),
});

export const finalInput = z.object({
  headline: z
    .string()
    .min(1)
    .max(120)
    .describe("Where it stands now, as one sentence. Your turn then ends with these same words"),
  lead: z
    .string()
    .max(300)
    .optional()
    .describe("What they do with it now: what to open, or what goes on by itself. One sentence"),
  questions: z
    .array(askedSchema)
    .max(6)
    .optional()
    .describe("Decisions that only the user can take. Not one that you asked already"),
  pictures: z
    .array(pictureSchema)
    .max(24)
    .optional()
    .describe("What it looks like now. Two of them stand side by side, such as before and after"),
  measures: z
    .array(measureSchema)
    .max(8)
    .optional()
    .describe("Numbers that you measured before and after, drawn as bars"),
  result: z
    .string()
    .max(12_000)
    .optional()
    .describe(
      "What they could not have predicted, in Markdown: what came out, what surprised you, what they will meet. A comparison is a table",
    ),
  changes: z
    .array(changeSchema)
    .max(8)
    .optional()
    .describe("Texts whose exact words matter to them, such as a rule: drawn as a diff"),
  missing: z
    .array(z.string().min(1).max(400))
    .max(8)
    .optional()
    .describe("What is not there, not tested, or could go wrong, one fact each"),
});
export type Final = z.output<typeof finalInput>;

const { questions: _, ...shown } = finalInput.shape;
const replies = listOf(
  z.object({
    id: z.string(),
    at: z.string(),
    /** When its turn started. */
    from: z.string().optional(),
    /** When its turn ended: none while it runs. */
    to: z.string().optional(),
    /** The turn did not end with its headline, so its last words do not become it. */
    loose: z.boolean().optional(),
    /** Of a loose one: the reply of the chat that it stands under. None when nothing was said. */
    after: z.string().optional(),
    ...shown,
  }),
);
export type FinalReply = z.output<typeof replies>[number];

export const readReplies = (metadata: Metadata): FinalReply[] =>
  replies.safeParse(metadata[REPLIES]).data ?? [];

/** Every device reads them all at each change of one: the chat keeps the older ones, folded. */
const KEPT = 12;

/** A second one in the same turn takes the place of the first. */
export const withReply = (
  list: readonly FinalReply[],
  reply: FinalReply,
  from: string | undefined,
): FinalReply[] => [...list.filter(({ at }) => !isIn(from, at)), reply].slice(-KEPT);

/** Whether it was given in the turn that started then. */
export const isIn = (from: string | undefined, at: string) =>
  from !== undefined && Date.parse(at) >= Date.parse(from);

const bare = (text: string) =>
  text
    .replace(/[*_`#>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!…]+$/, "")
    .toLowerCase();

/**
 * What a reply of the chat says after the headline, or null when it is not that reply. A reply that
 * is still written starts to be it with its first words.
 */
export function afterHeadline(headline: string, text: string, whole = true): string | null {
  const [first = "", ...rest] = text.trim().split(/\n\s*\n/);
  const [wanted, said] = [bare(headline), bare(first)];
  if (!said) return null;
  if (said === wanted) return rest.join("\n\n").trim();
  return !whole && !rest.length && wanted.startsWith(said) ? "" : null;
}

/** What two clocks can be apart, and what is stored a moment after it happened. */
const SLACK = 5000;

/** Whether something of the chat came in the turn of a reply. */
export const isDuring = ({ from, at, to }: FinalReply, time: number) =>
  time >= Date.parse(from ?? at) - SLACK && (!to || time <= Date.parse(to) + SLACK);

/**
 * The reply that a text of the chat ends its turn with. The same words in another turn are not it,
 * and one that is still written can only be that of the turn that runs.
 */
export function finalOf(
  list: readonly FinalReply[],
  text: string,
  { at, whole = true }: { at: number; whole?: boolean },
): { final: FinalReply; rest: string } | null {
  const final = list.findLast(
    (one) =>
      !one.loose &&
      isDuring(one, at) &&
      at >= Date.parse(one.at) - SLACK &&
      afterHeadline(one.headline, text, whole || Boolean(one.to)) !== null,
  );
  return final ? { final, rest: afterHeadline(final.headline, text, whole) ?? "" } : null;
}

/** A turn that is over: when it was, and what it said last. */
export interface Ended {
  from: string | undefined;
  to: string;
  /** The last reply of the chat in it, by its name and its words. None when nothing was said. */
  last: Said | null;
  /** That of the turn before, when the end of that one was not noted. Missing when nobody knows. */
  before?: Said | null;
}
export interface Said {
  name: string;
  text: string;
}

/** Whether a turn before this one ended without a note of it: a message that waited started this one. */
export const isOvertaken = (list: readonly FinalReply[], from: string | undefined) =>
  from !== undefined && list.some(({ at, to }) => !to && !isIn(from, at));

const endedWith = (one: FinalReply, to: string, last: Said | null | undefined): FinalReply =>
  last === undefined || (last && afterHeadline(one.headline, last.text) !== null)
    ? { ...one, to }
    : { ...one, to, loose: true, ...(last ? { after: last.name } : {}) };

/** Says of the reply of a turn that ended where the chat shows it. */
export const withEnded = (
  list: readonly FinalReply[],
  { from, to, last, before }: Ended,
): readonly FinalReply[] =>
  list.some((one) => !one.to)
    ? list.map((one) => {
        if (one.to) return one;
        return isIn(from, one.at) ? endedWith(one, to, last) : endedWith(one, from ?? to, before);
      })
    : list;

/**
 * What the row of the call shows. Its reply is drawn at the last words of its turn, or at the end of
 * the chat, so the row is empty, but for one that is no longer kept, and one that no words show.
 */
export function rowShows(
  list: readonly FinalReply[],
  headline: string,
  at: number,
  /** When the last turn started. */
  from: string | undefined,
): boolean {
  const kept = list.find((one) => isDuring(one, at));
  if (!kept) return true;
  // Another one of its turn took its place.
  if (kept.headline !== headline) return false;
  return Boolean(kept.loose && !kept.after && !isIn(from, kept.at));
}

/** The questions of a reply that takes the place of another: one that is asked again keeps its answer. */
export function askedAgain(asked: readonly Question[], before: readonly Question[]): Question[] {
  const said = ({ question, options }: Question) =>
    JSON.stringify([question, options.map(({ answer }) => answer)]);
  return asked.map((one) => {
    const same = before.find((other) => said(other) === said(one));
    return same ? { ...one, id: same.id } : one;
  });
}

/** Its questions, as the inbox keeps them: they can be answered there too. */
export const questionsOf = (
  { questions = [] }: Final,
  { id, at }: { id: string; at: string },
): Question[] =>
  questions.map(({ question, why = "", holds, options }, index) => ({
    kind: "question",
    id: `${id}-${index}`,
    at,
    question,
    why,
    context: "",
    ...(holds ? { holds } : {}),
    reply: id,
    options: options.map((option) => ({ ...option, pros: [], cons: [] })),
  }));

/** One bar of a measure, as a part of the longer one. */
export const barsOf = ({ before, after }: { before: number; after: number }) => {
  const most = Math.max(before, after) || 1;
  return { before: before / most, after: after / most };
};

type Piece = { text: string; kind: "same" | "gone" | "new" };
const WORDS = /\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu;
/** Two texts of more words than this are shown one after the other: comparing them takes too long. */
const LONGEST = 900;

/** The words of a text that changed: what is gone, what is new, and what stayed around them. */
export function wordsChanged(before: string, after: string): Piece[] {
  const [a, b] = [before.match(WORDS) ?? [], after.match(WORDS) ?? []];
  const both = joined([
    { text: before, kind: "gone" },
    { text: after, kind: "new" },
  ]);
  if (!a.length || !b.length || a.length > LONGEST || b.length > LONGEST) return both;
  const long = a.map(() => new Uint16Array(b.length + 1));
  long.push(new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      long[i]![j] =
        a[i] === b[j] ? long[i + 1]![j + 1]! + 1 : Math.max(long[i + 1]![j]!, long[i]![j + 1]!);
  const pieces: Piece[] = [];
  let [i, j] = [0, 0];
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      pieces.push({ text: a[i++]!, kind: "same" });
      j++;
    } else if (j >= b.length || (i < a.length && long[i + 1]![j]! >= long[i]![j + 1]!))
      pieces.push({ text: a[i++]!, kind: "gone" });
    else pieces.push({ text: b[j++]!, kind: "new" });
  }
  const runs = joined(pieces);
  // Only spaces changed, which no word shows: both texts are.
  return before === after || runs.some(({ kind }) => kind !== "same") ? runs : both;
}

/** The space that two texts start with. */
function sharedSpace(one: string, other: string): string {
  let at = 0;
  while (at < one.length && one[at] === other[at] && /\s/.test(one[at]!)) at++;
  return one.slice(0, at);
}
const turned = (text: string) => [...text].reverse().join("");

/** A space that stayed between two changed words belongs to both, so that a phrase reads whole. */
function joined(pieces: readonly Piece[]): Piece[] {
  const runs: Piece[] = [];
  let [gone, fresh] = ["", ""];
  const flush = () => {
    // The space around a changed phrase is not a part of what changed, as far as both have it.
    const before = sharedSpace(gone || fresh, fresh || gone);
    if (before) runs.push({ text: before, kind: "same" });
    gone = gone.slice(before.length);
    fresh = fresh.slice(before.length);
    const after = turned(sharedSpace(turned(gone || fresh), turned(fresh || gone)));
    const [was, is] = [gone, fresh].map((text) => text.slice(0, text.length - after.length));
    if (was?.trim()) runs.push({ text: was, kind: "gone" });
    if (is) runs.push({ text: is, kind: is.trim() ? "new" : "same" });
    if (after) runs.push({ text: after, kind: "same" });
    [gone, fresh] = ["", ""];
  };
  pieces.forEach(({ text, kind }, index) => {
    const next = pieces[index + 1];
    if (kind === "gone") gone += text;
    else if (kind === "new") fresh += text;
    else if ((gone || fresh) && /^\s+$/.test(text) && next && next.kind !== "same") {
      gone += text;
      fresh += text;
    } else {
      flush();
      const last = runs.at(-1);
      if (last?.kind === "same") last.text += text;
      else runs.push({ text, kind });
    }
  });
  flush();
  return runs.filter(({ text }) => text);
}
