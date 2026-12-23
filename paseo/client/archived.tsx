import type { PluginSidebarViewProps, WorkspaceRef } from "@getpaseo/plugin/client";
import { useHosts, usePaseo } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Text, View } from "react-native";
import { readProgress } from "../shared/progress.ts";
import { Fold, Line, lineOf, More, STEP } from "./lines.tsx";
import { Smooth } from "./smooth.tsx";

/** The last hundred archived sessions, one for each workspace, the newest first. */
function useArchived(open: boolean, active: number) {
  const paseo = usePaseo();
  return useQuery({
    // An archive or a restore changes the number of active workspaces: the list is then read again.
    queryKey: ["archived", active],
    enabled: open,
    placeholderData: (last) => last,
    queryFn: async () => {
      const { entries } = await paseo.agents.list({
        filter: { archivedOnly: true, includeArchived: true, excludeSubagents: true },
        sort: [{ key: "updated_at", direction: "desc" }],
        page: { limit: 100 },
      });
      const seen = new Set<string>();
      return entries
        .flatMap(({ agent, project }) => {
          if (!agent.archivedAt || !agent.workspaceId || seen.has(agent.workspaceId)) return [];
          seen.add(agent.workspaceId);
          return {
            id: agent.workspaceId,
            title: readProgress(agent.metadata ?? {}).title ?? agent.title ?? "Session",
            project: project?.projectName ?? "",
            at: agent.archivedAt,
          };
        })
        .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    },
  });
}

/** What is done with, under the settled ones. Paseo's own page then offers to unarchive. */
export function Archived({ view, active }: { view: PluginSidebarViewProps; active: number }) {
  const [host] = useHosts();
  const [open, setOpen] = useState(false);
  const [most, setMost] = useState(STEP);
  const { data, error, isPending } = useArchived(open, active);
  const { muted } = lineOf(view);
  const keyOf = (id: string) => JSON.stringify([host?.serverId, id]);
  const openIt = (id: string) => {
    if (!host) return;
    const ref: WorkspaceRef = {
      kind: "workspace",
      hostId: host.serverId,
      id,
      key: keyOf(id),
    };
    view.navigation.openWorkspace(ref);
  };
  return (
    <View style={{ paddingTop: 4 }}>
      <Fold view={view} icon="Archive" title="Archived" open={open} press={() => setOpen(!open)} />
      <Smooth>
        {open && error ? (
          <Text style={{ ...muted, padding: 12 }}>The archive cannot be read: {error.message}</Text>
        ) : null}
        {open && !error && !isPending && !data?.length ? (
          <Text style={{ ...muted, padding: 12 }}>Nothing is archived.</Text>
        ) : null}
        {open
          ? data
              ?.slice(0, most)
              .map((item) => (
                <Line
                  key={item.id}
                  item={item}
                  word="archived"
                  view={view}
                  on={view.active.workspace?.key === keyOf(item.id)}
                  press={() => openIt(item.id)}
                />
              ))
          : null}
        {open && data && data.length > most ? (
          <More view={view} left={data.length - most} press={() => setMost(most + STEP * 2)} />
        ) : null}
      </Smooth>
    </View>
  );
}
