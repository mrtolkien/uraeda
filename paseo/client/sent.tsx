import type { PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { Fragment } from "react";
import { Text, View } from "react-native";
import type { z } from "zod";
import type { sentSchema } from "../shared/comment.ts";
import { plain } from "./blocks.ts";
import { useComments } from "./comments.ts";
import { paseoShows } from "./leaving.ts";
import { size, type Theme, thin } from "./look.ts";
import { followsPage } from "./web.ts";

/** A page hides the chips of a sent message: its comments show whole, as they do once it is loaded again. */
const inChips = (id: string) => !followsPage && paseoShows(id);

type Said = z.output<typeof sentSchema>;

export const SentComments = ({ item, theme }: PluginTimelineItemProps<Said>) =>
  item.data.ids?.some(inChips) ? null : <Message {...item.data} theme={theme} />;

/** The messages with comments and no words that followed a reply: Paseo's app leaves them out. */
export function SentAfter({
  reply,
  agentId,
  theme,
}: {
  reply: string;
  agentId: string;
  theme: Theme;
}) {
  const { comments } = useComments(agentId);
  const alone = comments.filter(({ id, after }) => after === reply && !inChips(id));
  return [...new Set(alone.map(({ sentAt }) => sentAt))].map((sentAt) => (
    <Fragment key={sentAt}>
      <View style={{ height: 28 }} />
      <Message
        typed=""
        comments={alone.filter((comment) => comment.sentAt === sentAt)}
        theme={theme}
      />
    </Fragment>
  ));
}

/** A sent message with comments, short: each passage in one line, and the words about it. */
function Message({ typed, comments, theme }: Said & { theme: Theme }) {
  const { colors } = theme;
  const { small, content } = size(theme);
  if (!typed && comments.length === 0) return null;
  return (
    <View
      style={{
        alignSelf: "flex-end",
        maxWidth: "85%",
        borderRadius: 16,
        borderTopRightRadius: 2,
        backgroundColor: thin(colors.foreground, 0.115),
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
