import type { PluginWorkspaceCommandContext, usePaseo } from "@getpaseo/plugin/client";
import { useSyncExternalStore } from "react";
import { keptRead } from "../shared/inbox.ts";
import { canSettle, isSettled, markOf, withSettled } from "../shared/settled.ts";
import type { Metadata } from "../shared/stored.ts";
import { change } from "./kept.ts";
import { OUT } from "./slide.tsx";

interface Session {
  id: string;
  status: string;
  metadata: Metadata;
}
/** `leaves` the sessions, `returns` to them, or `refused` while a turn runs. */
type Act = "leaves" | "returns" | "refused";

/** What a row shows of the act on its session: it slides out, or it says why it stays. */
let acts: ReadonlyMap<string, Act> = new Map();
const listeners = new Set<() => void>();
function show(ids: readonly string[], act: Act | null) {
  const next = new Map(acts);
  for (const id of ids)
    if (act) next.set(id, act);
    else next.delete(id);
  acts = next;
  listeners.forEach((listener) => listener());
}
const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useAct = (id: string) => useSyncExternalStore(listen, () => acts.get(id));

/** The host says it to every device: the row is not drawn again until then. */
const SAID = 600;
const READ_FOR = 5000;
const wait = (time: number) => new Promise((resolve) => setTimeout(resolve, time));

/** Settles the sessions, or takes them back when all of them are settled. A running one stays. */
export async function settle(paseo: ReturnType<typeof usePaseo>, sessions: readonly Session[]) {
  const back = sessions.length > 0 && sessions.every(isSettled);
  const refused = back ? [] : sessions.filter((one) => !canSettle(one)).map(({ id }) => id);
  const moved = sessions.filter((one) => back || (canSettle(one) && !isSettled(one)));
  const ids = moved.map(({ id }) => id);
  show(refused, "refused");
  show(ids, back ? "returns" : "leaves");
  await wait(OUT);
  const at = new Date().toISOString();
  await Promise.all(
    moved.map(({ id, metadata }) => {
      const mark = back ? undefined : markOf(metadata, at);
      return change(paseo, id, keptRead, (read) => withSettled(read, mark));
    }),
  );
  await wait(SAID);
  show(ids, null);
  if (!refused.length) return;
  await wait(READ_FOR);
  show(refused, null);
}

/**
 * The shortcut: the session of the tab in front, its chat or its overview. A file or a terminal
 * names no session, so it is about each one of the workspace, which the sidebar shows as open.
 */
export async function settleOpen({
  paseo,
  workspace,
  workspaceLayout,
}: PluginWorkspaceCommandContext) {
  const { entries } = await paseo.agents.list({
    filter: { workspaceId: workspace.id, excludeSubagents: true },
  });
  const sessions = entries.flatMap(({ agent }) =>
    agent.background ? [] : [{ ...agent, metadata: agent.metadata ?? {} }],
  );
  const { tabs, focusedTabId } = workspaceLayout.get();
  const front = tabs.find(({ id }) => id === focusedTabId)?.params.agentId;
  const own = sessions.filter(({ id }) => id === front);
  await settle(paseo, own.length ? own : sessions);
}
