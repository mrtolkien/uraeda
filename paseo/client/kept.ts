import type { usePaseo } from "@getpaseo/plugin/client";
import type { Metadata } from "../shared/stored.ts";

type Paseo = ReturnType<typeof usePaseo>;

/** What the human's side stores under one key of a session, and how it is read. */
export interface Key<T> {
  name: string;
  read(metadata: Metadata): T;
  /** What is left out when it is stored, from what the rest of the session says. */
  tidy?(value: T, metadata: Metadata): T;
}

/**
 * A change is a rule on the value, and not a new value: it is made on what the host has at that
 * time, so what another device did stays. It can be made twice with the same result.
 */
type Next = (value: unknown) => unknown;
interface Change {
  key: Key<unknown>;
  next: Next;
  /** One of the same name takes the place of the last one, as each letter that is typed. */
  name: string | undefined;
  paseo: Paseo;
  written: boolean;
  due?: ReturnType<typeof setTimeout> | undefined;
}

/** How long the typing rests before the words are stored. */
export const WRITTEN = 500;
/** How long a change that was stored waits for the host to say the same. */
const SAID = 3000;
const AGAIN = 3000;
const TRIES = 20;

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

/** What a view shows: what the host has, with every change that it does not have yet. */
export function shown<T>(agentId: string, key: Key<T>, metadata: Metadata): T {
  const own = (changes.get(agentId) ?? []).filter((one) => one.key.name === key.name);
  return own.reduce<unknown>((value, { next }) => next(value), key.read(metadata)) as T;
}

/** The host has some changes now: they no longer need to be drawn over it. */
export function heard<T>(agentId: string, key: Key<T>, metadata: Metadata) {
  const list = changes.get(agentId) ?? [];
  const value = key.read(metadata);
  const left = list.filter(
    (one) => one.key.name !== key.name || !one.written || !same(one.next(value), value),
  );
  if (left.length < list.length) set(agentId, left);
}

async function store(agentId: string, one: Change) {
  const { key, next, paseo } = one;
  for (let left = TRIES; ; left--) {
    if (!changes.get(agentId)?.includes(one)) return;
    try {
      const ref = paseo.agents.ref(agentId);
      await ref.refresh();
      const metadata = ref.metadata ?? {};
      const value = next(key.read(metadata));
      await ref.setMetadata({ [key.name]: (key.tidy?.(value, metadata) ?? value) as never });
      one.written = true;
      setTimeout(() => drop(agentId, one), SAID);
      return;
    } catch (error) {
      // It stays on the screen meanwhile: a host that is away for a moment loses nothing.
      if (left <= 1) {
        drop(agentId, one);
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, AGAIN));
    }
  }
}

/** One at a time for each session, whichever the key. */
function queue(agentId: string, one: Change): Promise<void> {
  clearTimeout(one.due);
  one.due = undefined;
  const turn = (queues.get(agentId) ?? Promise.resolve())
    .then(() => store(agentId, one))
    .catch((error) => console.error("A change was not stored", error));
  queues.set(agentId, turn);
  return turn;
}

/**
 * Shows a change at once, and stores it: now, or after a wait. The promise ends once it is stored,
 * and at once for one that waits.
 */
export function change<T>(
  paseo: Paseo,
  agentId: string,
  key: Key<T>,
  next: (value: T) => T,
  { name, wait }: { name?: string; wait?: number } = {},
): Promise<void> {
  const one: Change = {
    key: key as Key<unknown>,
    next: next as Next,
    name,
    paseo,
    written: false,
  };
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
