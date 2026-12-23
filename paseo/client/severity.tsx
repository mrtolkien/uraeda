import { Icon } from "@getpaseo/plugin/client/ui";
import { Text, View } from "react-native";
import type { Progress } from "../shared/progress.ts";
import { size, type Theme, type } from "./look.ts";

type Level = NonNullable<Progress["severity"]>;
const LOOK: Record<Level, { icon: string; word: string }> = {
  serious: { icon: "ChevronsUp", word: "Serious" },
  ordinary: { icon: "ChevronUp", word: "Ordinary" },
  minor: { icon: "ChevronDown", word: "Minor" },
};

/** How much it costs the person, by weight and icon: colour is kept for the session's state. */
export function Severity({
  severity,
  theme,
  more = 0,
  large = false,
  bare = false,
}: {
  severity: Level;
  theme: Theme;
  more?: number;
  large?: boolean;
  /** Its icon alone, where there is no room for its word. */
  bare?: boolean;
}) {
  const { icon, word } = LOOK[severity];
  const serious = severity === "serious";
  const color = serious ? theme.colors.foreground : theme.colors.foregroundMuted;
  return (
    <View
      accessibilityLabel={word}
      style={{ flexDirection: "row", alignItems: "center", gap: large ? 4 : 1 }}
    >
      <Icon name={icon} size={large ? 17 : 12 + more} color={color} />
      {bare ? null : (
        <Text
          style={{
            ...(large
              ? type(theme).h3
              : { fontSize: size(theme).small + more, lineHeight: 16 + more * 2 }),
            color,
            fontWeight: serious ? "700" : "400",
          }}
        >
          {word}
        </Text>
      )}
    </View>
  );
}
