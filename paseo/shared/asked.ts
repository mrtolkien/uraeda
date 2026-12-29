import { answerTo, keptComments, nameOf } from "./comment.ts";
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
import { type Ask, partsIn } from "./reply.ts";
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
}

interface Row {
  item: { type: string; text?: string; messageId?: string };
  timestamp: string;
}

/**
 * How each turn in these rows ended. A message of the user starts the next one: it can have waited,
 * and then its turn runs before the end of the last one is noted.
 */
export function endsOf(rows: readonly Row[]): End[] {
  const ends: End[] = [];
  let [from, last]: [string, End | null] = [rows[0]?.timestamp ?? "", null];
  const end = () => void (last && ends.push(last));
  for (const { item, timestamp } of rows) {
    const { type, text = "", messageId } = item;
    if (type === "user_message") {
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

const questionsOf = ({ name, text, at }: End): Question[] =>
  partsIn(text)
    .flatMap(({ part }) => (part.is === "ask" ? [part.of] : []))
    .map((ask, place) => questionOf(ask, { id: askedId(name, place), at }));

const answersOf = ({ options }: Question) => JSON.stringify(options.map(({ answer }) => answer));

/** What was picked or written for a question goes on in the one that takes its place. */
function movedTo(next: Question, last: Question, read: Read): Read {
  const draft = read.drafts?.[last.id];
  if (!draft) return read;
  const isSame = answersOf(last) === answersOf(next);
  const option = isSame ? draft.option : null;
  const rest = withDraft(read, last.id, null);
  return option === null && !draft.words ? rest : withDraft(rest, next.id, { ...draft, option });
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
    .flatMap(questionsOf)
    .filter(({ id }) => !items.some((item: Item) => item.id === id));
  for (const next of asked) {
    // Asked again in the same words: it waits once, with what the user picked already.
    for (const last of items) {
      if (last.kind !== "question" || last.question !== next.question || !open.has(last.id))
        continue;
      open.delete(last.id);
      read = movedTo(next, last, read);
      comments = comments.map((one) =>
        one.question === last.id && !one.sentAt ? { ...one, ...answerTo(next, one.text) } : one,
      );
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
