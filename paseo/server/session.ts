import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { AgentToolContext } from "@getpaseo/plugin/server";
import type { Metadata } from "../shared/stored.ts";
import { paseoHome } from "./home.ts";

export interface Session {
  cwd: string;
  metadata: Metadata;
}

/** What Paseo keeps of a session on the disk. It is written before Paseo answers a change. */
async function storedSession(agentId: string): Promise<Session | null> {
  if (!/^[\w-]+$/.test(agentId)) return null;
  const agents = join(paseoHome(), "agents");
  for (const folder of await readdir(agents).catch(() => [])) {
    const text = await readFile(join(agents, folder, `${agentId}.json`), "utf8").catch(() => null);
    if (text === null) continue;
    const { cwd, metadata } = JSON.parse(text) as Partial<Session>;
    return { cwd: cwd ?? "/", metadata: metadata ?? {} };
  }
  return null;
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
    ? { cwd: agent.cwd, metadata: agent.metadata ?? {} }
    : await storedSession(agentId);
  // Never an empty one in its place: the next change would write over all that it has.
  if (!session) throw new Error(`Paseo has no session ${agentId}.`);
  return session;
}
