import type { PluginComposerPillItemProps } from "@getpaseo/plugin/client";
import { useAgent, useWorkspaceLayout } from "@getpaseo/plugin/client";
import { useEffect } from "react";
import { opensOverview } from "./kinds.ts";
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
    const key = `uraeda.overview.${workspaceId}`;
    if (remembered(key)) return;
    const { tabs } = layout.get();
    const chat = tabs.find(
      (tab) => tab.panelId === "paseo/agent" && tab.params.agentId === agentId,
    );
    if (!chat?.paneId) return;
    remember(key, "opened");
    if (tabs.some((tab) => tab.panelId === "uraeda/overview")) return;
    const pane = { type: "pane", paneId: chat.paneId } as const;
    layout.open(
      { panelId: "overview", params: { agentId } },
      { placement: pane, intent: "background" },
    );
    // Paseo adds a tab at the end, and moves one only between panes. The tabs that were there go
    // out and come back after it, in their order, before anything is drawn.
    const before = tabs.filter((tab) => tab.paneId === chat.paneId);
    const aside = { type: "split", paneId: chat.paneId, side: "right" } as const;
    for (const tab of before) {
      layout.move(tab.id, aside);
      layout.move(tab.id, pane);
    }
    layout.focus(chat.id);
  }, [agentId, compact, layout, workspaceId, works]);
  return null;
}
