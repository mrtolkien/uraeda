import { useAgent, usePaseo } from "@getpaseo/plugin/client";
import { createContext, useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { z } from "zod";
import type { sentSchema } from "../shared/comment.ts";

/** Kept on the agent: a comment written on the Mac is on the phone, and a restart keeps it. */
const KEY = "uraeda.comments";
const commentSchema = z.object({
  id: z.string(),
  /** The reply and the part of it, so that two replies with one sentence stay apart. */
  reply: z.string(),
  block: z.number(),
  passage: z.string(),
  text: z.string(),
  sentAt: z.string().nullable(),
});
export type Comment = z.output<typeof commentSchema>;
const listSchema = z.array(commentSchema);
const NONE: readonly Comment[] = [];

/** What was just written, shown until the host says the same. */
const written = new Map<string, readonly Comment[]>();
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());
const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function useComments(agentId: string) {
  const paseo = usePaseo();
  const stored = useAgent(agentId, (agent) => agent.metadata[KEY]);
  const kept = useMemo(() => listSchema.safeParse(stored).data ?? NONE, [stored]);
  const fresh = useSyncExternalStore(listen, () => written.get(agentId));
  useEffect(() => {
    if (fresh && JSON.stringify(fresh) === JSON.stringify(kept)) {
      written.delete(agentId);
      tell();
    }
  }, [agentId, fresh, kept]);
  const comments = fresh ?? kept;
  const write = useCallback(
    async (change: (list: readonly Comment[]) => readonly Comment[]) => {
      const next = change(written.get(agentId) ?? kept);
      written.set(agentId, next);
      tell();
      await paseo.agents
        .ref(agentId)
        .setMetadata({ [KEY]: next.map((comment) => ({ ...comment })) });
    },
    [agentId, kept, paseo],
  );
  /** Adds a comment, changes one, or removes it when its words are empty. */
  const save = useCallback(
    (
      { id, reply, block, passage }: Pick<Draft, "id" | "reply" | "block" | "passage">,
      text: string,
    ) =>
      write((list) => {
        if (id && !text) return list.filter((comment) => comment.id !== id);
        if (id) return list.map((comment) => (comment.id === id ? { ...comment, text } : comment));
        if (!text) return list;
        return [...list, { id: `${Date.now()}`, reply, block, passage, text, sentAt: null }];
      }),
    [write],
  );
  return { comments, write, save };
}

/** The words in an open field: kept while the chat unloads the paragraph, and after esc. */
export interface Draft {
  agentId: string;
  reply: string;
  block: number;
  passage: string;
  /** The comment it changes; null for a new one. */
  id: string | null;
  words: string;
  /** The view whose field is open, since the chat, the inbox, and the overview show one message. */
  open: string | null;
}
/** The view a text is in: its own name, since the chat loads a paragraph again and again. */
export const InView = createContext("chat");
export type Place = Pick<Draft, "agentId" | "reply" | "block">;
let drafts: readonly Draft[] = [];
const at = (place: Place) => (draft: Draft) =>
  draft.agentId === place.agentId && draft.reply === place.reply && draft.block === place.block;

export const useDrafts = () => useSyncExternalStore(listen, () => drafts);
export const draftAt = (list: readonly Draft[], place: Place) => list.find(at(place));
export function setDraft(place: Place, draft: Draft | null) {
  const others = drafts.filter((other) => !at(place)(other));
  drafts = draft ? [...others, draft] : others;
  tell();
}

/** Where each part of a reply is on screen, while the chat keeps it loaded. */
const shown = new Map<string, unknown>();
const spot = ({ agentId, reply, block }: Place) => JSON.stringify([agentId, reply, block]);
export function place(at: Place, view: unknown) {
  if (view) shown.set(spot(at), view);
  else shown.delete(spot(at));
}
export const viewOf = (at: Place) => shown.get(spot(at));

const quote = (passage: string) =>
  passage
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");

/** What the agent reads of a comment that the message box takes along. */
export const attached = ({ passage, text }: Pick<Comment, "passage" | "text">) =>
  `The user comments on this part of your reply:\n\n${quote(passage)}\n\n${text}`;

const HEAD = /^## Comment \d+$/m;

/** One message: what was typed, then each passage as a quote with its comment. */
export function message(typed: string, list: readonly Pick<Comment, "passage" | "text">[]): string {
  const parts = list.map(
    (comment, index) => `## Comment ${index + 1}\n\n${quote(comment.passage)}\n\n${comment.text}`,
  );
  return [typed.trim(), ...parts].filter(Boolean).join("\n\n");
}

/** The reverse of `message`, to draw a sent message; null for any other text. */
export function readMessage(text: string): z.output<typeof sentSchema> | null {
  if (!HEAD.test(text)) return null;
  const [typed = "", ...parts] = text.split(/^## Comment \d+$/m);
  return {
    typed: typed.trim(),
    comments: parts.map((part) => {
      const lines = part.trim().split("\n");
      const end = lines.findIndex((line) => !line.startsWith(">"));
      return {
        passage: lines
          .slice(0, end)
          .map((line) => line.replace(/^> ?/, ""))
          .join("\n"),
        text: lines.slice(end).join("\n").trim(),
      };
    }),
  };
}
