import {
  type PluginAgentPanelProps,
  useAgent,
  usePaseo,
  useWorkspaceLayout,
} from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Linking, Pressable, Text, View } from "react-native";
import { readItems } from "../shared/inbox.ts";
import { Heading } from "./heading.tsx";
import { accentInk, type Press, thin, type } from "./look.ts";
import { Smooth } from "./smooth.tsx";
import { mermaidIn } from "./diagram.tsx";
import { blocks, plain } from "./blocks.ts";

interface Kept {
  kind: "file" | "link" | "diagram";
  /** The path, the address, or the source. */
  target: string;
  name: string;
  /** What helps to tell it from the others. */
  note: string;
}

const LINK = /https?:\/\/[^\s)<>\]"'`]+/g;
const FILE = /`((?:[\w@.~-]+\/)+[\w@.-]+\.[a-z]\w{0,7})(?::\d+)?`/gi;
const SHOWN = 5;

/** What introduces a diagram: "This is what one edit does:" names it, not what comes before. */
const lastSentence = (text: string) =>
  text
    .replace(/[:.]\s*$/, "")
    .split(/(?<=[.!?])\s+/)
    .at(-1) ?? "";

/** The files, links and diagrams that the replies name, the latest first, each once. */
function keptIn(texts: readonly string[]): Kept[] {
  const found = new Map<string, Kept>();
  for (const text of texts) {
    let before = "";
    for (const part of blocks(text)) {
      const source = mermaidIn(part.text);
      if (source) {
        found.set(source, {
          kind: "diagram",
          target: source,
          name: lastSentence(before) || "Diagram",
          note: "",
        });
      }
      before = plain(part.text);
    }
    for (const [address] of text.matchAll(LINK)) {
      const target = address.replace(/[.,;:]+$/, "");
      const { hostname, pathname } = new URL(target);
      const pull = /^\/[\w.-]+\/([\w.-]+)\/(?:pull|issues)\/(\d+)/.exec(pathname);
      found.set(target, {
        kind: "link",
        target,
        name: pull ? `${pull[1]} #${pull[2]}` : hostname + pathname.replace(/\/$/, ""),
        note: pull ? hostname : "",
      });
    }
    for (const [, path = ""] of text.matchAll(FILE)) {
      const cut = path.lastIndexOf("/");
      found.set(path, {
        kind: "file",
        target: path,
        name: path.slice(cut + 1),
        note: path.slice(0, cut),
      });
    }
  }
  return [...found.values()].reverse();
}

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
      return entries.flatMap(({ item }) => (item.type === "assistant_message" ? [item.text] : []));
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
    else if (navigation?.openBrowser) navigation.openBrowser({ url: target, workspaceId });
    else void Linking.openURL(target);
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
