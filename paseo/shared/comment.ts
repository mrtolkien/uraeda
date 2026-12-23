import { defineAttachmentSource, defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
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
  comments: z.array(z.object({ passage: z.string(), text: z.string() })),
});

/**
 * Paseo keeps the typed words of a message, and forgets what was attached. A row of the plugin's own
 * keeps the comments in the chat, under the message that took them. No comments: the message came
 * back, and the row is empty.
 */
export const keepSent = defineRpc({
  name: "comments.sent",
  input: z.object({ agentId: z.string(), id: z.string(), comments: sentSchema.shape.comments }),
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
});
export type Comment = z.output<typeof commentSchema>;
type List = readonly Comment[];

const stored = listOf(commentSchema);
export const keptComments = {
  name: COMMENTS,
  read: (metadata: Metadata): List => stored.safeParse(metadata[COMMENTS]).data ?? [],
};

/** One per act of a person: the time tells them apart. */
export const newId = () => `${Date.now()}`;

export const isWritten = ({ open }: Comment) => open !== undefined;
/** Those that leave with the next message. */
export const waiting = (list: List) => list.filter((one) => !one.sentAt && !isWritten(one));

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
 * The same words are nothing, and others are a comment of their own.
 */
function afterSent(list: List, written: Comment): Comment | null {
  const sent = list.find(({ id, sentAt }) => id === written.id && sentAt);
  if (!sent) return written;
  return sent.text === written.text.trim() ? null : { ...written, id: `${written.id}+` };
}

/** One field is open at a time on a part, in each view: the others keep their words, closed. */
export function withWritten(list: List, field: Comment): List {
  const written = afterSent(list, field);
  if (!written) return list;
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

export const without = (list: List, ids: readonly string[]): List =>
  list.filter(({ id }) => !ids.includes(id));

/** The words are final: they are a comment that waits, or the new words of the one they change. */
export function withFinal(list: List, last: Comment): List {
  const field = afterSent(list, last);
  if (!field) return list;
  const { open: _, changes: __, ...written } = field;
  const rest = without(list, [written.id]);
  const old = changedBy(list, field);
  if (!old) return written.text ? [...rest, written] : rest;
  if (!written.text) return without(rest, [old.id]);
  return rest.map((one) => (one.id === old.id ? { ...one, text: written.text } : one));
}

/** They left with a message, or came back with one that failed. */
export const withSent = (list: List, ids: readonly string[], sentAt: string | null): List =>
  list.map((one) => (ids.includes(one.id) ? { ...one, sentAt } : one));

/** Taken out of the message box: the words come back when the part is commented again. */
export const withCrossed = (list: List, ids: readonly string[]): List =>
  list.map((one) => (ids.includes(one.id) ? { ...one, open: "" } : one));

const quote = (passage: string) =>
  passage
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");

/** What the agent reads of a comment that the message box takes along. */
export const attached = ({ passage, text }: Pick<Comment, "passage" | "text">) =>
  `The user comments on this part of your reply:\n\n${quote(passage)}\n\n${text}`;

const HEAD = /^## Comment \d+$/m;

/** The human's own words can hold a line that looks like a head: a backslash keeps them apart. */
const guarded = (text: string) => text.replace(/^(\\*)(## Comment \d+)$/gm, "\\$1$2");
const unguarded = (text: string) => text.replace(/^\\(\\*## Comment \d+)$/gm, "$1");

/** One message: what was typed, then each passage as a quote with its comment. */
export function messageOf(
  typed: string,
  list: readonly Pick<Comment, "passage" | "text">[],
): string {
  const parts = list.map(
    (comment, index) =>
      `## Comment ${index + 1}\n\n${quote(comment.passage)}\n\n${guarded(comment.text)}`,
  );
  return [guarded(typed.trim()), ...parts].filter(Boolean).join("\n\n");
}

/** The reverse of `messageOf`, to draw a sent message; null for any other text. */
export function readMessage(text: string): z.output<typeof sentSchema> | null {
  if (!HEAD.test(text)) return null;
  const [typed = "", ...parts] = text.split(/^## Comment \d+$/m);
  return {
    typed: unguarded(typed.trim()),
    comments: parts.map((part) => {
      const lines = part.trim().split("\n");
      const end = lines.findIndex((line) => !line.startsWith(">"));
      return {
        passage: lines
          .slice(0, end)
          .map((line) => line.replace(/^> ?/, ""))
          .join("\n"),
        text: unguarded(lines.slice(end).join("\n").trim()),
      };
    }),
  };
}
