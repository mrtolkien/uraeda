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
export interface Place extends Pick<Comment, "reply" | "block"> {
  agentId: string;
}

/** Where each part of a reply is on screen, while the chat keeps it loaded. */
const shown = new Map<string, unknown>();
const spot = ({ agentId, reply, block }: Place) => JSON.stringify([agentId, reply, block]);
export function place(at: Place, view: unknown) {
  if (view) shown.set(spot(at), view);
  else shown.delete(spot(at));
}
export const viewOf = (at: Place) => shown.get(spot(at));
