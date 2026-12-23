import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Animated, Easing, View } from "react-native";
import { nativeDriver } from "./look.ts";

/** The height of each row of a list, by its key. */
export type Heights = Map<string, number>;

/** Where a row stands in an order. One that was not measured yet is taken for an average one. */
function topOf(id: string, order: readonly string[], heights: Heights) {
  const known = [...heights.values()];
  const usual = known.reduce((sum, height) => sum + height, 0) / Math.max(known.length, 1);
  return order
    .slice(0, order.indexOf(id))
    .reduce((sum, key) => sum + (heights.get(key) ?? usual), 0);
}

/** A row that slides to its new place when the order changes. One that comes in a drawn list fades in. */
export function Slide({
  id,
  order,
  heights,
  children,
}: {
  id: string;
  /** The keys of the whole list, as it is drawn. */
  order: readonly string[];
  heights: Heights;
  children: ReactNode;
}) {
  const [shift] = useState(() => new Animated.Value(0));
  const [light] = useState(() => new Animated.Value(1));
  const last = useRef<readonly string[] | null>(null);
  const places = order.join(" ");
  useLayoutEffect(() => {
    const before = last.current;
    last.current = order;
    const start = (value: Animated.Value, from: number, toValue: number) => {
      value.setValue(from);
      Animated.timing(value, {
        toValue,
        duration: 260,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: nativeDriver,
      }).start();
    };
    if (!before) {
      if (heights.size) start(light, 0, 1);
      return;
    }
    const from = topOf(id, before, heights) - topOf(id, order, heights);
    if (from) start(shift, from, 0);
    // Only a new order moves a row: one that grows is followed by the list itself.
  }, [places]);
  useEffect(() => () => void heights.delete(id), [heights, id]);
  return (
    <Animated.View style={{ opacity: light, transform: [{ translateY: shift }] }}>
      <View onLayout={(event) => heights.set(id, event.nativeEvent.layout.height)}>{children}</View>
    </Animated.View>
  );
}

/** How long a row takes to leave. */
export const OUT = 160;

/** A row that slides out before it goes, and comes back when it stays after all. */
export function Leaves({ on, children }: { on: boolean; children: ReactNode }) {
  const [out] = useState(() => new Animated.Value(0));
  const drawn = useRef(false);
  useEffect(() => {
    if (!on && !drawn.current) return;
    drawn.current = true;
    Animated.timing(out, {
      toValue: on ? 1 : 0,
      duration: OUT,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: nativeDriver,
    }).start();
  }, [on, out]);
  const opacity = out.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const translateX = out.interpolate({ inputRange: [0, 1], outputRange: [0, 24] });
  return <Animated.View style={{ opacity, transform: [{ translateX }] }}>{children}</Animated.View>;
}
