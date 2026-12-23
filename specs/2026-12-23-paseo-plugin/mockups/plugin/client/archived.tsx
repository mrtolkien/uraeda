import type { PluginSidebarViewProps, WorkspaceRef } from "@getpaseo/plugin/client";
import { useHosts, usePaseo } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { readProgress } from "../shared/progress";
import { unmarked } from "./blocks";
import { type Press, size, thin } from "./look";
import { Smooth } from "./smooth";
import { age } from "./state";

const STEP = 8;

/** What is done with, folded at the foot of the list. Paseo's own page then offers to unarchive. */
export function Archived({ view, active }: { view: PluginSidebarViewProps; active: number }) {
  const paseo = usePaseo();
  const [host] = useHosts();
  const [open, setOpen] = useState(false);
  const [most, setMost] = useState(STEP);
  const { colors } = view.theme;
  const { small, base } = size(view.theme);
  const { data, error, isPending } = useQuery({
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
  const compact = view.layout.compact;
  const line = { fontSize: small + (compact ? 1 : 0), lineHeight: compact ? 18 : 16 };
  const muted = { ...line, color: colors.foregroundMuted };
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
  const press = ({ hovered }: Press, opened = false) => ({
    borderRadius: 8,
    marginHorizontal: 6,
    backgroundColor: opened
      ? thin(colors.foreground, 0.09)
      : hovered
        ? thin(colors.foreground, 0.05)
        : "transparent",
  });
  return (
    <View style={{ paddingTop: 4 }}>
      <Pressable
        accessibilityRole="button"
        aria-expanded={open}
        accessibilityLabel="Archived sessions"
        onPress={() => setOpen(!open)}
        style={(state: Press) => ({
          ...press(state),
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
          ? data?.slice(0, most).map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={`${item.title}, archived`}
                onPress={() => openIt(item.id)}
                aria-selected={view.active.workspace?.key === keyOf(item.id)}
                style={(state: Press) => ({
                  ...press(state, view.active.workspace?.key === keyOf(item.id)),
                  paddingVertical: compact ? 8 : 5,
                  paddingLeft: 28,
                  paddingRight: 8,
                })}
              >
                <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
                  <Text
                    numberOfLines={1}
                    style={{
                      flex: 1,
                      color: colors.foregroundMuted,
                      fontSize: base - 1 + (compact ? 2 : 0),
                      lineHeight: 20,
                    }}
                  >
                    {unmarked(item.title)}
                  </Text>
                  <Text style={muted}>{age(item.at, Date.now())}</Text>
                </View>
                <Text numberOfLines={1} style={{ ...muted, opacity: 0.75 }}>
                  {item.project}
                </Text>
              </Pressable>
            ))
          : null}
        {open && data && data.length > most ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setMost(most + STEP * 2)}
            style={(state: Press) => ({
              ...press(state),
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
