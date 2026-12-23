import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { Animated, Easing, View } from "react-native";
import { nativeDriver } from "./look.ts";

/** The height of each row of a list, by its key. */
export type Heights = Map<string, number>;

/** A row that slides to its new place when the order changes. */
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
  const last = useRef<number | null>(null);
  const places = order.join(" ");
  useLayoutEffect(() => {
    const top = order
      .slice(0, order.indexOf(id))
      .reduce((sum, key) => sum + (heights.get(key) ?? 0), 0);
    const from = last.current === null ? 0 : last.current - top;
    last.current = top;
    if (!from) return;
    shift.setValue(from);
    Animated.timing(shift, {
      toValue: 0,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: nativeDriver,
    }).start();
    // Only a new order moves a row: one that grows is followed by the list itself.
  }, [places]);
  return (
    <Animated.View style={{ transform: [{ translateY: shift }] }}>
      <View onLayout={(event) => heights.set(id, event.nativeEvent.layout.height)}>{children}</View>
    </Animated.View>
  );
}
