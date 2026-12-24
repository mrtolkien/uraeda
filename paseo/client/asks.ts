import type { PluginAgentSnapshot } from "@getpaseo/plugin";
import { useAgents, useWorkspaces } from "@getpaseo/plugin/client";
import { useMemo } from "react";
import { asksHere } from "./state.ts";

export type Asks = (agent: PluginAgentSnapshot) => boolean;

/**
 * Whether a session waits for a permission. Paseo says it of the workspace alone, and the plugin's
 * server of the session: without a word of it on any of the workspace's sessions, each one can be it.
 */
export function useAsks(): Asks {
  const asking = useWorkspaces({ where: (workspace) => workspace.indicator === "needs_input" });
  const named = useAgents({ where: asksHere, groupBy: (agent) => agent.workspace.key });
  return useMemo(() => {
    const waits = new Set(asking.map(({ key }) => key));
    const known = new Set(named.map(({ key }) => key));
    return (agent) =>
      waits.has(agent.workspace.key) && (asksHere(agent) || !known.has(agent.workspace.key));
  }, [asking, named]);
}
