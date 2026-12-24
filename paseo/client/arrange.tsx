import { type PluginSidebarViewProps, useSettings } from "@getpaseo/plugin/client";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  PanResponder,
  Platform,
  type ScrollView,
  View,
} from "react-native";
import { projectOrder } from "../shared/order.ts";
import { nativeDriver, thin } from "./look.ts";
import { withMoved, withPlaced } from "./order.ts";
import { type Heights, Slide } from "./slide.tsx";
import { holdPage } from "./web.ts";

/** How long a finger rests on a name before it takes it: a shorter touch scrolls or opens. */
const HOLD = 350;
/** How far a finger may shake while it rests. */
const SHAKE = 8;
/** How far the mouse goes before a press is a drag. */
const DRAG = 4;

/** The order the user gave the projects. What they just did shows before the host has it. */
export function useOrder() {
  const settings = useSettings(projectOrder);
  const [mine, setMine] = useState<readonly string[] | null>(null);
  const stored = settings.status === "ready" ? settings.values.order : [];
  const save = async (order: string[]) => {
    setMine(order);
    // Without the host's own copy there is nothing to write on: the order holds until a reload.
    if (settings.status !== "ready" && settings.status !== "invalid") return;
    if (!(await settings.save({ order }, settings.revision)))
      console.error("Paseo did not keep the order of the projects");
    setMine(null);
  };
  return { order: mine ?? stored, loaded: settings.status !== "loading", save };
}

/** A project in the hand. */
interface Drag {
  id: string;
  /** The projects on screen, as they would stand if it was let go now. */
  ids: readonly string[];
  /** Where it was taken from. */
  from: number;
  /** Where the list of names starts, so that this one is under the pointer. */
  top: number;
}

const to = (value: Animated.Value, toValue: number, duration: number) =>
  Animated.timing(value, {
    toValue,
    duration,
    easing: Easing.out(Easing.cubic),
    useNativeDriver: nativeDriver,
  });

const topOf = (view: View | null | undefined) =>
  new Promise<number>((done) =>
    view ? view.measureInWindow((_x, y) => done(y)) : done(Number.NaN),
  );

/**
 * Dragging a project by its name. The list folds to the names alone while one is in the hand: a
 * project can be taller than the screen, and its new place would be out of reach.
 */
export function useArrange(
  all: readonly string[],
  { order, save }: ReturnType<typeof useOrder>,
  height: number,
  line: number,
) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const [{ heads, hand, names, rest }] = useState(() => {
    const names = new Animated.Value(0);
    return {
      heads: new Map<string, View>(),
      hand: new Animated.Value(0),
      names,
      rest: names.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
    };
  });
  const box = useRef<View>(null);
  const scroller = useRef<ScrollView>(null);
  const scrolled = useRef(0);
  /** The drag as it is now, before React has drawn it, and how far the hand went. */
  const live = useRef<Drag | null>(null);
  const far = useRef(0);
  /** Each drag has a number: what a former one still waits for is dropped. */
  const turn = useRef(0);
  const ended = useRef(0);
  const show = (next: Drag | null) => {
    live.current = next;
    setDrag(next);
  };
  const follow = () => {
    const now = live.current;
    if (!now) return;
    const last = (now.ids.length - 1) * line;
    const y = Math.max(0, Math.min(now.from * line + far.current, last));
    hand.setValue(now.top + y);
    const place = Math.round(y / line);
    if (now.ids.indexOf(now.id) !== place) show({ ...now, ids: withMoved(now.ids, now.id, place) });
  };
  const begin = async (id: string) => {
    const mine = ++turn.current;
    far.current = 0;
    const [from, head] = await Promise.all([topOf(box.current), topOf(heads.get(id))]);
    if (turn.current !== mine || Number.isNaN(head - from)) return;
    const ids = all.filter((one) => heads.has(one));
    const at = ids.indexOf(id);
    const room = Math.max(0, height - ids.length * line);
    const top = Math.max(0, Math.min(head - from - at * line, room));
    show({ id, ids, from: at, top });
    follow();
    to(names, 1, 140).start();
  };
  const leave = (mine: number) =>
    to(names, 0, 180).start(() => {
      if (turn.current === mine) show(null);
    });
  /** The name goes to its place, and the list opens again around it. */
  const drop = (keep: boolean) => {
    const now = live.current;
    const mine = ++turn.current;
    ended.current = Date.now();
    if (!now) return;
    const place = now.ids.indexOf(now.id);
    if (!keep || place === now.from) return leave(mine);
    const y = now.top + place * line;
    void save(withPlaced(order, all, now.ids));
    to(hand, y, 120).start(async () => {
      const [from, head] = await Promise.all([topOf(box.current), topOf(heads.get(now.id))]);
      if (turn.current !== mine) return;
      if (!Number.isNaN(head - from))
        scroller.current?.scrollTo({ y: scrolled.current + head - from - y, animated: false });
      leave(mine);
    });
  };
  return {
    drag,
    hand,
    names,
    rest,
    line,
    box,
    /** What the list's scroll needs. */
    scroll: {
      ref: scroller,
      scrollEnabled: drag === null,
      scrollEventThrottle: 16,
      onScroll: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
        scrolled.current = nativeEvent.contentOffset.y;
      },
    },
    heads,
    begin,
    move: (by: number) => {
      far.current = by;
      follow();
    },
    drop,
    /** A finger that rested on a name does not press it as well. */
    busy: () => live.current !== null || Date.now() - ended.current < 300,
  };
}
export type Arrange = ReturnType<typeof useArrange>;

