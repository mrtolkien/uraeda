import { usePaseo } from "@getpaseo/plugin/client";
import { createContext, useCallback } from "react";
import { type Comment, keptComments, withFinal, without, withWritten } from "../shared/comment.ts";
import { change, WRITTEN } from "./kept.ts";
import { useKept } from "./use-kept.ts";

export function useComments(agentId: string) {
  const paseo = usePaseo();
  const comments = useKept(agentId, keptComments);
  const write = useCallback(
    (next: (list: readonly Comment[]) => readonly Comment[]) =>
      change(paseo, agentId, keptComments, next),
    [agentId, paseo],
  );
  /** The words of an open field, at each key: they are stored once the typing rests. */
  const type = useCallback(
    (written: Comment) =>
      void change(paseo, agentId, keptComments, (list) => withWritten(list, written), {
        name: written.id,
        wait: WRITTEN,
      }),
    [agentId, paseo],
  );
  /** The field closes: its words are final, or kept for the next time, or dropped. */
  const close = useCallback(
    (written: Comment, how: "keep" | "drop" | "hide") =>
      void change(
        paseo,
        agentId,
        keptComments,
        (list) =>
          how === "keep"
            ? withFinal(list, written)
            : how === "hide" && written.text
              ? withWritten(list, { ...written, open: "" })
              : without(list, new Set([written.id])),
        { name: written.id },
      ),
    [agentId, paseo],
  );
  return { comments, write, type, close };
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
