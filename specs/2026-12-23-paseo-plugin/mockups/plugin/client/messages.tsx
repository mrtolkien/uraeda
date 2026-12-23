import type {
  PluginComposerPillItemProps,
  PluginComposerPillPopoverProps,
  PluginTimelineItemProps,
} from "@getpaseo/plugin/client";
import { useAgent, usePaseo } from "@getpaseo/plugin/client";
import { ComposerPill, ScrollView } from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { AppState, Dimensions, Text, View } from "react-native";
import type { z } from "zod";
import { MESSAGES, type messageInput, readMessages, type UserMessage } from "../shared/messages";
import { unmarked } from "./blocks";
import { dotColor, size, thin, type Theme } from "./look";
import { Paragraphs } from "./reply";
import { age } from "./state";

/** How long a message is on screen before it counts as seen. */
const READ_AFTER = 1500;
/** The message box covers this much of the window's bottom. */
const COVERED = 160;

function useMessages(agentId: string) {
  const stored = useAgent(agentId, (agent) => agent.metadata[MESSAGES]);
  const messages = useMemo(() => readMessages({ [MESSAGES]: stored }), [stored]);
  const paseo = usePaseo();
  const markSeen = useCallback(
    (isSeen: (message: UserMessage) => boolean) => {
      const next = messages.map((message) =>
        isSeen(message) ? { ...message, seen: true } : message,
      );
      void paseo.agents.ref(agentId).setMetadata({ [MESSAGES]: next });
    },
    [agentId, messages, paseo],
  );
  return { messages, markSeen };
}

/** What the agent said to the user while it went on working: a card among its commands. */
export function MessageCard({
  item,
  theme,
  agentId,
  layout,
  timestamp,
}: PluginTimelineItemProps<z.output<typeof messageInput>>) {
  const { about, message } = item.data;
  const { messages, markSeen } = useMessages(agentId);
  const kept = messages.find((one) => one.message === message);
  const unseen = kept ? !kept.seen : false;
  const card = useRef<View>(null);
  useEffect(() => {
    if (!unseen) return;
    const timer = setInterval(() => {
      card.current?.measureInWindow((_x, top, _width, height) => {
        const shown =
          height > 0 && top + height > 0 && top < Dimensions.get("window").height - COVERED;
        if (shown && AppState.currentState === "active") markSeen((one) => one.message === message);
      });
    }, READ_AFTER);
    return () => clearInterval(timer);
  }, [markSeen, message, unseen]);
  return (
    <View
      ref={card}
      style={{
        marginVertical: 8,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: thin(dotColor(theme, "ready"), 0.5),
        backgroundColor: theme.colors.surface1,
        padding: 14,
        gap: 8,
      }}
    >
      <Head theme={theme} about={about} at={kept?.at ?? new Date(timestamp).toISOString()} />
      <Paragraphs text={message} ready theme={theme} agentId={agentId} compact={layout.compact} />
    </View>
  );
}

function Head({ theme, about, at }: { theme: Theme; about: string; at: string }) {
  const { small, base } = size(theme);
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <View
          style={{
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: dotColor(theme, "ready"),
          }}
        />
        <Text
          style={{ flex: 1, color: theme.colors.foregroundMuted, fontSize: small, lineHeight: 16 }}
        >
          For you
        </Text>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: small, lineHeight: 16 }}>
          {age(at, Date.now())}
        </Text>
      </View>
      <Text
        selectable
        accessibilityRole="header"
        style={{
          color: theme.colors.foreground,
          fontSize: base + 1,
          lineHeight: 22,
          fontWeight: "600",
        }}
      >
        {unmarked(about)}
      </Text>
    </View>
  );
}

/** Keeps the message in reach above the message box, however many commands ran since. */
export function MessagePill({ agentId, openPopover }: PluginComposerPillItemProps) {
  const { messages } = useMessages(agentId);
  if (!messages.length) return null;
  const fresh = messages.filter((message) => !message.seen).length;
  const label = fresh ? `${fresh} new for you` : `${messages.length} for you`;
  return (
    <ComposerPill
      icon="MessageSquareText"
      label={label}
      title={messages.map((message) => message.about).join(", ")}
      onPress={() => openPopover(Messages)}
    />
  );
}

function Messages({ agentId, theme, layout }: PluginComposerPillPopoverProps) {
  const { messages, markSeen } = useMessages(agentId);
  const unseen = messages.some((message) => !message.seen);
  useEffect(() => {
    if (unseen) markSeen(() => true);
  }, [markSeen, unseen]);
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, gap: 20 }}>
      {messages.toReversed().map((message) => (
        <View key={message.at} style={{ gap: 8 }}>
          <Head theme={theme} about={message.about} at={message.at} />
          <Paragraphs
            text={message.message}
            ready
            theme={theme}
            agentId={agentId}
            compact={layout.compact}
          />
        </View>
      ))}
    </ScrollView>
  );
}
