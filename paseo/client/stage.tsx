import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Image, Platform, View } from "react-native";
import {
  areaOf,
  fitOf,
  inShape,
  isPress,
  pinAt,
  type Point,
  radiusFor,
  type Size,
} from "./pins.ts";
import { type Notes, written } from "./use-pins.ts";
import {
  density,
  Drawn,
  holdPointer,
  middleOf,
  type Picture,
  pointAt,
  pointOn,
  scrollTo,
  watchFrame,
} from "./web-annotate.ts";

/** How many pixels of the screen one of the picture takes at most. */
const MOST = 4;

/** The steps of one gesture follow each other faster than this, in milliseconds. */
const GESTURE = 300;

/** How large the picture is shown, and which part of it. */
export function useStage(picture: Picture, pad: number, top: boolean) {
  const frame = useRef<View>(null);
  const shot = useRef<View>(null);
  const [room, setRoom] = useState<Size>({ width: 0, height: 0 });
  /** Nothing while the picture is shown whole: it then follows the window. */
  const [own, setOwn] = useState<{ scale: number | null }>({ scale: null });
  const [scroll, setScroll] = useState<Point>({ x: 0, y: 0 });
  const fit = fitOf(picture, room, pad, density());
  const most = Math.max(fit, MOST / density());
  const scale = own.scale === null ? fit : Math.min(Math.max(own.scale, fit), most);
  /** What is beside the whole picture stays beside a larger one: a point then has room to stay put. */
  const free = room.height - picture.height * fit;
  // On a narrow page it stands at the top: the keyboard covers the lower half.
  const above = top ? pad : Math.max(pad, free / 2);
  const gap = {
    x: Math.max(pad, (room.width - picture.width * fit) / 2),
    above,
    below: Math.max(pad, free - above),
  };
  const now = useRef(scale);
  const held = useRef<{ on: Point; to: Point } | null>(null);
  /** What the last step of a gesture held. */
  const last = useRef<{ on: Point; to: Point; when: number } | null>(null);
  /** The point at `from` on the page stays there, or goes to `to`. */
  const zoom = (by: number, from = middleOf(frame.current), to = from) => {
    if (!fit) return;
    // A picture that is still smaller than its room cannot scroll, so the point slips a little: the
    // next steps bring back the one that the gesture began on, and not the one it slipped to.
    const before = last.current;
    const goes = before && Date.now() - before.when < GESTURE && isPress(before.to, from, 4);
    const on = goes ? before.on : pointAt(shot.current, from, picture);
    held.current = { on, to };
    last.current = { on, to, when: Date.now() };
    now.current = Math.min(Math.max(now.current * by, fit), most);
    setOwn({ scale: now.current > fit ? now.current : null });
  };
  /** The point of the picture that the middle button holds: it stays under the pointer. */
  const grabbed = useRef<Point | null>(null);
  const [grabs, setGrabs] = useState(false);
  const drag = (to: Point | null) => {
    last.current = null;
    if (to && grabbed.current) scrollTo(frame.current, shot.current, picture, grabbed.current, to);
    else grabbed.current = to && pointAt(shot.current, to, picture);
    // A picture shown whole has nowhere to go.
    setGrabs(to !== null && scale > fit);
  };
  const latest = useRef({ zoom, drag });
  useLayoutEffect(() => {
    latest.current = { zoom, drag };
    now.current = scale;
    if (held.current)
      scrollTo(frame.current, shot.current, picture, held.current.on, held.current.to);
    held.current = null;
  });
  useEffect(
    () =>
      watchFrame(frame.current, {
        zoom: (by, at) => latest.current.zoom(by, at),
        drag: (to) => latest.current.drag(to),
        scroll: setScroll,
      }),
    [],
  );
  const whole = () => setOwn({ scale: null });
  return { frame, shot, room, setRoom, scroll, gap, fit, most, scale, zoom, whole, grabs };
}
export type StageState = ReturnType<typeof useStage>;

/** How large a number is on the screen: it can be read, and covers little of a picture zoomed in. */
const NUMBER = { least: 11, most: 18 };
export const radiusOn = (picture: Size, scale: number) =>
  inShape(
    Math.min(Math.max(radiusFor(picture) * scale, NUMBER.least), NUMBER.most) / (scale || 1),
    picture,
  );
/** How far a drag goes on the screen before it is a box: a finger that taps moves a little. */
const DRAG = 8;

interface PointerEvent {
  button?: number;
  isPrimary?: boolean;
  pointerId: number;
  pointerType?: string;
  clientX: number;
  clientY: number;
}
const placeOf = ({ clientX, clientY }: PointerEvent): Point => ({ x: clientX, y: clientY });

/** Two fingers move and zoom the picture, as one of them marks it. */
function useFingers(zoom: StageState["zoom"]) {
  const fingers = useRef(new Map<number, Point>()).current;
  const pair = () => {
    const [one, other] = [...fingers.values()] as [Point, Point];
    return {
      middle: { x: (one.x + other.x) / 2, y: (one.y + other.y) / 2 },
      apart: Math.max(1, Math.hypot(one.x - other.x, one.y - other.y)),
    };
  };
  return {
    down(event: PointerEvent) {
      if (event.pointerType === "touch") fingers.set(event.pointerId, placeOf(event));
      return fingers.size > 1;
    },
    /** True when it was a part of a pinch. */
    move(event: PointerEvent) {
      if (!fingers.has(event.pointerId)) return false;
      const before = fingers.size > 1 ? pair() : null;
      fingers.set(event.pointerId, placeOf(event));
      if (!before) return false;
      const after = pair();
      zoom(after.apart / before.apart, before.middle, after.middle);
      return true;
    },
    up: (event: PointerEvent) => void fingers.delete(event.pointerId),
  };
}

