import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing } from "react-native";
import { nativeDriver } from "./look";

/** One breath, from full light down to half and back, ends where it starts: the loop never jumps. */
const BREATH = 3200;
const STEPS = Array.from({ length: 17 }, (_, index) => index / 16);
const LIGHT = STEPS.map((step) => 0.75 + 0.25 * Math.cos(step * 2 * Math.PI));

/**
 * A light that comes, breathes while something waits for the user, and goes. Nothing else in the
 * plugin moves by itself: work in progress is still.
 */
export function useBreath(on: boolean, gone?: () => void) {
  const [{ light, breath, shown }] = useState(() => {
    const light = new Animated.Value(0);
    const breath = new Animated.Value(0);
    const wave = breath.interpolate({ inputRange: STEPS, outputRange: LIGHT });
    return { light, breath, shown: Animated.multiply(light, wave) };
  });
  useEffect(() => {
    let left = false;
    let fade: Animated.CompositeAnimation | null = null;
    let run: Animated.CompositeAnimation | null = null;
    const to = (value: Animated.Value, toValue: number, duration: number, easing = Easing.linear) =>
      Animated.timing(value, { toValue, duration, easing, useNativeDriver: nativeDriver });
    void AccessibilityInfo.isReduceMotionEnabled().then((still) => {
      if (left) return;
      fade = to(light, on ? 1 : 0, still ? 0 : on ? 700 : 450, Easing.inOut(Easing.sin));
      fade.start(({ finished }) => finished && !on && gone?.());
      if (!on || still) return;
      // Every light follows the clock, so a list breathes as one.
      const at = (Date.now() % BREATH) / BREATH;
      breath.setValue(at);
      run = to(breath, 1, (1 - at) * BREATH);
      run.start(({ finished }) => {
        if (!finished || left) return;
        breath.setValue(0);
        run = Animated.loop(to(breath, 1, BREATH));
        run.start();
      });
    });
    return () => {
      left = true;
      fade?.stop();
      run?.stop();
    };
    // `gone` runs once at the end of a light, and may be a new function at each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [light, breath, on]);
  return shown;
}
