import type { PluginWorkspaceCommandContext } from "@getpaseo/plugin/client";
import { useEffect, useSyncExternalStore } from "react";
import { doAct } from "../shared/acts.ts";
import { readProgress } from "../shared/progress.ts";
import { isSettled, markOf, sorted } from "../shared/settled.ts";
import type { Metadata } from "../shared/stored.ts";
import { bring } from "./jobs.ts";
import { change, type Do } from "./kept.ts";
import { leftBy, type Paseo, readAgain, type Running, stopAll } from "./running.ts";
import { OUT } from "./slide.tsx";
import { comesTrue } from "./web-annotate.ts";

interface Session {
  id: string;
  workspaceId?: string | undefined;
  title?: string | null | undefined;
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

/** What the human is asked before a session that left something running is settled. */
export interface Asked {
  titles: readonly string[];
  running: readonly Running[];
  /** `unread` when Paseo did not say what runs, and `stays` for what could not be stopped. */
  about: "stop" | "stays" | "unread";
  /** They said yes, and it is being stopped. */
  stops: boolean;
  place: Place;
  answer(yes: boolean): void;
}
let asked: Asked | null = null;
function setAsked(next: Asked | null) {
  asked = next;
  listeners.forEach((listener) => listener());
}

interface Place {
  /** The one that asks whenever it is on screen. */
  first: boolean;
  isShown(): boolean;
}
/** What can draw the question, while it is on screen: Paseo keeps a hidden sidebar and a covered chat drawn. */
const places = new Set<Place>();
function placed(): Place | undefined {
  const shown = [...places].filter((one) => one.isShown());
  return shown.find(({ first }) => first) ?? shown.at(-1);
}

/** The question, for the one place that draws it: two dialogs at once close each other. */
export function useAsked(place: Place): Asked | null {
  useEffect(() => {
    places.add(place);
    return () => void places.delete(place);
  }, [place]);
  return useSyncExternalStore(listen, () => (asked && asked.place === place ? asked : null));
}

/** With the sidebar hidden, and a file or a terminal in front, the chat of the session draws it. */
async function findPlace(agentId: string): Promise<Place | undefined> {
  if (!placed()) {
    await bring(agentId);
    await comesTrue(() => placed() !== undefined);
  }
  return placed();
}

const ask = (question: Pick<Asked, "titles" | "running" | "about" | "place">) =>
  new Promise<boolean>((resolve) => {
    setAsked({
      ...question,
      stops: false,
      answer(yes) {
        if (!asked || asked.stops) return;
        setAsked(yes ? { ...asked, stops: true } : null);
        resolve(yes);
      },
    });
  });

const titleOf = ({ title, metadata }: Session) =>
  readProgress(metadata).title ?? title ?? "New session";

/** Stops what the sessions left running, once the human said so. False when they stay as they are. */
async function stopped(paseo: Paseo, sessions: readonly Session[]): Promise<boolean> {
  const titles = sessions.map(titleOf);
  const running = await leftBy(paseo, sessions).catch((error) => {
    console.warn("What still runs could not be read", error);
    return null;
  });
  if (running && !running.length) return true;
  // Nothing is stopped that the human was not asked about.
  const place = await findPlace(sessions[0]!.id);
  if (!place) return false;
  if (!running) return await ask({ titles, running: [], about: "unread", place });
  if (!(await ask({ titles, running, about: "stop", place }))) return false;
  const left = await stopAll(paseo, running);
  return !left.length || (await ask({ titles, running: left, about: "stays", place }));
}

/** Each of these waits for its answer, or for the host: a second press asks nothing more. */
const pending = new Set<string>();

/**
 * Settles the sessions, or takes them back when all of them are settled. A running one stays. What
 * they left running is stopped first, and never without asking. `gone` hears which ones leave.
 */
export async function settle(
  { paseo, send }: { paseo: Paseo; send: Do },
  sessions: readonly Session[],
  gone: (ids: readonly string[]) => void = () => {},
) {
  const { back, moved } = sorted(sessions);
  if (back || !moved.length) return await mark(send, sessions, gone);
  // One that left the screen with its place was not answered: this one takes its turn.
  if (asked && !asked.place.isShown()) {
    asked.answer(false);
    await wait(0);
  }
  if (asked || moved.some(({ id }) => pending.has(id))) return;
  moved.forEach(({ id }) => pending.add(id));
  try {
    if (!(await stopped(paseo, moved))) return;
    const now = await readAgain(paseo, sessions);
    setAsked(null);
    await mark(
      send,
      now.filter((one) => !isSettled(one)),
      gone,
    );
  } finally {
    moved.forEach(({ id }) => pending.delete(id));
  }
}

async function mark(
  send: Do,
  sessions: readonly Session[],
  gone: (ids: readonly string[]) => void,
) {
  const { back, moved, refused: running } = sorted(sessions);
  const refused = running.map(({ id }) => id);
  const ids = moved.map(({ id }) => id);
  show(refused, "refused");
  show(ids, back ? "returns" : "leaves");
  // A session that is taken back, or that stays since it runs, is still the one to look at.
  if (!back && ids.length && !refused.length) gone(ids);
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
  await settle({ paseo, send: (act) => rpc(doAct, act) }, about, (ids) => goOn?.(ids));
}
