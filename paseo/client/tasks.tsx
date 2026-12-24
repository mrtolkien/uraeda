import { Icon } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { inkColor, type Press, thin, type Theme, type } from "./look.ts";
import { Marks } from "./marks.tsx";
import { Smooth } from "./smooth.tsx";

/** How many of the tasks to come are shown: the rest is a count. */
const AHEAD = 3;
const NUMBER = 18;

/** The task being built and the next ones. What is finished, and what is far, is folded to a count. */
export function Tasks({
  tasks,
  done,
  theme,
}: {
  tasks: readonly string[];
  done: number;
  theme: Theme;
}) {
  const [past, setPast] = useState(false);
  const [far, setFar] = useState(false);
  const look = type(theme);
  const end = done + 1 + AHEAD;
  // One more row is shorter than a line that counts it.
  const last = far || tasks.length <= end + 1 ? tasks.length : end;
  return (
    <Smooth>
      {done > 0 ? (
        <Fold
          open={past}
          press={() => setPast(!past)}
          words={
            done === tasks.length ? `All ${done} tasks done` : `${done} of ${tasks.length} done`
          }
          theme={theme}
        />
      ) : null}
      {tasks.slice(0, last).map((title, index) => {
        const now = index === done;
        if (index < done && !past) return null;
        return (
          <View key={title} style={{ flexDirection: "row", gap: 8, paddingVertical: 3 }}>
            <Text
              style={{
                width: NUMBER,
                textAlign: "right",
                ...look.fact,
                lineHeight: 21,
                ...(now ? { color: inkColor(theme, "working"), fontWeight: "700" } : {}),
              }}
            >
              {index + 1}
            </Text>
            <Text style={{ ...(now ? look.h3 : look.quiet), flex: 1 }}>
              <Marks text={title} theme={theme} />
            </Text>
            {index < done ? (
              <View style={{ paddingTop: 3 }}>
                <Icon name="Check" size={13} color={inkColor(theme, "ready")} />
              </View>
            ) : null}
          </View>
        );
      })}
      {tasks.length > end + 1 ? (
        <Fold
          open={far}
          press={() => setFar(!far)}
          words={far ? "Show fewer" : `${tasks.length - end} more to come`}
          theme={theme}
        />
      ) : null}
    </Smooth>
  );
}

export function Fold({
  open,
  press,
  words,
  theme,
}: {
  open: boolean;
  press(): void;
  words: string;
  theme: Theme;
}) {
  const { colors } = theme;
  return (
    <Pressable
      accessibilityRole="button"
      aria-expanded={open}
      onPress={press}
      style={({ hovered }: Press) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        minHeight: 28,
        borderRadius: 6,
        backgroundColor: hovered ? thin(colors.foreground, 0.05) : "transparent",
      })}
    >
      <View style={{ width: NUMBER, alignItems: "flex-end" }}>
        <Icon
          name={open ? "ChevronDown" : "ChevronRight"}
          size={14}
          color={colors.foregroundMuted}
        />
      </View>
      <Text style={type(theme).meta}>{words}</Text>
    </Pressable>
  );
}
