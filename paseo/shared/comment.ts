import { defineAttachmentSource, defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
import { isDecisionReply } from "./inbox.ts";
import { listOf, type Metadata } from "./stored.ts";

const noItems = defineRpc({
  name: "comments.search",
  input: z.object({ query: z.string() }),
  output: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        identifier: z.string(),
        title: z.string(),
        subtitle: z.string().optional(),
        url: z.string().url(),
        text: z.string(),
        resourceType: z.string(),
      }),
    ),
  }),
});

/** A comment is an attachment of the message box, so the normal send takes it along. */
export const comments = defineAttachmentSource({
  id: "comment",
  title: "Comment",
  icon: "MessageSquare",
  pickerTitle: "Comments",
  searchPlaceholder: "Comments are written under a paragraph of a reply",
  search: noItems,
});

export const SENT = "sent-comments";
export const sentSchema = z.object({
  typed: z.string(),
  /** Of a row of the plugin's own: the device that sent them has them on the message already. */
  ids: z.array(z.string()).optional(),
  comments: z.array(z.object({ passage: z.string(), text: z.string() })),
});

/**
 * Paseo keeps the typed words of a message, and forgets what was attached. A row of the plugin's own
 * keeps the comments in the chat, under the message that took them. No comments: the message came
 * back, and the row is empty. A message with no words has no row: see `after`.
 */
export const keepSent = defineRpc({
  name: "comments.sent",
  input: z.object({
    agentId: z.string(),
    id: z.string(),
    ids: z.array(z.string()),
    comments: sentSchema.shape.comments,
  }),
  output: z.object({}),
});

/** Kept on the session: a comment written on the Mac is on the phone, and a restart keeps it. */
const COMMENTS = "uraeda.comments";
const commentSchema = z.object({
  id: z.string(),
  /** The reply and the part of it, so that two replies with one sentence stay apart. */
  reply: z.string(),
  block: z.number(),
  passage: z.string(),
  text: z.string(),
  sentAt: z.string().nullable(),
  /**
   * Only while it is written: the view whose field is open, or nothing once the field is closed.
   * It has no chip, and is not sent.
   */
  open: z.string().optional(),
  /** Of one that is written: the comment that it changes. */
  changes: z.string().optional(),
  /**
   * Of one that left in a message with no words, which Paseo's app leaves out of the chat: the reply
   * that shows it instead, the last one before the message, or nothing until the server finds it.
   */
  after: z.string().optional(),
  /** Of an answer: the question of the inbox that it is for, whose words are the passage. */
  question: z.string().optional(),
});
export type Comment = z.output<typeof commentSchema>;
type List = readonly Comment[];

const stored = listOf(commentSchema);
export const keptComments = {
  name: COMMENTS,
  read: (metadata: Metadata): List => stored.safeParse(metadata[COMMENTS]).data ?? [],
};

/** An answer goes with the next message, as a comment does. A question has one: another replaces it. */
export const answerTo = ({ id, question }: { id: string; question: string }, text: string) => ({
  id: `answer-${id}`,
  reply: id,
  block: 0,
  passage: question,
  text,
  sentAt: null,
  question: id,
});
export const isAnswer = ({ question }: Pick<Comment, "question">) => question !== undefined;

const hashOf = (text: string) => {
  let hash = 0;
  for (let at = 0; at < text.length; at++) hash = (hash * 31 + text.charCodeAt(at)) | 0;
  return hash.toString(36);
};
/** What `after` calls a reply: Paseo's name for it, or one from its words when its agent gives none. */
export const nameOf = (id: string | undefined, text: string) => id || hashOf(text);
/** What a comment calls it: with its words, so that a reply that changed is another one. */
export const versionOf = (id: string, text: string) => hashOf(id + text);

/** One per act of a person: the time tells them apart. */
export const newId = () => `${Date.now()}`;

export const isWritten = ({ open }: Comment) => open !== undefined;
/** Those that leave with the next message. */
export const waiting = (list: List) => list.filter((one) => !one.sentAt && !isWritten(one));

/** Whether the message box has all that waits with its last words, and nothing else: it can be sent. */
export const isInBox = (box: readonly { id: string; text?: string | null }[], list: List) => {
  const own = waiting(list);
  const texts = new Map(box.map(({ id, text }) => [id, text]));
  return texts.size === own.length && own.every((one) => texts.get(one.id) === attached(one));
};

/** What a half-written one changes, as long as it was not sent. */
const changedBy = (list: List, { changes }: Comment) =>
  changes ? waiting(list).find(({ id }) => id === changes) : undefined;

/** The words that are being written about a part: a new comment, or a change of one that waits. */
export const writtenFor = (
  list: List,
  { reply, block }: Pick<Comment, "reply" | "block">,
  changes?: string,
) =>
  list.findLast(
    (one) =>
      isWritten(one) &&
      one.reply === reply &&
      one.block === block &&
      changedBy(list, one)?.id === changes,
  );

