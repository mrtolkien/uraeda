import type { PluginSidebarViewProps, WorkspaceRef } from "@getpaseo/plugin/client";
import { useHosts, usePaseo } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { readProgress } from "../shared/progress.ts";
import { unmarked } from "./blocks.ts";
import { type Press, size, thin } from "./look.ts";
import { Smooth } from "./smooth.tsx";
import { age } from "./state.ts";

const STEP = 8;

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

const pressed = ({ theme }: PluginSidebarViewProps, { hovered }: Press, on = false) => ({
  borderRadius: 8,
  marginHorizontal: 6,
  backgroundColor: on
    ? thin(theme.colors.foreground, 0.09)
    : hovered
      ? thin(theme.colors.foreground, 0.05)
      : "transparent",
});
function lineOf({ theme, layout: { compact } }: PluginSidebarViewProps) {
  const { small, base } = size(theme);
  const color = theme.colors.foregroundMuted;
  return {
    muted: { fontSize: small + (compact ? 1 : 0), lineHeight: compact ? 18 : 16, color },
    title: { fontSize: base - 1 + (compact ? 2 : 0), lineHeight: 20, color },
  };
}

/** What is done with, folded at the foot of the list. Paseo's own page then offers to unarchive. */
export function Archived({ view, active }: { view: PluginSidebarViewProps; active: number }) {
  const [host] = useHosts();
  const [open, setOpen] = useState(false);
  const [most, setMost] = useState(STEP);
  const { colors } = view.theme;
  const { data, error, isPending } = useArchived(open, active);
  const compact = view.layout.compact;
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
      <Pressable
        accessibilityRole="button"
        aria-expanded={open}
        accessibilityLabel="Archived sessions"
        onPress={() => setOpen(!open)}
        style={(state: Press) => ({
          ...pressed(view, state),
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          paddingHorizontal: 6,
          minHeight: compact ? 44 : 30,
        })}
      >
        <Icon name="Archive" size={14} color={colors.foregroundMuted} />
        <Text style={{ ...muted, flex: 1 }}>Archived</Text>
        <Icon
          name={open ? "ChevronDown" : "ChevronRight"}
          size={14}
          color={colors.foregroundMuted}
        />
      </Pressable>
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
                  view={view}
                  on={view.active.workspace?.key === keyOf(item.id)}
                  press={() => openIt(item.id)}
                />
              ))
          : null}
        {open && data && data.length > most ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setMost(most + STEP * 2)}
            style={(state: Press) => ({
              ...pressed(view, state),
              paddingLeft: 28,
              paddingVertical: compact ? 12 : 7,
            })}
          >
            <Text style={muted}>{`Show more, ${data.length - most} left`}</Text>
          </Pressable>
        ) : null}
      </Smooth>
    </View>
  );
}

function Line({
  item,
  view,
  on,
  press,
}: {
  item: { title: string; project: string; at: string };
  view: PluginSidebarViewProps;
  on: boolean;
  press(): void;
}) {
  const { muted, title } = lineOf(view);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${item.title}, archived`}
      onPress={press}
      aria-selected={on}
      style={(state: Press) => ({
        ...pressed(view, state, on),
        paddingVertical: view.layout.compact ? 8 : 5,
        paddingLeft: 28,
        paddingRight: 8,
      })}
    >
      <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
        <Text numberOfLines={1} style={{ ...title, flex: 1 }}>
          {unmarked(item.title)}
        </Text>
        <Text style={muted}>{age(item.at, Date.now())}</Text>
      </View>
      <Text numberOfLines={1} style={{ ...muted, opacity: 0.75 }}>
        {item.project}
      </Text>
    </Pressable>
  );
}
