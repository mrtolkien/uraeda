import { View } from "react-native";
import { dotColor, thin, type Theme } from "./look";
import { WORDS, type State } from "./state";

const BOX = 16;
const DOT = 8;

/** Its colour says what the user can do. It never moves: only what waits for the user does. */
export function Dot({ state, theme }: { state: State; theme: Theme }) {
  const color = dotColor(theme, state);
  return (
    <View
      accessibilityLabel={WORDS[state]}
      style={{ width: BOX, height: BOX, alignItems: "center", justifyContent: "center" }}
    >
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
