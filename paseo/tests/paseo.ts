import type { Paseo } from "../server/store.ts";

type Metadata = Record<string, unknown>;
interface Session {
  id: string;
  updatedAt: string;
  metadata: Metadata;
}
const later = () => new Promise((resolve) => setImmediate(resolve));

/** Paseo's client, in memory: it keeps the metadata of sessions, and each call takes a moment. */
export function fakePaseo(...sessions: (Partial<Session> & { id: string })[]) {
  const kept = new Map<string, Session>(
    sessions.map((one) => [one.id, { updatedAt: "2026-12-01T10:00:00Z", metadata: {}, ...one }]),
  );
  const ref = (id: string) => {
    let seen: Metadata | undefined;
    return {
      get metadata() {
        return seen;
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
  const list = async () => ({ entries: [...kept.values()].map((agent) => ({ agent })) });
  return {
    paseo: { agents: { ref, list } } as unknown as Paseo,
    metadata: (id: string) => kept.get(id)!.metadata,
  };
}
