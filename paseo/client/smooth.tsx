import { type ReactNode, useRef, useState } from "react";
import { Animated, Easing, type LayoutChangeEvent, View } from "react-native";

/** What stands out of the content on each side, like the tint of a paragraph, is not cut. */
const SIDE = 8;
const EDGE = 4;
/** Out of the flow, the content has its own height: in it, a phone's app squeezes what is new to nothing. */
const OUT = { position: "absolute", left: SIDE, right: SIDE, top: EDGE } as const;

/** Follows the height of its content, so the text below slides and never jumps. What is there at first stays still. */
export function Smooth({ children }: { children: ReactNode }) {
  const [height] = useState(() => new Animated.Value(0));
  const last = useRef<number | null>(null);
  const [measured, setMeasured] = useState(false);
  const follow = (event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.height + 2 * EDGE;
    if (last.current === null) {
      height.setValue(next);
      setMeasured(true);
    } else if (next !== last.current) {
      Animated.timing(height, {
        toValue: next,
        duration: 160,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
    }
    last.current = next;
  };
  return (
    <Animated.View
      pointerEvents="box-none"
      style={{
        marginHorizontal: -SIDE,
        paddingHorizontal: SIDE,
        marginVertical: -EDGE,
        paddingVertical: EDGE,
        ...(measured ? { height, overflow: "hidden" } : null),
      }}
    >
      <View onLayout={follow} style={measured ? OUT : null}>
        {children}
      </View>
    </Animated.View>
  );
}
