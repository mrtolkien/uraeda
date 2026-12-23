import { useAgent, usePaseo, useRpc } from "@getpaseo/plugin/client";
import { useCallback, useMemo } from "react";
import { doAct } from "../shared/acts.ts";
import { messageOf } from "../shared/comment.ts";
import { type Draft, INBOX, keptRead, readItems } from "../shared/inbox.ts";
import { change, WRITTEN } from "./kept.ts";
import { useKept } from "./use-kept.ts";

const NOTHING: Draft = { option: null, words: "" };

export function useInbox(agentId: string) {
  const act = useRpc(doAct);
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
    (ids: readonly string[]) => change(act, agentId, "see", [ids]),
    [act, agentId],
  );
  const archive = useCallback(
    (ids: readonly string[], away: boolean) => change(act, agentId, "archive", [ids, away]),
    [act, agentId],
  );
  return { inbox, markSeen, archive };
}
export type Entry = ReturnType<typeof useInbox>["inbox"][number];

/** The answer to a question: written, then sent. It is the same in every view, and on every device. */
export function useAnswer(agentId: string, id: string) {
  const paseo = usePaseo();
  const act = useRpc(doAct);
  const name = `answer ${id}`;
  const draft = (next: Draft) =>
    void change(act, agentId, "draft", [id, next.option === null && !next.words ? null : next], {
      name,
      wait: WRITTEN,
    });
  /** It goes with its question, which can be days old, and joins the running turn. */
  const send = async (question: string, words: string) => {
    await paseo.agents
      .ref(agentId)
      .send(messageOf("", [{ passage: question, text: words }]), { activeTurnBehavior: "steer" });
    const at = new Date().toISOString();
    void change(act, agentId, "answer", [id, words, at], { name });
  };
  return { draft, send };
}
