import { imageMark, notesHead, notesOf } from "./image-marks.ts";

export interface Point {
  x: number;
  y: number;
}
export interface Size {
  width: number;
  height: number;
}
/** A place of a picture, in the picture's own pixels: a point, or a box from its top left corner. */
export interface Area extends Point {
  /** The opposite corner of a box. */
  far?: Point;
}
/** A note at a place of a picture. Its number is its place in the list. */
export interface Pin extends Area {
  id: number;
  words: string;
}
/** The notes of a picture as they are written in the message box, and the number of the first. */
export interface Lines {
  first: number;
  lines: readonly string[];
}
/** The lines whose numbers are in the picture for good, then the notes that can be changed. */
export interface Noted extends Lines {
  pins: readonly Pin[];
}

/** A place on the picture's edge at the most, in whole pixels. */
export const inside = ({ x, y }: Point, { width, height }: Size): Point => ({
  x: Math.round(Math.min(Math.max(x, 0), width)),
  y: Math.round(Math.min(Math.max(y, 0), height)),
});

/** What a drag marks: a box, or the point where it ended when it went less than `least`. */
export function areaOf(from: Point, to: Point, size: Size, least: number): Area {
  const [a, b] = [inside(from, size), inside(to, size)];
  if (Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y)) < least) return b;
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    far: { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y) },
  };
}

/** How large a number is: the same to the eye on a small picture and a large one, or a long one. */
export const radiusFor = ({ width, height }: Size) =>
  Math.max(9, Math.min(Math.max(width, height) / 64, Math.min(width, height) / 24));

export interface Badge extends Point {
  /** The way from its middle to the place, which its corner points at. */
  to: Point;
}
/**
 * The number stands beside its place and covers none of it: over it, or under it at the top. That
 * would be in a box, so there it goes to the left of one when it can.
 */
export function badgeAt({ x, y, far }: Area, { width }: Size, radius: number): Badge {
  const high = y < 2 * radius;
  const left = x + 2 * radius > width || (high && far !== undefined && x >= 2 * radius);
  const to = { x: left ? 1 : -1, y: high ? -1 : 1 };
  return { x: x - to.x * radius, y: y - to.y * radius, to };
}

/** The pin whose number is under a point: the last one is over the others. */
export const pinAt = (pins: readonly Pin[], point: Point, size: Size, radius: number) =>
  pins.findLast((pin) => {
    const badge = badgeAt(pin, size, radius);
    return Math.hypot(point.x - badge.x, point.y - badge.y) <= radius * 1.2;
  });

/** The space between a place and the card of its note, and around the card. */
const GAP = 10;
const EDGE = 8;
/** The height that a card of a few lines takes, with its button. */
const TALL = 220;
export interface Spot {
  left: number;
  top?: number;
  bottom?: number;
}
/**
 * Where the card of a note goes in the room: beside its place, and over or under it when no side has
 * the width. It grows away from the closest edge, and covers a part of a box that leaves no room.
 * `badge` is how wide a number is there.
 */
export function cardAt(area: Area, room: Size, width: number, badge: number): Spot {
  const { x, y } = area;
  const far = area.far ?? area;
  const low = y > room.height - far.y;
  const right = Math.max(x + badge, far.x) + GAP;
  const left = x - badge - GAP - width;
  const beside = right + width <= room.width - EDGE ? right : left >= EDGE ? left : null;
  if (beside !== null) {
    // Level with the top of a box, or with its foot. A number stands over its point.
    const [over, up] = area.far ? [0, y + TALL > room.height] : [badge, low];
    return up
      ? { left: beside, bottom: Math.max(EDGE, room.height - far.y - over) }
      : { left: beside, top: Math.max(EDGE, y - over) };
  }
  const middle = (x + far.x - width) / 2;
  const across = Math.max(EDGE, Math.min(middle, room.width - width - EDGE));
  if (low) {
    const bottom = room.height - y + badge + GAP;
    return bottom + TALL > room.height ? { left: across, top: EDGE } : { left: across, bottom };
  }
  const top = far.y + GAP + (area.far ? 0 : badge);
  return top + TALL > room.height ? { left: across, bottom: EDGE } : { left: across, top };
}

const PLACE = /^\(\d+, \d+\)(?: to \(\d+, \d+\))? /;
const pointText = ({ x, y }: Point) => `(${x}, ${y})`;
export const lineOf = ({ words, ...area }: Pin) =>
  [
    pointText(area),
    ...(area.far ? ["to", pointText(area.far)] : []),
    words.replace(/\s+/g, " ").trim(),
  ].join(" ");

/**
 * What the agent reads: each note with its number, which is on the picture, and its place. The size
 * goes with them, since an agent often gets a picture smaller than it is.
 */
export const notesText = (place: number, size: Size, lines: readonly string[], first = 1) =>
  [notesHead(place, size), ...lines.map((line, index) => `${first + index}. ${line}`)].join("\n");

/** The notes that the words have on a picture already, with their places. */
export function notesIn(words: string, place: number): Lines | null {
  const [, ...found] = (notesOf(place).exec(words)?.[0] ?? "").trim().split("\n");
  const first = Number(/^\d+/.exec(found[0] ?? "")?.[0] ?? 0);
  return found.length ? { first, lines: found.map((line) => line.replace(/^\d+\. /, "")) } : null;
}

/** The notes of a picture with what the user made of them in the message box since. */
export function pinsWith(had: Noted, now: Lines | null): Noted {
  const { first, lines, pins } = had;
  if (now?.lines.length !== lines.length + pins.length) return had;
  const own = now.lines.slice(lines.length);
  return {
    first,
    lines: now.lines.slice(0, lines.length),
    pins: pins.map((pin, at) => ({ ...pin, words: own[at]!.replace(PLACE, "") })),
  };
}

/**
 * The name of a picture with notes. It says how many they are: that is all that is left to know
 * them by once the app has started again, and the next number comes after them.
 */
export const nameOf = (notes: number) => `annotated-${notes}.png`;
export const pinsIn = (name: string) => Number(/annotated-(\d+)\.png/.exec(name)?.[1] ?? 0);

/** The words of the message box with the notes. `had` is the place that the picture had there before. */
export function wordsWith(words: string, place: number, text: string, had?: number): string {
  const moved = had
    ? words.replace(/\[Image (\d+)\]/g, (mark, digits: string) => {
        const own = Number(digits);
        if (own === had) return imageMark(place);
        return own > had ? imageMark(own - 1) : mark;
      })
    : words;
  const old = notesOf(place).exec(moved)?.[0].trim();
  if (old) return moved.replace(old, () => text);
  const kept = moved.trim() === imageMark(place) ? "" : moved.trimEnd();
  return [kept, text].filter(Boolean).join("\n\n");
}
