import { Animated } from "react-native";
import { accentInk, type Theme } from "./look.ts";

/** Around the card that a press in the inbox looked for, for a moment, `off` its edge. */
export function Ring({
  light,
  theme,
  off = 3,
}: {
  light: Animated.Value;
  theme: Theme;
  off?: number;
}) {
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: -off,
        right: -off,
        top: -off,
        bottom: -off,
        borderRadius: 13,
        borderWidth: 2,
        borderColor: accentInk(theme),
        opacity: light,
      }}
    />
  );
}
