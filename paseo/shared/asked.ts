import { draftOf } from "./answers.ts";
import { answerTo, type Comment, keptComments, nameOf } from "./comment.ts";
import {
  type Decision,
  DECISIONS,
  INBOX,
  type Item,
  kept,
  openQuestions,
  type Question,
  READ,
  type Read,
  readDecisions,
  readItems,
  readRead,
  withDraft,
} from "./inbox.ts";
import { type Ask, endOf, partsIn } from "./reply.ts";
import type { Metadata } from "./stored.ts";

/** What a turn ended with: the last thing that the agent said in it. */
export interface End {
  /** What the plugin calls the reply: see `nameOf`. */
  name: string;
  text: string;
  /** When it was said. */
  at: string;
  /** When its turn started. */
  from: string;
  /** It was stopped, so what it was writing is not whole. */
  isCut?: boolean;
}

interface Row {
  item: { type: string; text?: string; messageId?: string };
  timestamp: string;
  turnId?: string | null | undefined;
}

/**
 * How each turn in these rows ended. A message of the user starts the next one, unless it came into
 * a turn that runs: Paseo then gives both the same turn.
 */
export function endsOf(rows: readonly Row[]): End[] {
  const ends: End[] = [];
  let [from, last]: [string, End | null] = [rows[0]?.timestamp ?? "", null];
  const end = () => void (last && ends.push(last));
  for (const [at, { item, timestamp, turnId }] of rows.entries()) {
    const { type, text = "", messageId } = item;
    const isSame = Boolean(turnId) && rows[at - 1]?.turnId === turnId;
    if (type === "user_message" && !isSame) {
      end();
      [from, last] = [timestamp, null];
    } else if (type === "assistant_message")
      last = { name: nameOf(messageId, text), text, at: timestamp, from };
  }
  end();
  return ends;
}

/**
 * The name of a question of a reply, by its place among the questions there. Moyo Code gives it the
 * same: whichever is first stores it, and the other finds it there.
 */
export const askedId = (reply: string, place: number) => `reply:${reply}:${place}`;
/** Whether the reply of the turn that started then asks it. */
export const isAskedSince = ({ id, at }: Item, from: string | undefined) =>
  from !== undefined && id.startsWith("reply:") && Date.parse(at) >= Date.parse(from);

