import { type PluginChatFooterItemProps, useAgent, usePaseo } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { PROGRESS, readProgress } from "../shared/progress";
import { unmarked } from "./blocks";
import { message } from "./comments";
import { dotColor, type Press, size, thin } from "./look";
import { stateOf } from "./state";

/** What the session waits for, at the end of the chat: the question, what is behind it, the answers. */
export function Question({ agentId, theme, layout }: PluginChatFooterItemProps) {
  const paseo = usePaseo();
  const ask = useAgent(agentId, (agent) =>
    stateOf(agent, false) === "needs" ? (readProgress(agent.metadata).ask ?? null) : null,
  );
  const running = useAgent(agentId, (agent) => agent.status === "running") ?? false;
  const [answered, setAnswered] = useState<string | null>(null);
  if (!ask || answered === ask.question) return null;
  const { colors } = theme;
  const { small, base } = size(theme);
  const behind = [
    ["Found", ask.found],
    ["Tried", ask.tried],
    ["My guess", ask.guessed],
  ].filter((line): line is [string, string] => Boolean(line[1]));
  const answer = async (label: string) => {
    setAnswered(ask.question);
    try {
      const ref = paseo.agents.ref(agentId);
      // In a running turn the question can be old: the answer goes with it.
      const words = running ? message("", [{ passage: ask.question, text: label }]) : label;
      await ref.send(words, { activeTurnBehavior: "steer" });
      await ref.refresh();
      const progress = readProgress(ref.metadata ?? {});
      if (progress.ask?.question === ask.question)
        await ref.setMetadata({ [PROGRESS]: { ...progress, ask: null } });
    } catch (error) {
      setAnswered(null);
      throw error;
    }
  };
  return (
    <View
      style={{
        marginTop: 16,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: thin(dotColor(theme, "needs"), 0.5),
        backgroundColor: colors.surface1,
        overflow: "hidden",
      }}
    >
      <View style={{ padding: 14, gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: dotColor(theme, "needs"),
            }}
          />
          <Text style={{ color: colors.foregroundMuted, fontSize: small, lineHeight: 16 }}>
            {running ? "Needs you, and goes on with the rest" : "Needs you"}
          </Text>
        </View>
        <Text
          selectable
          accessibilityRole="header"
          style={{
            color: colors.foreground,
            fontSize: base + 1,
            lineHeight: 22,
            fontWeight: "600",
          }}
        >
          {unmarked(ask.question)}
        </Text>
        {behind.length ? (
          <View style={{ gap: layout.compact ? 10 : 6 }}>
            {behind.map(([name, words]) => (
              <View
                key={name}
                style={{
                  flexDirection: layout.compact ? "column" : "row",
                  gap: layout.compact ? 0 : 12,
                }}
              >
                <Text
                  style={{
                    width: layout.compact ? undefined : 64,
                    color: colors.foregroundMuted,
                    fontSize: small,
                    lineHeight: 20,
                  }}
                >
                  {name}
                </Text>
                <Text
                  selectable
                  style={{
                    flex: layout.compact ? undefined : 1,
                    color: colors.foreground,
                    fontSize: base,
                    lineHeight: 20,
                  }}
                >
                  {unmarked(words)}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
      {ask.options?.map((option) => (
        <Pressable
          key={unmarked(option.label)}
          accessibilityRole="button"
          accessibilityLabel={`Answer: ${option.label}`}
          onPress={() => void answer(option.label)}
          style={({ hovered }: Press) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            paddingHorizontal: 14,
            paddingVertical: 10,
            borderTopWidth: 1,
            borderTopColor: colors.border,
            backgroundColor: hovered ? colors.surface2 : "transparent",
          })}
        >
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Text
                style={{
                  flexShrink: 1,
                  color: colors.foreground,
                  fontSize: base,
                  lineHeight: 20,
                  fontWeight: "500",
                }}
              >
                {unmarked(option.label)}
              </Text>
              {option.recommended ? (
                <Text style={{ color: colors.foregroundMuted, fontSize: small, lineHeight: 16 }}>
                  recommended
                </Text>
              ) : null}
            </View>
            <Text style={{ color: colors.foregroundMuted, fontSize: small + 1, lineHeight: 18 }}>
              {unmarked(option.effect)}
            </Text>
          </View>
          <Icon name="CornerDownLeft" size={14} color={colors.foregroundMuted} />
        </Pressable>
      ))}
    </View>
  );
}
