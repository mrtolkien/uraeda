import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { Animated, Easing, View } from "react-native";
import { nativeDriver } from "./look";

/** A row that slides to its new place when the order changes. Rows of a list share one height. */
export function Slide({ at, children }: { at: number; children: ReactNode }) {
  const [shift] = useState(() => new Animated.Value(0));
  const height = useRef(0);
  const last = useRef(at);
  useLayoutEffect(() => {
    const from = last.current - at;
    last.current = at;
    if (!from || !height.current) return;
    shift.setValue(from * height.current);
    Animated.timing(shift, {
      toValue: 0,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: nativeDriver,
    }).start();
  }, [at, shift]);
  return (
    <Animated.View style={{ transform: [{ translateY: shift }] }}>
      <View
        onLayout={(event) => {
          height.current = event.nativeEvent.layout.height;
        }}
      >
        {children}
      </View>
    </Animated.View>
  );
}
