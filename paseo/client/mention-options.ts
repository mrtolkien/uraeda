import { useAgents, useWorkspaces } from "@getpaseo/plugin/client";
import { useMemo } from "react";
import { labelled, type Target } from "../shared/mention.ts";
import { isSettled, settledAt } from "../shared/settled.ts";
import { useAsks } from "./asks.ts";
import { isShown, linesOf, rankOf, type State } from "./state.ts";

export interface Option extends Target {
  label: string;
  state: State;
}

type Session = Omit<Option, "label" | "project" | "branch" | "path"> & {
  cwd: string;
  settledAt: string;
};
interface Place {
  id: string;
  name: string;
  project: string | null;
  branch: string | null;
  path: string;
  createdAt: string;
}

/** Paseo gives a plugin its lists as names alone: what a row needs is told through their groups. */
const told = <T>(groups: readonly { key: unknown }[]) =>
  groups.map(({ key }) => JSON.parse(String(key)) as T);

/** Those that are not settled first, and in each part those of the same project, as the sidebar has them. */
const order = (project: string | null) => (a: Option & Session, b: Option & Session) =>
  Number(a.settled) - Number(b.settled) ||
  Number(a.project !== project) - Number(b.project !== project) ||
  (a.settled
    ? b.settledAt.localeCompare(a.settledAt)
    : rankOf(a.state) - rankOf(b.state) || Date.parse(b.createdAt) - Date.parse(a.createdAt));

/** Every workspace of the host that a message can name, but its own. */
export function useOptions(
  { hostId, here }: { hostId: string; here: string | null },
  taken: ReadonlyMap<string, string>,
): Option[] {
  const asks = useAsks();
  const sessions = useAgents({
    where: (agent) => isShown(agent) && agent.hostId === hostId && agent.workspaceId !== here,
    groupBy: (agent) => {
      const { title, state } = linesOf(agent, asks(agent));
      return JSON.stringify({
        title,
        state,
        workspaceId: agent.workspaceId,
        agentId: agent.id,
        status: agent.status,
        settled: isSettled(agent),
        settledAt: settledAt(agent.metadata),
        createdAt: agent.createdAt,
        cwd: agent.cwd,
      } satisfies Session);
    },
  });
  const workspaces = useWorkspaces({
    where: (workspace) => workspace.hostId === hostId && !workspace.background,
    groupBy: (workspace) =>
      JSON.stringify({
        id: workspace.id,
        name: workspace.title ?? workspace.name,
        project: workspace.projectDisplayName,
        branch: workspace.branch,
        path: workspace.directory,
        createdAt: workspace.createdAt ?? "",
      } satisfies Place),
  });
  return useMemo(() => {
    const places = new Map(told<Place>(workspaces).map((place) => [place.id, place]));
    const own = here ? (places.get(here)?.project ?? null) : null;
    const known = told<Session>(sessions).map((session) => {
      const { project = null, branch = null, path } = places.get(session.workspaceId) ?? {};
      return { ...session, project, branch, path: path ?? session.cwd };
    });
    const used = new Set(known.map(({ workspaceId }) => workspaceId));
    const bare = [...places.values()]
      .filter(({ id }) => id !== here && !used.has(id))
      .map(({ id, name, ...place }) => ({
        ...place,
        title: name,
        workspaceId: id,
        agentId: null,
        status: "idle",
        state: "quiet" as const,
        settled: false,
        settledAt: "",
        cwd: place.path,
      }));
    return labelled([...known, ...bare], taken).sort(order(own));
  }, [here, sessions, taken, workspaces]);
}
