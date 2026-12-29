import {
  type PluginAgentPanelProps,
  useAgent,
  usePaseo,
  useWorkspaceLayout,
} from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { FINAL_TOOL, finalInput } from "../shared/final.ts";
import { readItems } from "../shared/inbox.ts";
import { Heading } from "./heading.tsx";
import { accentInk, type Press, thin, type } from "./look.ts";
import { Smooth } from "./smooth.tsx";
import { openAddress } from "./links.ts";
import { type Kept, keptIn } from "./named.ts";

const SHOWN = 5;
const ICONS = { file: "FileText", link: "Link2", diagram: "Workflow" };

/** What the session made and named, in reach without scrolling the chat. */
export function Library({
  agentId,
  workspaceId,
  navigation,
  theme,
  compact,
}: Pick<PluginAgentPanelProps, "workspaceId" | "navigation" | "theme"> & {
  agentId: string;
  compact: boolean;
}) {
  const paseo = usePaseo();
  const layout = useWorkspaceLayout(workspaceId);
  const inbox = useAgent(agentId, (agent) => agent.metadata["uraeda.inbox"]);
  const at = useAgent(agentId, (agent) => `${agent.status} ${agent.lastActivityAt.slice(0, 16)}`);
  const [all, setAll] = useState(false);
  const { data: said } = useQuery({
    queryKey: ["replies", agentId, at],
    placeholderData: (last) => last,
    queryFn: async () => {
      const { entries } = await paseo.agents
        .ref(agentId)
        .timeline.refetch({ direction: "tail", limit: 400 });
      return entries.flatMap(({ item }) => {
        if (item.type === "assistant_message") return [item.text];
        if (item.type !== "tool_call" || !item.name.endsWith(FINAL_TOOL)) return [];
        if (item.status !== "completed" || item.detail.type !== "unknown") return [];
        const { data } = finalInput.safeParse(item.detail.input);
        if (!data) return [];
        const { lead = "", result = "", missing = [] } = data;
        return [[lead, result, ...missing].join("\n\n")];
      });
    },
  });
  const messages = readItems({ "uraeda.inbox": inbox }).map((item) =>
    item.kind === "message" ? item.message : item.context,
  );
  const kept = keptIn([...messages, ...(said ?? [])]);
  if (!kept.length) return null;
  const { colors } = theme;
  const look = type(theme);
  const beside = { placement: { type: "beside" } } as const;
  const open = ({ kind, target }: Kept) => {
    if (kind === "file") layout.open({ panelId: "paseo/file", params: { path: target } }, beside);
    else if (kind === "diagram")
      layout.open({ panelId: "diagram", params: { source: target } }, beside);
    else openAddress(target, { navigation, workspaceId });
  };
  return (
    <View style={{ gap: 6 }}>
      <Heading icon="Library" title="Files and links" theme={theme} />
      <Smooth>
        {(all ? kept : kept.slice(0, SHOWN)).map((item) => (
          <Pressable
            key={item.target}
            accessibilityRole="button"
            accessibilityLabel={`Open ${item.name}`}
            onPress={() => open(item)}
            style={({ hovered }: Press) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              minHeight: compact ? 44 : 30,
              paddingHorizontal: 8,
              borderRadius: 7,
              backgroundColor: hovered ? thin(colors.foreground, 0.05) : "transparent",
            })}
          >
            <View style={{ width: 14, flexShrink: 0 }}>
              <Icon name={ICONS[item.kind]} size={14} color={accentInk(theme)} />
            </View>
            <Text numberOfLines={1} style={{ ...look.body, flexShrink: 1 }}>
              {item.name}
            </Text>
            {item.note ? (
              <Text numberOfLines={1} style={{ ...look.fact, flex: 1 }}>
                {item.note}
              </Text>
            ) : null}
          </Pressable>
        ))}
        {kept.length > SHOWN ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setAll(!all)}
            style={{
              minHeight: compact ? 44 : 30,
              justifyContent: "center",
              paddingHorizontal: 30,
            }}
          >
            <Text style={look.meta}>{all ? "Show fewer" : `Show ${kept.length - SHOWN} more`}</Text>
          </Pressable>
        ) : null}
      </Smooth>
    </View>
  );
}
