import { useAgent } from "@getpaseo/plugin/client";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { Key } from "../shared/acts.ts";
import { changesOf, heard, listen, shown } from "./kept.ts";

/** What the human's side stores under a key, with what they just did. */
export function useKept<T>(agentId: string, key: Key<T>): T {
  // Paseo gives a new copy with each news of a session: as text, the same words are the same value.
  const text = useAgent(agentId, (agent) => JSON.stringify(agent.metadata[key.name]) ?? "null");
  const stored = useMemo(() => JSON.parse(text ?? "null"), [text]);
  const changes = useSyncExternalStore(listen, () => changesOf(agentId));
  useEffect(() => {
    if (changes) heard(agentId, key, { [key.name]: stored });
  }, [agentId, changes, key, stored]);
  const now = useMemo(
    () => JSON.stringify(shown(agentId, key, { [key.name]: stored })),
    // `changes` is what `shown` reads.
    [agentId, changes, key, stored],
  );
  return useMemo(() => JSON.parse(now) as T, [now]);
}
