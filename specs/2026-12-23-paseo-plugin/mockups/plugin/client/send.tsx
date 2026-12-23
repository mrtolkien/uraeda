import type { PluginComposerPillItemProps, PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { useComposers, usePaseo } from "@getpaseo/plugin/client";
import { ComposerPill } from "@getpaseo/plugin/client/ui";
import { Text, View } from "react-native";
import type { z } from "zod";
import { plain } from "./blocks";
import {
  message,
  type sentSchema,
  setDraft,
  useComments,
  useDrafts,
  waitingWith,
} from "./comments";
import { isDark, size, thin } from "./look";

/** Sends every comment that waits, after the words typed in the message box, as one message. */
export function SendPill({ agentId }: PluginComposerPillItemProps) {
  const paseo = usePaseo();
  const { comments, write } = useComments(agentId);
  const [composer] = useComposers({ agentId });
  const drafts = useDrafts();
  const waiting = waitingWith(agentId, comments, drafts);
  if (!waiting.length) return null;
  // It joins the running turn, which can last for days, and never stops it.
  const send = async () => {
    const typed = composer?.prompt ?? "";
    await paseo.agents.ref(agentId).send(message(typed, waiting), { activeTurnBehavior: "steer" });
    if (typed) composer?.setPrompt("");
    const ids = new Set(waiting.map((comment) => comment.id));
    const sentAt = new Date().toISOString();
    for (const draft of drafts) if (draft.agentId === agentId && draft.open) setDraft(draft, null);
    await write((list) => [
      ...list.filter((comment) => !ids.has(comment.id)),
      ...waiting.map((comment) => ({ ...comment, sentAt })),
    ]);
  };
  return (
    <ComposerPill
      icon="Send"
      label={waiting.length === 1 ? "Send 1 comment" : `Send ${waiting.length} comments`}
      title="Send the comments, with what the message box holds"
      onPress={send}
    />
  );
}

/** A sent message with comments, short: each passage in one line, and the words about it. */
export function SentComments({
  item,
  theme,
}: PluginTimelineItemProps<z.output<typeof sentSchema>>) {
  const { colors } = theme;
  const { small, content } = size(theme);
  const { typed, comments } = item.data;
  return (
    <View
      style={{
        alignSelf: "flex-end",
        maxWidth: "85%",
        borderRadius: 16,
        borderTopRightRadius: 2,
        backgroundColor: thin(colors.foreground, isDark(theme) ? 0.17 : 0.08),
        paddingHorizontal: 16,
        paddingVertical: 14,
        gap: 14,
      }}
    >
      {typed ? (
        <Text selectable style={{ color: colors.foreground, fontSize: content, lineHeight: 22 }}>
          {typed}
        </Text>
      ) : null}
      {comments.map((comment, index) => (
        <View key={index} style={{ gap: 3 }}>
          <Text
            numberOfLines={1}
            style={{
              color: colors.foregroundMuted,
              fontSize: small,
              lineHeight: 16,
              paddingLeft: 8,
              borderLeftWidth: 2,
              borderLeftColor: thin(colors.foreground, 0.25),
            }}
          >
            {plain(comment.passage)}
          </Text>
          <Text selectable style={{ color: colors.foreground, fontSize: content, lineHeight: 22 }}>
            {comment.text}
          </Text>
        </View>
      ))}
    </View>
  );
}