/** The name of a project, by which it is dragged: at once with a mouse, after a rest with a finger. */
export function Grip({
  id,
  arrange,
  children,
}: {
  id: string;
  arrange: Arrange;
  children: ReactNode;
}) {
  const head = useRef<View>(null);
  const latest = useRef(arrange);
  useEffect(() => {
    latest.current = arrange;
  });
  const { heads } = arrange;
  useEffect(() => {
    if (head.current) heads.set(id, head.current);
    return () => void heads.delete(id);
  }, [heads, id]);
  const [touch] = useState(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let start: { x: number; y: number } | null = null;
    let held = false;
    let free = () => {};
    const end = (keep: boolean) => {
      clearTimeout(timer);
      start = null;
      free();
      free = () => {};
      if (held) latest.current.drop(keep);
      held = false;
    };
    const take = () => {
      held = true;
      free = holdPage();
      void latest.current.begin(id);
    };
    const pan = PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_event, { dy }) =>
        held || (Platform.OS === "web" && !start && Math.abs(dy) > DRAG),
      onPanResponderGrant: () => {
        if (!held) take();
      },
      onPanResponderMove: (_event, { dy }) => latest.current.move(dy),
      onPanResponderRelease: () => end(true),
      onPanResponderTerminate: () => end(false),
      onPanResponderTerminationRequest: () => false,
    });
    return {
      stop: () => end(false),
      props: {
        ...pan.panHandlers,
        onTouchStart: (event: Touched) => {
          start = fingerOf(event);
          clearTimeout(timer);
          timer = setTimeout(take, HOLD);
        },
        onTouchMove: (event: Touched) => {
          const { x, y } = fingerOf(event);
          if (start && Math.hypot(x - start.x, y - start.y) > SHAKE) clearTimeout(timer);
        },
        onTouchEnd: () => end(true),
        onTouchCancel: () => end(false),
      },
    };
  });
  useEffect(() => touch.stop, [touch]);
  return (
    <View ref={head} {...touch.props} style={GRIP}>
      {children}
    </View>
  );
}
interface Finger {
  pageX: number;
  pageY: number;
}
interface Touched {
  nativeEvent: Finger & { touches?: ArrayLike<Finger> };
}
/** A browser names the place of each finger, and not of the event. */
function fingerOf({ nativeEvent }: Touched) {
  const { pageX: x, pageY: y } = nativeEvent.touches?.[0] ?? nativeEvent;
  return { x, y };
}
/** A cursor that React Native has no name for, on the web alone. */
const GRIP = Platform.OS === "web" ? ({ cursor: "grab", userSelect: "none" } as object) : null;

/** The names of the projects while one of them is in the hand. */
export function Names({
  arrange: { drag, hand, names, line },
  view,
  draw,
}: {
  arrange: Arrange;
  view: PluginSidebarViewProps;
  draw(id: string): ReactNode;
}) {
  const [heights] = useState<Heights>(() => new Map());
  if (!drag) return null;
  const { colors } = view.theme;
  const row = { height: line, justifyContent: "center" } as const;
  return (
    <Animated.View
      pointerEvents="none"
      style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, opacity: names }}
    >
      <View style={{ paddingTop: drag.top }}>
        {drag.ids.map((id) => (
          <Slide key={id} id={id} order={drag.ids} heights={heights}>
            <View style={row}>
              {id === drag.id ? (
                <View
                  style={{
                    flex: 1,
                    margin: 2,
                    marginHorizontal: 6,
                    borderRadius: 8,
                    backgroundColor: thin(colors.foreground, 0.05),
                  }}
                />
              ) : (
                draw(id)
              )}
            </View>
          </Slide>
        ))}
      </View>
      <Animated.View
        style={{
          position: "absolute",
          left: 6,
          right: 6,
          top: 0,
          ...row,
          marginLeft: 0,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface2,
          boxShadow: "0 4px 14px rgba(0, 0, 0, 0.3)",
          transform: [{ translateY: hand }],
        }}
      >
        <View style={{ marginHorizontal: -7 }}>{draw(drag.id)}</View>
      </Animated.View>
    </Animated.View>
  );
}
