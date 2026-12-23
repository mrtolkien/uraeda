import type { PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { Text, View } from "react-native";
import type { z } from "zod";
import type { sentSchema } from "../shared/comment.ts";
import { plain } from "./blocks.ts";
import { size, thin } from "./look.ts";

/** A sent message with comments, short: each passage in one line, and the words about it. */
export function SentComments({
  item,
  theme,
}: PluginTimelineItemProps<z.output<typeof sentSchema>>) {
  const { colors } = theme;
  const { small, content } = size(theme);
  const { typed, comments } = item.data;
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
