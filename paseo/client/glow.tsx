import { useState } from "react";
import { Animated, Image } from "react-native";
import { useBreath } from "./breath.ts";
import { GLOW, HALO } from "./glow-image.ts";
import { dotColor, type Theme } from "./look.ts";
import type { State } from "./state.ts";

/** The light around the dot of what waits to be checked: it breathes, and fades out once checked. */
export function Glow({ state, on, theme }: { state: State; on: boolean; theme: Theme }) {
  const [kept, keep] = useState({ state, drawn: on });
  // The colour it had stays while it fades.
  if (on && (kept.state !== state || !kept.drawn)) keep({ state, drawn: true });
  const light = useBreath(on, () => keep((last) => ({ ...last, drawn: false })));
  if (!kept.drawn) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={{ position: "absolute", left: -1, top: -1, ...HALO, opacity: light }}
    >
      <Image
        aria-hidden
        source={{ uri: GLOW, ...HALO }}
        tintColor={dotColor(theme, kept.state)}
        style={HALO}
      />
    </Animated.View>
  );
}
