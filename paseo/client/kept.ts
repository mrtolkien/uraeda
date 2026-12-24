import type { RpcInput } from "@getpaseo/plugin";
import { actOf, type ArgsOf, type doAct, type Key, type Name } from "../shared/acts.ts";
import type { Metadata } from "../shared/stored.ts";

/** Sends an act to the server's side, which makes it on what the session holds at that time. */
export type Do = (act: RpcInput<typeof doAct>) => Promise<unknown>;

interface Change {
  act: Name;
  args: readonly unknown[];
  /** One of the same name takes the place of the last one, as each letter that is typed. */
  name: string | undefined;
  send: Do;
  written: boolean;
  due?: ReturnType<typeof setTimeout> | undefined;
}

/** How long the typing rests before the words are stored. */
export const WRITTEN = 500;
/** How long a change that was stored waits for the host to say the same. */
const SAID = 3000;
/** Between two tries, longer each time. What the human did is never given up while the app is open. */
const AGAIN = 1000;
const LONGEST = 15_000;

const changes = new Map<string, readonly Change[]>();
const queues = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();
export const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
/** Changes with every act, for a view that draws them. */
export const changesOf = (agentId: string) => changes.get(agentId);

function set(agentId: string, list: readonly Change[]) {
  if (list.length) changes.set(agentId, list);
  else changes.delete(agentId);
  listeners.forEach((listener) => listener());
}
function drop(agentId: string, one: Change) {
  const list = changes.get(agentId) ?? [];
  if (list.includes(one))
    set(
      agentId,
      list.filter((other) => other !== one),
    );
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const isOf = ({ act }: Change, key: { name: string }) => actOf(act).key.name === key.name;
const made = ({ act, args }: Change, value: unknown) => actOf(act).rule(value, ...args);

/** What a view shows: what the host has, with every change that it does not have yet. */
export function shown<T>(agentId: string, key: Key<T>, metadata: Metadata): T {
  const own = (changes.get(agentId) ?? []).filter((one) => isOf(one, key));
  return own.reduce<unknown>((value, one) => made(one, value), key.read(metadata)) as T;
}

/** The host has some changes now: they no longer need to be drawn over it. */
export function heard<T>(agentId: string, key: Key<T>, metadata: Metadata) {
  const list = changes.get(agentId) ?? [];
  const value = key.read(metadata);
  const left = list.filter(
    (one) => !isOf(one, key) || !one.written || !same(made(one, value), value),
  );
  if (left.length < list.length) set(agentId, left);
}

async function store(agentId: string, one: Change) {
  for (let wait = AGAIN; ; wait = Math.min(wait * 2, LONGEST)) {
    if (!changes.get(agentId)?.includes(one)) return;
    try {
      await one.send({ agentId, name: one.act, args: [...one.args] });
      one.written = true;
      setTimeout(() => drop(agentId, one), SAID);
      return;
    } catch (error) {
      // It stays on the screen meanwhile, and what comes after it waits its turn.
      if (wait === AGAIN) console.warn("A change waits for the host", error);
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
}

/** One at a time for each session, in the order of the acts. */
function queue(agentId: string, one: Change): Promise<void> {
  clearTimeout(one.due);
  one.due = undefined;
  const turn = (queues.get(agentId) ?? Promise.resolve()).then(() => store(agentId, one));
  queues.set(agentId, turn);
  void turn.then(() => {
    if (queues.get(agentId) === turn) queues.delete(agentId);
  });
  return turn;
}

/**
 * Shows an act at once, and stores it: now, or after a wait. The promise ends once it is stored,
 * and at once for one that waits.
 */
export function change<N extends Name>(
  send: Do,
  agentId: string,
  act: N,
  args: ArgsOf<N>,
  { name, wait }: { name?: string; wait?: number } = {},
): Promise<void> {
  const one: Change = { act, args, name, send, written: false };
  const others = (changes.get(agentId) ?? []).filter((other) => {
    if (!name || other.name !== name) return true;
    clearTimeout(other.due);
    return false;
  });
  set(agentId, [...others, one]);
  if (!wait) return queue(agentId, one);
  one.due = setTimeout(() => void queue(agentId, one), wait);
  return Promise.resolve();
}

/** Stores at once what waits: the field is leaving the screen. */
export function flush(agentId: string) {
  for (const one of changes.get(agentId) ?? []) if (one.due) void queue(agentId, one);
}
