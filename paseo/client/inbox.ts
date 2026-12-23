import { useAgent, usePaseo } from "@getpaseo/plugin/client";
import { useCallback, useMemo } from "react";
import { messageOf } from "../shared/comment.ts";
import {
  type Draft,
  INBOX,
  keptRead,
  readItems,
  withAnswer,
  withArchived,
  withDraft,
  withSeen,
} from "../shared/inbox.ts";
import { change, WRITTEN } from "./kept.ts";
import { useKept } from "./use-kept.ts";

const NOTHING: Draft = { option: null, words: "" };

export function useInbox(agentId: string) {
  const paseo = usePaseo();
  const items = useAgent(agentId, (agent) => agent.metadata[INBOX]);
  const read = useKept(agentId, keptRead);
  const inbox = useMemo(() => {
    const { seen, answers, archived = [], drafts = {} } = read;
    return readItems({ [INBOX]: items }).map((item) => ({
      item,
      seen: seen.includes(item.id),
      answer: answers[item.id]?.answer ?? null,
      waits: item.kind === "question" && !item.closed && !answers[item.id],
      archived: archived.includes(item.id),
      draft: drafts[item.id] ?? NOTHING,
    }));
  }, [items, read]);
  const markSeen = useCallback(
    (ids: readonly string[]) => change(paseo, agentId, keptRead, (last) => withSeen(last, ids)),
    [agentId, paseo],
  );
  const archive = useCallback(
    (ids: readonly string[], away: boolean) =>
      change(paseo, agentId, keptRead, (last) => withArchived(last, ids, away)),
    [agentId, paseo],
  );
  return { inbox, markSeen, archive };
}
export type Entry = ReturnType<typeof useInbox>["inbox"][number];

/** The answer to a question: written, then sent. It is the same in every view, and on every device. */
export function useAnswer(agentId: string, id: string) {
  const paseo = usePaseo();
  const name = `answer ${id}`;
  const draft = (next: Draft) =>
    void change(
      paseo,
      agentId,
      keptRead,
      (last) => withDraft(last, id, next.option === null && !next.words ? null : next),
      { name, wait: WRITTEN },
    );
  /** It goes with its question, which can be days old, and joins the running turn. */
  const send = async (question: string, words: string) => {
    await paseo.agents
      .ref(agentId)
      .send(messageOf("", [{ passage: question, text: words }]), { activeTurnBehavior: "steer" });
    const at = new Date().toISOString();
    void change(paseo, agentId, keptRead, (last) => withAnswer(last, id, words, at), { name });
  };
  return { draft, send };
}
