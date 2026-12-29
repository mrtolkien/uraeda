import { useMemo } from "react";
import { Text, View } from "react-native";
import type { Changed } from "../shared/reply.ts";
import { wordsChanged } from "../shared/words.ts";
import { dotColor, inkColor, type Theme, thin, type, wellColor } from "./look.ts";

/** What stays between two changes is shortened in its middle: the change is what is read. */
const LONGEST = 280;
const AROUND = 120;
const shortened = (text: string) =>
  text.length > LONGEST ? `${text.slice(0, AROUND)} … ${text.slice(-AROUND)}` : text;

/** A text as it was and is now, in one: what is gone is struck out, beside what came for it. */
export function Diff({
  change: { place, before, after },
  theme,
}: {
  change: Changed;
  theme: Theme;
}) {
  const look = type(theme);
  // Compared once: the card is drawn again at each press on an answer.
  const pieces = useMemo(() => wordsChanged(before, after), [before, after]);
  return (
    <View
      style={{
        borderRadius: 10,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: wellColor(theme),
        overflow: "hidden",
      }}
    >
      {place ? (
        <Text
          selectable
          style={{
            ...look.fact,
            paddingHorizontal: 12,
            paddingVertical: 7,
            borderBottomWidth: 1,
            borderBottomColor: theme.colors.border,
          }}
        >
          {place}
        </Text>
      ) : null}
      <Text selectable style={{ ...look.body, lineHeight: 23, padding: 12 }}>
        {pieces.flatMap(({ text, kind }, index, all) =>
          kind === "same"
            ? [shortened(text)]
            : [
                <Text
                  key={index}
                  accessibilityLabel={`${kind === "gone" ? "Gone" : "New"}: ${text}`}
                  style={
                    kind === "gone"
                      ? {
                          color: inkColor(theme, "failed"),
                          backgroundColor: thin(dotColor(theme, "failed"), 0.12),
                          textDecorationLine: "line-through",
                        }
                      : {
                          color: inkColor(theme, "ready"),
                          backgroundColor: thin(dotColor(theme, "ready"), 0.14),
                        }
                  }
                >
                  {text}
                </Text>,
                // The two would read as one word.
                kind === "gone" && all[index + 1]?.kind === "new" ? " " : "",
              ],
        )}
      </Text>
    </View>
  );
}