/**
 * What is left to say of a comment that has already gone: a device that was away can still write it.
 * The same words are nothing, and others are a comment of their own, which can have gone too.
 */
function afterSent(list: List, written: Comment): Comment | null {
  const changed = list.find(({ id, sentAt }) => id === written.changes && sentAt);
  if (changed?.text === written.text.trim()) return null;
  const sent = list.find(({ id, sentAt }) => id === written.id && sentAt);
  if (!sent) return written;
  return sent.text === written.text.trim()
    ? null
    : afterSent(list, { ...written, id: `${written.id}+` });
}

/** One field is open at a time on a part, in each view: the others keep their words, closed. */
export function withWritten(list: List, field: Comment): List {
  const written = afterSent(list, field);
  if (!written) return without(list, [field.id]);
  const others = list
    .filter(({ id }) => id !== written.id)
    .map((one) =>
      written.open &&
      one.open === written.open &&
      one.reply === written.reply &&
      one.block === written.block
        ? { ...one, open: "" }
        : one,
    );
  return [...others, written];
}

/** What has gone stays: another device can say it a moment too late. */
export const without = (list: List, ids: readonly string[]): List =>
  list.filter(({ id, sentAt }) => sentAt || !ids.includes(id));

/** The words are final: they are a comment that waits, or the new words of the one they change. */
export function withFinal(list: List, last: Comment): List {
  const field = afterSent(list, last);
  if (!field) return without(list, [last.id]);
  const { open: _, changes: __, ...written } = field;
  const rest = without(list, [written.id]);
  const old = changedBy(list, field);
  // Another answer to the same question keeps its place among those that wait.
  if (written.text && waiting(list).some(({ id }) => id === written.id))
    return list.map((one) => (one.id === written.id ? written : one));
  if (!old) return written.text ? [...rest, written] : rest;
  if (!written.text) return without(rest, [old.id]);
  return rest.map((one) => (one.id === old.id ? { ...one, text: written.text } : one));
}

/** They left with a message, alone when nothing was typed, or came back with one that failed. */
export const withSent = (
  list: List,
  ids: readonly string[],
  sentAt: string | null,
  alone = false,
): List =>
  list.map((one) => {
    if (!ids.includes(one.id)) return one;
    const { after, ...rest } = one;
    return { ...rest, sentAt, ...(sentAt && alone ? { after: after ?? "" } : {}) };
  });

/** The reply that shows those that left alone is found. */
export const withPlaced = (list: List, reply: string): List =>
  list.map((one) => (one.after === "" ? { ...one, after: reply } : one));

/**
 * Taken out of the message box: the words come back when the part is commented again. Those of an
 * answer are still at its question.
 */
export const withCrossed = (list: List, ids: readonly string[]): List =>
  list.flatMap((one) =>
    !ids.includes(one.id) || one.sentAt ? [one] : isAnswer(one) ? [] : [{ ...one, open: "" }],
  );

/** The user's words, or the agent's, can hold a closing tag of ours: a backslash keeps them apart. */
const guarded = (text: string) => text.replace(/<(\\*\/(?:quote|comment)>)/g, "<\\$1");
const unguarded = (text: string) => text.replace(/<\\(\\*\/(?:quote|comment)>)/g, "<$1");

type Said = Pick<Comment, "passage" | "text" | "question">;

/** What was said, and what about: the tags leave a model no doubt on which words are whose. */
const tagged = ({ passage, text }: Said) =>
  `<comment>\n<quote>\n${guarded(passage)}\n</quote>\n${guarded(text)}\n</comment>`;

/** What the agent reads of a comment that the message box takes along. */
export const attached = (comment: Said & Partial<Pick<Comment, "reply">>) => {
  const said = isAnswer(comment)
    ? "answers your question"
    : isDecisionReply(comment.reply ?? "")
      ? "comments on a choice that you made for them"
      : "comments on a part of your reply";
  return `The user ${said}, which is in the quote:\n\n${tagged(comment)}`;
};

/** Whether messages that wait in Paseo's queue have all of these comments. */
export function isQueued(items: readonly unknown[], list: readonly Comment[]): boolean {
  const all = JSON.stringify(items);
  return (
    list.length > 0 && list.every((one) => all.includes(JSON.stringify(attached(one)).slice(1, -1)))
  );
}

const TAGGED = /<comment>\n<quote>\n([\s\S]*?)\n<\/quote>\n([\s\S]*?)\n<\/comment>/g;

/**
 * Answers were once messages of their own, with their tags in the text: such a message is still drawn
 * as what it says. Null for any other text.
 */
export function readMessage(text: string): z.output<typeof sentSchema> | null {
  const found = [...text.matchAll(TAGGED)];
  if (!found.length) return null;
  return {
    typed: text.slice(0, found[0]?.index).trim(),
    comments: found.map(([, passage = "", words = ""]) => ({
      passage: unguarded(passage),
      text: unguarded(words),
    })),
  };
}
