import { getPaseoClient, useHosts, type WorkspaceRef } from "@getpaseo/plugin/client";
import { useEffect, useSyncExternalStore } from "react";
import { listenPulls, type Pull, pullAt, watchPulls } from "./pulls.ts";

/** The open pull request of a workspace's branch, or null. */
export function usePull({ hostId, id }: WorkspaceRef): Pull | null {
  const online = useHosts().some(
    ({ serverId, status }) => serverId === hostId && status === "online",
  );
  useEffect(() => {
    if (online) watchPulls(hostId, () => getPaseoClient(hostId));
  }, [hostId, online]);
  return useSyncExternalStore(listenPulls, () => pullAt(hostId, id));
}
