import type { Paseo } from "../server/store.ts";

type Metadata = Record<string, unknown>;
interface Session {
  id: string;
  updatedAt: string;
  metadata: Metadata;
  cwd: string;
  status: string;
  project: string;
}
const UPDATED = "2026-12-01T10:00:00Z";
const later = () => new Promise((resolve) => setImmediate(resolve));

/** Paseo's client, in memory: it keeps the metadata of sessions, and each call takes a moment. */
export function fakePaseo(...sessions: (Partial<Session> & { id: string })[]) {
  const kept = new Map<string, Session>(
    sessions.map((one) => [
      one.id,
      { updatedAt: UPDATED, metadata: {}, cwd: "/", status: "idle", project: "todo", ...one },
    ]),
  );
  const listeners = new Map<string, (event: object) => void>();
  let workspace = "running";
  const ref = (id: string) => {
    let seen: Metadata | undefined;
    return {
      get metadata() {
        return seen;
      },
      current: () => kept.get(id),
      timeline: {
        subscribe(listener: (event: object) => void) {
          listeners.set(id, listener);
          return () => listeners.delete(id);
        },
      },
      async refresh() {
        await later();
        seen = structuredClone(kept.get(id)!.metadata);
      },
      async setMetadata(patch: Metadata) {
        await later();
        const session = kept.get(id)!;
        for (const [key, value] of Object.entries(patch))
          if (value === null) delete session.metadata[key];
          else session.metadata[key] = structuredClone(value);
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
    /** The state of the only workspace, which Paseo works out from all that runs in it. */
    setWorkspace(status: string) {
      workspace = status;
    },
  };
}