/** A press is at a place of the picture, or on a number, and a drag marks a box. */
function useMarking({
  picture,
  stage,
  notes,
  radius,
  beside,
}: {
  picture: Picture;
  stage: StageState;
  notes: Notes;
  radius: number;
  beside(): void;
}) {
  const { shot, scale } = stage;
  const { drag, setDrag, setOver } = notes;
  const ground = useRef<View>(null);
  const fingers = useFingers(stage.zoom);
  const at = (event: PointerEvent) => pointOn(shot.current, event, picture);
  const marked = (from: Point, event: PointerEvent) =>
    areaOf(from, at(event), picture, DRAG / scale);
  const under = (event: PointerEvent) => pinAt(notes.pins, at(event), picture, radius)?.id ?? null;

  const down = (event: PointerEvent) => {
    if (event.button) return;
    holdPointer(ground.current, event);
    if (fingers.down(event)) setDrag(null);
    else setDrag({ from: at(event), area: null });
  };
  const move = (event: PointerEvent) => {
    if (fingers.move(event)) return;
    if (drag && event.isPrimary) {
      const area = marked(drag.from, event);
      setDrag({ from: drag.from, area: area?.far ? area : null });
    } else if (event.pointerType === "mouse") setOver(under(event));
  };
  const up = (event: PointerEvent) => {
    fingers.up(event);
    if (!drag || !event.isPrimary) return;
    setDrag(null);
    setOver(null);
    const area = marked(drag.from, event);
    const id = area?.far ? null : under(event);
    if (id !== null) notes.edit(id);
    else if (area) notes.add(area);
    else if (isPress(drag.from, at(event), DRAG / scale)) beside();
  };
  const cancel = (event: PointerEvent) => {
    fingers.up(event);
    setDrag(null);
  };
  const heard = (listener: (event: PointerEvent) => void) => (event: { nativeEvent: unknown }) =>
    listener(event.nativeEvent as PointerEvent);
  return {
    ref: ground,
    onPointerDown: heard(down),
    onPointerMove: heard(move),
    onPointerLeave: () => setOver(null),
    onPointerUp: heard(up),
    onPointerCancel: heard(cancel),
  };
}

/** The picture, with its numbers and its boxes. */
export function Stage({
  picture,
  stage,
  notes,
  first,
  beside,
  edge,
  children,
}: {
  picture: Picture;
  stage: StageState;
  notes: Notes;
  first: number;
  /** A press that is not on the picture. */
  beside(): void;
  /** The colour of its edge: a white picture is seen on a white page. */
  edge: string;
  children: React.ReactNode;
}) {
  const { frame, shot, room, scale, gap, grabs } = stage;
  const { drag, over } = notes;
  const radius = radiusOn(picture, scale);
  const [width, height] = [picture.width * scale, picture.height * scale];
  // A note without words goes when the next one is made, so the number of the box counts none.
  const pins = drag?.area ? [...written(notes.pins), drag.area] : notes.pins;
  const marking = useMarking({ picture, stage, notes, radius, beside });
  return (
    <View style={{ flex: 1, minWidth: 0, minHeight: 0 }}>
      <View
        ref={frame}
        onLayout={({ nativeEvent }) => stage.setRoom(nativeEvent.layout)}
        // A picture shown whole has nothing to scroll to, so no scroll bar takes a part of its room.
        style={{
          flex: 1,
          minHeight: 0,
          ...onWeb({
            overflow: scale > stage.fit ? "auto" : "hidden",
            cursor: grabs ? "grabbing" : "auto",
          }),
        }}
      >
        <View
          {...marking}
          style={{
            width: Math.max(room.width, width + gap.x * 2),
            height: Math.max(room.height, height + gap.above + gap.below),
            paddingLeft: gap.x,
            paddingTop: gap.above,
            ...onWeb({ touchAction: "none", userSelect: "none" }),
          }}
        >
          <View
            ref={shot}
            accessibilityLabel="The picture"
            style={{
              width,
              height,
              flexShrink: 0,
              outlineWidth: 1,
              outlineStyle: "solid",
              outlineColor: edge,
              ...onWeb({ cursor: grabs ? "grabbing" : over === null ? "crosshair" : "pointer" }),
            }}
          >
            <View pointerEvents="none" style={{ width: "100%", height: "100%" }}>
              <Image
                source={{ uri: picture.uri }}
                resizeMode="stretch"
                style={{ width: "100%", height: "100%" }}
              />
            </View>
            {scale ? (
              <Drawn picture={picture} width={width} pins={pins} first={first} radius={radius} />
            ) : null}
          </View>
        </View>
      </View>
      {children}
    </View>
  );
}

/** Styles that only a page has. */
const onWeb = (style: object) => (Platform.OS === "web" ? style : {});
