import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Paseo } from "../server/store.ts";

type Metadata = Record<string, unknown>;
/** A row of the chat, as Paseo's host gives it. */
export interface Entry {
  item: { type: string; text: string; messageId?: string };
  timestamp: string;
}
interface Session {
  id: string;
  updatedAt: string;
  metadata: Metadata;
  cwd: string;
  status: string;
  project: string;
  timeline: Entry[];
  /** Without a project: Paseo changes it, but does not find it when a plugin reads it. */
  hidden: boolean;
  /** What waits behind the turn that runs. */
  queue: unknown[];
  /** The commands that it left running, each by its description. */
  commands: string[];
  /** Its schedules, which Paseo counts with them on the host, and not in a view. */
  heartbeats: number;
  workspaceId?: string;
  title?: string;
  archivedAt?: string;
  labels?: Record<string, string>;
}
/** The record that Paseo keeps on the disk, in the home that a test gives it. */
export function saveSession({ id, cwd, metadata }: Pick<Session, "id" | "cwd" | "metadata">) {
  const home = process.env.PASEO_HOME;
  if (!home) throw new Error("A test with a hidden session sets PASEO_HOME.");
  const folder = join(home, "agents", "a-folder");
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, `${id}.json`), JSON.stringify({ id, cwd, metadata }));
}
const UPDATED = "2026-12-01T10:00:00Z";
const later = () => new Promise((resolve) => setImmediate(resolve));

const running = (commands: string[]) =>
  commands.map((description, index) => ({
    id: `task-${index}`,
    kind: "shell",
    description,
    startedAt: `2026-12-01T10:0${index}:00Z`,
  }));

/** Paseo's client, in memory: it keeps the metadata of sessions, and each call takes a moment. */
export function fakePaseo(...sessions: (Partial<Session> & { id: string })[]) {
  const kept = new Map<string, Session>(
    sessions.map((one) => [
      one.id,
      {
        updatedAt: UPDATED,
        metadata: {},
        cwd: "/",
        status: "idle",
        project: "todo",
        timeline: [],
        queue: [],
        commands: [],
        heartbeats: 0,
        hidden: false,
        ...one,
      },
    ]),
  );
  const listeners = new Map<string, (event: object) => void>();
  const queues = new Map<string, () => void>();
  let workspace = "running";
  const ref = (id: string) => {
    let seen: Metadata | undefined;
    return {
      get metadata() {
        return seen;
      },
      current: () => (kept.get(id)?.hidden ? null : kept.get(id)),
      timeline: {
        subscribe(listener: (event: object) => void) {
          listeners.set(id, listener);
          return () => listeners.delete(id);
        },
        async refetch() {
          await later();
          return { entries: structuredClone(kept.get(id)!.timeline) };
        },
        async append(item: Entry["item"]) {
          await later();
          kept.get(id)!.timeline.push({ item, timestamp: new Date().toISOString() });
        },
      },
      backgroundWork: { list: async () => running(kept.get(id)!.commands) },
      queue: {
        list: async () => ({ items: kept.get(id)!.queue }),
        subscribe(listener: (state: object) => void) {
          queues.set(id, () => listener({ items: kept.get(id)!.queue }));
          return () => queues.delete(id);
        },
      },
      async refresh() {
        await later();
        const { hidden, metadata, cwd, commands, heartbeats } = kept.get(id)!;
        const count = commands.length + heartbeats;
        const backgroundWork = { count, runningCount: commands.length };
        seen = hidden ? undefined : structuredClone(metadata);
        return hidden ? null : { agent: { cwd, metadata: seen, backgroundWork } };
      },
      async setMetadata(patch: Metadata) {
        await later();
        const session = kept.get(id)!;
        for (const [key, value] of Object.entries(patch))
          if (value === null) delete session.metadata[key];
          else session.metadata[key] = structuredClone(value);
        if (session.hidden) saveSession(session);
      },
    };
  };
  const list = async () => ({
    entries: [...kept.values()].map((agent) => ({
      agent,
      project: { projectKey: agent.project },
    })),
  });
  const workspaces = { ref: () => ({ refresh: async () => ({ status: workspace }) }) };
  return {
    paseo: { agents: { ref, list }, workspaces } as unknown as Paseo,
    metadata: (id: string) => kept.get(id)!.metadata,
    /** A row comes in the chat of a session. */
    say: (id: string, item: object) => listeners.get(id)?.({ event: { type: "timeline", item } }),
    /** The messages that wait in a session, from now on. */
    setQueue(id: string, items: unknown[]) {
      kept.get(id)!.queue = items;
      queues.get(id)?.();
    },
    /** The human's words, or what woke the session. */
    startTurn(id: string, type: "user_message" | "tool_call") {
      kept.get(id)!.timeline = [{ item: { type, text: "" }, timestamp: "" }];
    },
    waitsForQueue: (id: string) => queues.has(id),
    setCommands(id: string, ...commands: string[]) {
      kept.get(id)!.commands = commands;
    },
    /** The state of the only workspace, which Paseo works out from all that runs in it. */
    setWorkspace(status: string) {
      workspace = status;
    },
  };
}
