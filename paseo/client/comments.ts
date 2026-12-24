import { useRpc } from "@getpaseo/plugin/client";
import { createContext, useCallback, useMemo } from "react";
import { type ArgsOf, doAct } from "../shared/acts.ts";
import { type Comment, keptComments } from "../shared/comment.ts";
import { change, WRITTEN } from "./kept.ts";
import { useKept } from "./use-kept.ts";

export function useComments(agentId: string) {
  const send = useRpc(doAct);
  const comments = useKept(agentId, keptComments);
  const act = useCallback(
    <N extends "remove" | "cross" | "send">(name: N, ...args: ArgsOf<N>) =>
      void change(send, agentId, name, args),
    [agentId, send],
  );
  /** The words of an open field, at each key: they are stored once the typing rests. */
  const type = useCallback(
    (written: Comment) =>
      void change(send, agentId, "write", [written], { name: written.id, wait: WRITTEN }),
    [agentId, send],
  );
  /** The field closes: its words are final, or kept for the next time, or dropped. */
  const close = useCallback(
    (written: Comment, how: "keep" | "drop" | "hide") => {
      const { id } = written;
      if (how === "keep") void change(send, agentId, "finish", [written], { name: id });
      else if (how === "hide" && written.text)
        void change(send, agentId, "write", [{ ...written, open: "" }], { name: id });
      else void change(send, agentId, "remove", [[id]], { name: id });
    },
    [agentId, send],
  );
  return useMemo(() => ({ comments, act, type, close }), [act, close, comments, type]);
}

/** The view a text is in: its own name, since the chat loads a paragraph again and again. */
export const InView = createContext("chat");
/** Whether a view is in the chat or under its last reply, where the chat draws its sheets. */
export const atChat = (here: string) => here === "chat" || here === "waiting";
export interface Place extends Pick<Comment, "reply" | "block"> {
  agentId: string;
}

/** A part of a reply on screen, while the chat keeps it loaded, and what opens its field. */
export interface Part extends Place {
  /** The view that it is in, since a message can be in the chat and in the inbox at once. */
  here: string;
  view: unknown;
  /** A narrow window has no room under it: its field is a sheet, which no press opens by itself. */
  compact: boolean;
  /** Opens its field, about some words of it or about all of it. */
  comment(words: string | null, first: string): void;
}
const shown = new Map<string, Part>();
export const keyOf = ({
  agentId,
  reply,
  block,
  here,
}: Pick<Part, "agentId" | "reply" | "block" | "here">) =>
  JSON.stringify([agentId, reply, block, here]);
export function place(part: Part) {
  const key = keyOf(part);
  shown.set(key, part);
  return () => {
    if (shown.get(key) === part) shown.delete(key);
  };
}
export const partsShown = () => [...shown.values()];
export const viewOf = ({ agentId, reply, block }: Place) =>
  partsShown().find(
    (part) => part.agentId === agentId && part.reply === reply && part.block === block,
  )?.view;
