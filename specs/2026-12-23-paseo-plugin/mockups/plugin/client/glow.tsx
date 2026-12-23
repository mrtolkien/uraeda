import { useState } from "react";
import { Animated, Image, View } from "react-native";
import { useBreath } from "./breath";
import { GLOW } from "./glow-image";
import { dotColor, isDark, type Theme } from "./look";
import type { State } from "./state";

/** A light behind a row that waits to be checked: it breathes, and fades out once checked. */
export function Glow({ state, on, theme }: { state: State; on: boolean; theme: Theme }) {
  const [kept, keep] = useState({ state, drawn: on });
  // The colour it had stays while it fades.
  if (on && (kept.state !== state || !kept.drawn)) keep({ state, drawn: true });
  const light = useBreath(on, () => keep((last) => ({ ...last, drawn: false })));
  if (!kept.drawn) return null;
  // What is ready asks less than what is stuck, and a light page needs less colour than a dark one.
  const strength = (kept.state === "ready" ? 0.75 : 1) * (isDark(theme) ? 1 : 0.6);
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        borderRadius: 8,
        overflow: "hidden",
      }}
    >
      <Animated.View style={{ opacity: light }}>
        <Image
          aria-hidden
          source={{ uri: GLOW, width: 480, height: 84 }}
          tintColor={dotColor(theme, kept.state)}
          style={{ width: 320, height: 56, opacity: strength }}
        />
      </Animated.View>
    </View>
  );
}
