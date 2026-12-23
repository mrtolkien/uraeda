import { useAgent } from "@getpaseo/plugin/client";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { changesOf, heard, type Key, listen, shown } from "./kept.ts";

/** What the human's side stores under a key, with what they just did. */
export function useKept<T>(agentId: string, key: Key<T>): T {
  const stored = useAgent(agentId, (agent) => agent.metadata[key.name]);
  const changes = useSyncExternalStore(listen, () => changesOf(agentId));
  useEffect(() => {
    if (changes) heard(agentId, key, { [key.name]: stored });
  }, [agentId, changes, key, stored]);
  return useMemo(
    () => shown(agentId, key, { [key.name]: stored }),
    // `changes` is what `shown` reads.
    [agentId, changes, key, stored],
  );
}
