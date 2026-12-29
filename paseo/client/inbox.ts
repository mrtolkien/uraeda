import { useAgent, useRpc } from "@getpaseo/plugin/client";
import { useCallback, useMemo } from "react";
import { doAct } from "../shared/acts.ts";
import { answerTo, keptComments, waiting } from "../shared/comment.ts";
import { type Draft, INBOX, keptRead, type Question, readItems } from "../shared/inbox.ts";
import { NOTHING } from "../shared/answers.ts";
import { change, WRITTEN } from "./kept.ts";
import { useKept } from "./use-kept.ts";

/** What is written of an answer, and that it left, take each other's place: see `change`. */
export const answering = (question: string) => `answer ${question}`;

export function useInbox(agentId: string) {
  const act = useRpc(doAct);
  const items = useAgent(agentId, (agent) => agent.metadata[INBOX]);
  const read = useKept(agentId, keptRead);
  const comments = useKept(agentId, keptComments);
  const inbox = useMemo(() => {
    const { seen, answers, archived = [], drafts = {} } = read;
    const placed = new Map(waiting(comments).map(({ question, text }) => [question, text]));
    return readItems({ [INBOX]: items }).map((item) => ({
      item,
      seen: seen.includes(item.id),
      answer: answers[item.id]?.answer ?? null,
      waits: item.kind === "question" && !item.closed && !answers[item.id],
      archived: archived.includes(item.id),
      draft: drafts[item.id] ?? NOTHING,
      /** The answer that is in the message box, and goes with the next message. */
      placed: placed.get(item.id) ?? null,
    }));
  }, [comments, items, read]);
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

/** The answer to a question: written, then put in the message box. It is the same in every view, and on every device. */
export function useAnswer(agentId: string, question: Pick<Question, "id" | "question">) {
  const act = useRpc(doAct);
  const { id } = question;
  const draft = (next: Draft) =>
    void change(act, agentId, "draft", [id, next.option === null && !next.words ? null : next], {
      name: answering(id),
      wait: WRITTEN,
    });
  /** It leaves with the next message, and the question waits until then. */
  const place = (text: string) => {
    const answer = answerTo(question, text);
    void change(act, agentId, "finish", [answer], { name: answer.id });
    return answer.id;
  };
  const takeOut = () => void change(act, agentId, "remove", [[answerTo(question, "").id]]);
  return { draft, place, takeOut };
}
