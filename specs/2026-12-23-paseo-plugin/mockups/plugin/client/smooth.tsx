import { type ReactNode, useRef, useState } from "react";
import { Animated, Easing, type LayoutChangeEvent, View } from "react-native";

/** Follows the height of its content, so the text below slides and never jumps. What is there at first stays still. */
export function Smooth({ children }: { children: ReactNode }) {
  const [height] = useState(() => new Animated.Value(0));
  const last = useRef<number | null>(null);
  const [measured, setMeasured] = useState(false);
  const follow = (event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.height;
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
    <Animated.View style={measured ? { height, overflow: "hidden" } : undefined}>
      <View onLayout={follow}>{children}</View>
    </Animated.View>
  );
}
