import type { usePaseo } from "@getpaseo/plugin/client";
import { isSettled } from "../shared/settled.ts";
import type { Metadata } from "../shared/stored.ts";

export type Paseo = Pick<ReturnType<typeof usePaseo>, "agents" | "terminals">;
export interface Owner {
  id: string;
  workspaceId?: string | undefined;
}

/** Something that goes on after the turn of its session: a command, or a terminal with what runs in it. */
export interface Running {
  id: string;
  kind: "command" | "terminal";
  name: string;
  /** The command's own words, when its name is not these. */
  command?: string;
  /** The session that started it, or the workspace of a terminal, which belongs to no session. */
  owner: string;
}

/** Paseo's own mark on a session that another one started. */
const PARENT = "paseo.parent-agent-id";
/** What Paseo keeps for a session, such as a schedule: no process runs for it. */
const KEPT_BY_PASEO = /^(heartbeat|daemon):/;

/**
 * Paseo refuses the list, and leaves the count out, of a session whose process has not said yet what
 * it runs: one opened again after its process ended, and with it all that it ran. That is nothing.
 */
async function commandsOf(paseo: Paseo, id: string) {
  const agent = paseo.agents.ref(id);
  try {
    return (await agent.backgroundWork.list()).filter((one) => !KEPT_BY_PASEO.test(one.id));
  } catch (error) {
    const now = (await agent.refresh().catch(() => null))?.agent;
    if (now && !now.backgroundWork) return [];
    throw error;
  }
}
const terminalsOf = async (paseo: Paseo, workspaceId: string) =>
  (await paseo.terminals.list({ workspaceId })).entries;

async function agentsOf(paseo: Paseo, workspaceId: string) {
  const { entries } = await paseo.agents.list({ filter: { workspaceId }, page: { limit: 200 } });
  return entries.map(({ agent }) => agent).filter((agent) => !agent.archivedAt);
}
type Agent = Awaited<ReturnType<typeof agentsOf>>[number];

/** The session itself, and the subagents under it whose turn is over: one that works needs its commands. */
function familyOf(id: string, agents: readonly Agent[]): string[] {
  const under = agents.filter(({ labels }) => labels?.[PARENT] === id);
  return [
    id,
    ...under.flatMap((agent) => (agent.status === "running" ? [] : familyOf(agent.id, agents))),
  ];
}

/** Every session of the workspace is one of these, or was settled before: nobody needs its terminals. */
function isLast(ids: ReadonlySet<string>, agents: readonly Agent[]) {
  const sessions = agents.filter(({ background, labels }) => !background && !labels?.[PARENT]);
  // A list without the session itself is not the whole of it.
  return (
    sessions.some(({ id }) => ids.has(id)) &&
    sessions.every(
      ({ id, status, metadata }) => ids.has(id) || isSettled({ status, metadata: metadata ?? {} }),
    )
  );
}

/** What the sessions leave running, with the terminals of a workspace that has no other session to go on with. */
export async function leftBy(paseo: Paseo, sessions: readonly Owner[]): Promise<Running[]> {
  const ids = new Set(sessions.map(({ id }) => id));
  const workspaces = [...new Set(sessions.flatMap(({ workspaceId }) => workspaceId ?? []))];
  const lists = await Promise.all(
    workspaces.map(async (id) => ({ id, agents: await agentsOf(paseo, id) })),
  );
  const all = lists.flatMap(({ agents }) => agents);
  const family = [...new Set([...ids].flatMap((id) => familyOf(id, all)))];
  const [commands, terminals] = await Promise.all([
    Promise.all(
      family.map(async (owner) =>
        (await commandsOf(paseo, owner)).map(({ id, description, command, kind }): Running => {
          const name = description || command || kind;
          const words = command && command !== name ? { command } : {};
          return { id, kind: "command", name, ...words, owner };
        }),
      ),
    ),
    Promise.all(
      lists
        .filter(({ agents }) => isLast(ids, agents))
        .map(async ({ id: owner }) =>
          (await terminalsOf(paseo, owner)).map(({ id, name }): Running => ({
            id,
            kind: "terminal",
            name,
            owner,
          })),
        ),
    ),
  ]);
  return [...commands.flat(), ...terminals.flat()];
}

/** Whether it is still there. A command that ended by itself meanwhile is as good as stopped. */
const remains = async (paseo: Paseo, { id, kind, owner }: Running) =>
  (await (kind === "command" ? commandsOf : terminalsOf)(paseo, owner)).some(
    (one) => one.id === id,
  );

async function stop(paseo: Paseo, one: Running) {
  if (one.kind === "terminal") return await paseo.terminals.ref(one.id).kill();
  // Read again: the leave to stop it changes when Paseo starts its agent again.
  const item = (await commandsOf(paseo, one.owner)).find(({ id }) => id === one.id);
  if (item) await paseo.agents.ref(one.owner).backgroundWork.stop(item);
}

/** Stops these alone, and gives back those that still run. */
export async function stopAll(paseo: Paseo, running: readonly Running[]): Promise<Running[]> {
  const left = await Promise.all(
    running.map(async (one) => {
      try {
        await stop(paseo, one);
        return [];
      } catch (error) {
        console.warn(`${one.name} did not stop`, error);
        return (await remains(paseo, one).catch(() => true)) ? [one] : [];
      }
    }),
  );
  return left.flat();
}

/** The sessions as they are now: a turn can start while the human reads the question. */
export async function readAgain<T extends Owner & { status: string; metadata: Metadata }>(
  paseo: Paseo,
  sessions: readonly T[],
): Promise<T[]> {
  return await Promise.all(
    sessions.map(async (one) => {
      const agent = (
        await paseo.agents
          .ref(one.id)
          .refresh()
          .catch(() => null)
      )?.agent;
      return agent ? { ...one, status: agent.status, metadata: agent.metadata ?? {} } : one;
    }),
  );
}
