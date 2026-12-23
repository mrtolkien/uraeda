import { useAgent, usePaseo } from "@getpaseo/plugin/client";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { INBOX, type Item, READ, type Read, readItems, readRead } from "../shared/inbox.ts";
import { message } from "./comments.ts";

export function useInbox(agentId: string) {
  const paseo = usePaseo();
  const items = useAgent(agentId, (agent) => agent.metadata[INBOX]);
  const read = useAgent(agentId, (agent) => agent.metadata[READ]);
  const inbox = useMemo(() => {
    const { seen, answers, archived = [] } = readRead({ [READ]: read });
    return readItems({ [INBOX]: items }).map((item) => ({
      item,
      seen: seen.includes(item.id),
      answer: answers[item.id]?.answer ?? null,
      waits: item.kind === "question" && !item.closed && !answers[item.id],
      archived: archived.includes(item.id),
    }));
  }, [items, read]);
  const write = useCallback(
    async (next: (last: Read, items: readonly Item[]) => Read) => {
      const ref = paseo.agents.ref(agentId);
      await ref.refresh();
      const metadata = ref.metadata ?? {};
      const kept = readItems(metadata);
      const { seen, archived = [], ...rest } = next(readRead(metadata), kept);
      const ids = new Set(kept.map((item) => item.id));
      const known = (id: string) => ids.has(id);
      await ref.setMetadata({
        [READ]: { ...rest, seen: seen.filter(known), archived: archived.filter(known) },
      });
    },
    [agentId, paseo],
  );
  const markSeen = useCallback(
    (ids: readonly string[]) =>
      write((last) => ({ ...last, seen: [...new Set([...last.seen, ...ids])] })),
    [write],
  );
  /** Puts them away, read, or takes them back. */
  const archive = useCallback(
    (ids: readonly string[], away: boolean) =>
      write((last) => ({
        ...last,
        seen: [...new Set([...last.seen, ...ids])],
        archived: [
          ...(last.archived ?? []).filter((id) => !ids.includes(id)),
          ...(away ? ids : []),
        ],
      })),
    [write],
  );
  /** The answer goes with its question, which can be days old, and joins the running turn. */
  const answer = useCallback(
    async (id: string, question: string, words: string) => {
      await paseo.agents
        .ref(agentId)
        .send(message("", [{ passage: question, text: words }]), { activeTurnBehavior: "steer" });
      await write((last) => ({
        ...last,
        seen: [...last.seen, id],
        answers: { ...last.answers, [id]: { answer: words, at: new Date().toISOString() } },
      }));
      setPick(id, null);
    },
    [agentId, paseo, write],
  );
  return { inbox, markSeen, archive, answer };
}
export type Entry = ReturnType<typeof useInbox>["inbox"][number];

/** An answer not sent yet: the same in the chat, the inbox, and the overview. */
export interface Pick {
  option: number | null;
  words: string;
}
const NOTHING: Pick = { option: null, words: "" };
let picks: ReadonlyMap<string, Pick> = new Map();
const listeners = new Set<() => void>();
export function setPick(id: string, pick: Pick | null) {
  const next = new Map(picks);
  if (pick) next.set(id, pick);
  else next.delete(id);
  picks = next;
  listeners.forEach((listener) => listener());
}
export function usePick(id: string): Pick {
  const all = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => picks,
  );
  return all.get(id) ?? NOTHING;
}
