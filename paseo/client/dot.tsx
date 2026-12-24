import type { ReactNode } from "react";
import { View } from "react-native";
import { Glow } from "./glow.tsx";
import { dotColor, thin, type Theme } from "./look.ts";
import { WORDS, type State } from "./state.ts";

const BOX = 16;
const DOT = 8;

interface DotProps {
  state: State;
  theme: Theme;
  /** It waits to be checked: a small light around it breathes. Nothing else ever moves. */
  glows?: boolean;
}

/** A logo that carries the state on its corner, for a row that is out of its project. */
export function Marked({ state, theme, children }: DotProps & { children: ReactNode }) {
  return (
    <View style={{ width: BOX, height: BOX }}>
      {children}
      <View
        style={{
          position: "absolute",
          right: -5,
          bottom: -5,
          width: DOT + 2,
          height: DOT + 2,
          borderRadius: DOT / 2 + 1,
          borderWidth: 1.5,
          borderColor: theme.colors.surface0,
          backgroundColor: dotColor(theme, state),
        }}
      />
    </View>
  );
}

/** Its colour says what the user can do. */
export function Dot({ state, theme, glows = false }: DotProps) {
  const color = dotColor(theme, state);
  return (
    <View
      accessibilityLabel={WORDS[state]}
      style={{ width: BOX, height: BOX, alignItems: "center", justifyContent: "center" }}
    >
      <Glow state={state} on={glows} theme={theme} />
      <View
        style={{
          width: DOT,
          height: DOT,
          borderRadius: DOT / 2,
          ...(state === "quiet"
            ? { borderWidth: 1.5, borderColor: thin(color, 0.6) }
            : { backgroundColor: color }),
        }}
      />
    </View>
  );
}
