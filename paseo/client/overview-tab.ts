import type { PluginWorkspaceLayout } from "@getpaseo/plugin/client";
import { remember } from "./web.ts";

export const PANEL = "uraeda/overview";
/** Where the device remembers that it opened by itself. */
export const keyOf = (layout: PluginWorkspaceLayout) => `uraeda.overview.${layout.workspaceId}`;

/**
 * Opens the overview of a session as the first tab beside its chat, in front or behind it. One that
 * is open already stays where the user put it.
 */
export function openOverview(
  layout: PluginWorkspaceLayout,
  agentId: string,
  { front }: { front: boolean },
) {
  // It opens by itself once: from here on, the user has seen it.
  remember(keyOf(layout), "opened");
  const { tabs } = layout.get();
  const chat = tabs.find((tab) => tab.panelId === "paseo/agent" && tab.params.agentId === agentId);
  const target = { panelId: "overview", params: { agentId } };
  const there = tabs.some((tab) => tab.panelId === PANEL && tab.params.agentId === agentId);
  if (there || !chat?.paneId) {
    layout.open(target, { intent: front ? "reveal" : "background" });
    return;
  }
  const pane = { type: "pane", paneId: chat.paneId } as const;
  const { tabId } = layout.open(target, { placement: pane, intent: "background" });
  // Paseo adds a tab at the end, and moves one only between panes. The tabs that were there go
  // out and come back after it, in their order, before anything is drawn.
  const before = tabs.filter((tab) => tab.paneId === chat.paneId);
  const aside = { type: "split", paneId: chat.paneId, side: "right" } as const;
  for (const tab of before) {
    layout.move(tab.id, aside);
    layout.move(tab.id, pane);
  }
  layout.focus(front ? tabId : chat.id);
}
