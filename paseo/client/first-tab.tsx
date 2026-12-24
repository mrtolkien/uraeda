import type { PluginComposerPillItemProps } from "@getpaseo/plugin/client";
import { useAgent, useWorkspaceLayout } from "@getpaseo/plugin/client";
import { useEffect } from "react";
import { opensOverview } from "./kinds.ts";
import { keyOf, openOverview, PANEL } from "./overview-tab.ts";
import { remember, remembered } from "./web.ts";

/**
 * Opens the overview as the first tab of a workspace that has more to show than its chat, once on each device: a tab that the
 * user closed stays closed. The chat stays in front. It draws nothing.
 */
export function FirstTab({
  agentId,
  workspaceId,
  layout: { compact },
}: PluginComposerPillItemProps) {
  const layout = useWorkspaceLayout(workspaceId);
  const works = useAgent(agentId, (agent) => opensOverview(agent.metadata)) ?? false;
  useEffect(() => {
    // A phone shows one tab at a time: the pill of the progress is the way there.
    if (!works || compact) return;
    if (remembered(keyOf(layout))) return;
    const { tabs } = layout.get();
    const chat = tabs.find(
      (tab) => tab.panelId === "paseo/agent" && tab.params.agentId === agentId,
    );
    if (!chat?.paneId) return;
    if (tabs.some((tab) => tab.panelId === PANEL)) return remember(keyOf(layout), "opened");
    openOverview(layout, agentId, { front: false });
  }, [agentId, compact, layout, works]);
  return null;
}