/** “because it is shorter” stands alone as “It is shorter”. */
const sentence = (why: string) => {
  const words = why.replace(/^(?:because|since) (?!of\b)/i, "");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** A question of a reply, as the inbox keeps it. */
export const questionOf = (
  { question, fact, answers, pick, why }: Ask,
  { id, at }: { id: string; at: string },
): Question => ({
  kind: "question",
  id,
  at,
  question,
  why: fact,
  context: "",
  options: answers.map(({ words, then, shown }, place) => ({
    answer: words,
    effect: then,
    pros: [],
    cons: [],
    ...(place === pick ? { recommended: sentence(why) } : {}),
    ...(shown ? { picture: shown.path } : {}),
  })),
});

function questionsOf({ name, text, at, isCut }: End): Question[] {
  const lines = text.split("\n");
  const isWhole = (line: number) => lines[endOf(lines, line)! - 1]?.trim() === ":::";
  return partsIn(text)
    .flatMap(({ part, line }) => (part.is === "ask" ? [{ ask: part.of, line }] : []))
    .map(({ ask, line }, place) => ({
      line,
      item: questionOf(ask, { id: askedId(name, place), at }),
    }))
    .flatMap(({ item, line }) => (isCut && !isWhole(line) ? [] : [item]));
}

const answersOf = ({ options }: Question) => JSON.stringify(options.map(({ answer }) => answer));
const isLike = (one: Question, other: Question) => answersOf(one) === answersOf(other);
/** The reply that asks it, by the name of the question. */
const replyOf = ({ id }: Item) => (id.startsWith("reply:") ? id.slice(0, id.lastIndexOf(":")) : id);

/** What was picked or written for a question goes on in the one that takes its place. */
function movedTo(next: Question, last: Question, read: Read): Read {
  const draft = read.drafts?.[last.id];
  if (!draft) return read;
  const option = isLike(last, next) ? draft.option : null;
  const rest = withDraft(read, last.id, null);
  return option === null && !draft.words ? rest : withDraft(rest, next.id, { ...draft, option });
}

/**
 * An answer that waits goes on with its question, where the answers are the same. “B. Later” would
 * be another one where they are not: the question then waits, with the user's own words in its field.
 */
function answered(
  next: Question,
  last: Question,
  state: { comments: Comment[]; read: Read },
): { comments: Comment[]; read: Read } {
  const one = state.comments.find(({ question, sentAt }) => question === last.id && !sentAt);
  if (!one) return state;
  const { option, words } = draftOf(last.options, one.text);
  if (option === null || isLike(last, next))
    return {
      ...state,
      comments: state.comments.map((it) =>
        it === one ? { ...one, ...answerTo(next, one.text) } : it,
      ),
    };
  return {
    comments: state.comments.filter((it) => it !== one),
    read: words ? withDraft(state.read, next.id, { option: null, words }) : state.read,
  };
}

/** The question that waits in the place of this one, when it was asked again since. */
function nowAsked(items: readonly Item[], id: string): { last: Question; next: Question } | null {
  const last = items.find((item) => item.id === id);
  if (last?.kind !== "question" || !last.again) return null;
  const next = items.findLast(
    (item): item is Question =>
      item.kind === "question" && item.question === last.question && !item.again,
  );
  return next ? { last, next } : null;
}

/** What the user does with an answer. A question that is only seen stays the one that was seen. */
const ANSWERS = new Set(["draft", "answer", "finish", "remove", "send"]);
/**
 * A device can still write to a question that was just asked again: what it says is then said of
 * the one that waits, so no word of the user is lost, and none is there twice.
 */
export function toNow(metadata: Metadata, name: string, args: readonly unknown[]): unknown[] {
  if (!ANSWERS.has(name)) return [...args];
  const items = readItems(metadata);
  const moved = (value: unknown): unknown => {
    if (typeof value === "string") {
      const id = value.replace(/^answer-/, "");
      const now = nowAsked(items, id);
      return now ? value.slice(0, value.length - id.length) + now.next.id : value;
    }
    if (Array.isArray(value)) return value.map(moved);
    if (!value || typeof value !== "object") return value;
    return Object.fromEntries(
      Object.entries(value).map(([key, one]) => [
        key,
        // The words of the user stay as they are, whatever they say.
        key === "text" || key === "words" || key === "passage" ? one : moved(one),
      ]),
    );
  };
  const now = name === "draft" ? nowAsked(items, String(args[0])) : null;
  const out = args.map(moved);
  if (now && out[1] && !isLike(now.last, now.next))
    out[1] = { ...(out[1] as object), option: null };
  return out;
}

/** An answer that was given while the turn ran is one to its reply too, which asks the same again. */
function givenSince(read: Read, items: readonly Item[], next: Question, from: string) {
  const last = items.findLast(
    (item): item is Question =>
      item.kind === "question" && item.question === next.question && isLike(item, next),
  );
  const given = last && read.answers[last.id];
  return given && Date.parse(given.at) >= Date.parse(from) ? given : null;
}

/**
 * What the end of a turn changes on its session: the questions of the reply wait, and the choices
 * that were made in the turn stand under it. Null when that is all there.
 */
export function withEnds(metadata: Metadata, ends: readonly End[]): Metadata | null {
  let items = readItems(metadata);
  let read = readRead(metadata);
  let comments = [...keptComments.read(metadata)];
  const open = new Set(openQuestions(metadata).map(({ id }) => id));
  const asked = ends
    .flatMap((end) => questionsOf(end).map((next) => ({ next, from: end.from })))
    .filter(({ next }) => !items.some((item: Item) => item.id === next.id));
  for (const { next, from } of asked) {
    const given = givenSince(read, items, next, from);
    if (given) {
      read = { ...read, answers: { ...read.answers, [next.id]: given } };
      items = [...items, next];
      continue;
    }
    // Asked again in the same words: it waits once, with what the user picked already.
    for (const last of items) {
      if (last.kind !== "question" || last.question !== next.question || !open.has(last.id))
        continue;
      // Two of one reply are two questions, about what stands over each.
      if (replyOf(last) === replyOf(next)) continue;
      open.delete(last.id);
      ({ comments, read } = answered(next, last, { comments, read: movedTo(next, last, read) }));
      items = items.map((item) =>
        item.id === last.id ? { ...last, closed: true, again: true } : item,
      );
    }
    items = [...items, next];
    open.add(next.id);
  }

  const decisions = readDecisions(metadata);
  const endOf = ({ at, reply }: Decision) =>
    reply ? undefined : ends.findLast(({ from }) => Date.parse(at) >= Date.parse(from));
  const made = decisions.map((one) => {
    const end = endOf(one);
    return end ? { ...one, reply: end.name } : one;
  });
  const isMade = made.some((one, index) => one !== decisions[index]);
  if (!asked.length && !isMade) return null;
  return {
    ...(asked.length
      ? { [INBOX]: kept(items, open), [READ]: read, [keptComments.name]: comments }
      : {}),
    ...(isMade ? { [DECISIONS]: made } : {}),
  };
}
