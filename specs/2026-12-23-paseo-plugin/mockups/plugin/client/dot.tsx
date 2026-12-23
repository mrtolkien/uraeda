import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, View } from "react-native";
import { nativeDriver, dotColor, thin, type Theme } from "./look";
import { WORDS, type State } from "./state";

const BOX = 16;
const DOT = 8;

/** One dot carries the state, green when there is something to read: it moves only while the work, or the wait for a person, is live. */
export function Dot({ state, theme, unseen }: { state: State; theme: Theme; unseen?: boolean }) {
  const live = state === "working" || state === "needs";
  const color = dotColor(theme, unseen ? "ready" : state);
  const [beat] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!live) return;
    let loop: Animated.CompositeAnimation | null = null;
    let gone = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((still) => {
      if (still || gone) return;
      loop = Animated.loop(
        Animated.timing(beat, {
          toValue: 1,
          duration: 2000,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: nativeDriver,
        }),
      );
      loop.start();
    });
    return () => {
      gone = true;
      loop?.stop();
      beat.setValue(0);
    };
  }, [beat, live]);
  const round = (width: number) => ({ width, height: width, borderRadius: width / 2 });
  return (
    <View
      accessibilityLabel={WORDS[state]}
      style={{ width: BOX, height: BOX, alignItems: "center", justifyContent: "center" }}
    >
      {live ? (
        <Animated.View
          style={{
            position: "absolute",
            ...round(BOX),
            backgroundColor: thin(color, 0.45),
            opacity: beat.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 0] }),
            transform: [
              { scale: beat.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1.1] }) },
            ],
          }}
        />
      ) : null}
      <View
        style={
          state === "quiet"
            ? { ...round(DOT), borderWidth: 1.5, borderColor: thin(color, 0.6) }
            : { ...round(DOT), backgroundColor: color }
        }
      />
    </View>
  );
}
