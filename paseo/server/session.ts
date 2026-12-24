import { readdir, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import type { AgentToolContext } from "@getpaseo/plugin/server";
import type { Metadata } from "../shared/stored.ts";
import { paseoHome } from "./home.ts";

export interface Session {
  cwd: string;
  metadata: Metadata;
  /** The commands that it left running, counted as Paseo does for a view: without its schedules. */
  running: number;
}

/** What Paseo keeps of a session on the disk. It is written before Paseo answers a change. */
async function storedSession(agentId: string): Promise<Session | null> {
  if (!/^[\w-]+$/.test(agentId)) return null;
  const agents = join(paseoHome(), "agents");
  for (const folder of await readdir(agents).catch(() => [])) {
    const text = await readFile(join(agents, folder, `${agentId}.json`), "utf8").catch(() => null);
    if (text === null) continue;
    const { cwd, metadata } = JSON.parse(text) as Partial<Session>;
    return { cwd: cwd ?? "/", metadata: metadata ?? {}, running: 0 };
  }
  return null;
}

/** What Paseo keeps of a session, as much as the plugin reads of it. */
export interface Stored {
  workspaceId?: string;
  archivedAt?: string | null;
  internal?: boolean;
  labels?: Record<string, string>;
  lastStatus?: string;
  title?: string | null;
  metadata?: Metadata;
}

/**
 * The sessions of a workspace without a project, which Paseo does not list to a plugin. Paseo names
 * the folder of their records after the folder that they work in.
 */
export async function storedSessionsOf(workspace: { id: string; cwd: string }): Promise<Stored[]> {
  const agents = join(paseoHome(), "agents");
  const own = (await readdir(agents).catch(() => [])).filter((folder) =>
    folder.endsWith(basename(workspace.cwd)),
  );
  const found: Stored[] = [];
  for (const folder of own)
    for (const name of await readdir(join(agents, folder)).catch(() => [])) {
      if (!name.endsWith(".json")) continue;
      const text = await readFile(join(agents, folder, name), "utf8").catch(() => null);
      const session = text === null ? null : (JSON.parse(text) as Stored);
      if (session?.workspaceId === workspace.id) found.push(session);
    }
  return found;
}

/**
 * A session as it is now. Paseo 0.22 takes the changes of a plugin to a session without a project,
 * but answers that there is no such session when the plugin reads it: the disk has it.
 */
export async function sessionOf(
  paseo: AgentToolContext["paseo"],
  agentId: string,
): Promise<Session> {
  const agent = (await paseo.agents.ref(agentId).refresh())?.agent;
  const session = agent
    ? {
        cwd: agent.cwd,
        metadata: agent.metadata ?? {},
        running: agent.backgroundWork?.runningCount ?? agent.backgroundWork?.count ?? 0,
      }
    : await storedSession(agentId);
  // Never an empty one in its place: the next change would write over all that it has.
  if (!session) throw new Error(`Paseo has no session ${agentId}.`);
  return session;
}
