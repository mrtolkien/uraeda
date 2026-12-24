import type { PluginWorkspaceCommandContext } from "@getpaseo/plugin/client";
import { useSyncExternalStore } from "react";
import { doAct } from "../shared/acts.ts";
import { markOf, sorted } from "../shared/settled.ts";
import type { Metadata } from "../shared/stored.ts";
import { change, type Do } from "./kept.ts";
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
export async function settle(send: Do, sessions: readonly Session[]) {
  const { back, moved, refused: running } = sorted(sessions);
  const refused = running.map(({ id }) => id);
  const ids = moved.map(({ id }) => id);
  show(refused, "refused");
  show(ids, back ? "returns" : "leaves");
  await wait(OUT);
  const at = new Date().toISOString();
  await Promise.all(
    moved.map(({ id, metadata }) =>
      change(send, id, "settle", [back ? null : markOf(metadata, at)]),
    ),
  );
  await wait(SAID);
  show(ids, null);
  if (!refused.length) return;
  await wait(READ_FOR);
  show(refused, null);
}

/** Opens the session under those that are done with. The sidebar knows it, while it is there. */
let goOn: ((gone: readonly string[]) => void) | null = null;
export function onSettled(go: (gone: readonly string[]) => void) {
  goOn = go;
  return () => {
    if (goOn === go) goOn = null;
  };
}

/**
 * The shortcut: it settles, and goes on to the next session. It is about the session of the tab in front, its chat or its overview. A file or a terminal
 * names no session, so it is about each one of the workspace, which the sidebar shows as open.
 */
export async function settleOpen({
  paseo,
  rpc,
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
  const about = own.length ? own : sessions;
  const { back, moved, refused } = sorted(about);
  const settled = settle((act) => rpc(doAct, act), about);
  // A session that is taken back, or that stays since it runs, is still the one to look at.
  if (!back && moved.length && !refused.length) goOn?.(moved.map(({ id }) => id));
  await settled;
}
