import { imageMark, notesHead, notesOf } from "./image-marks.ts";

export interface Point {
  x: number;
  y: number;
}
export interface Size {
  width: number;
  height: number;
}
/** A note at a place of a picture, in the picture's own pixels. Its number is its place in the list. */
export interface Pin extends Point {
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

/** How large a number is: the same to the eye on a small picture and a large one, or a long one. */
export const radiusFor = ({ width, height }: Size) =>
  Math.max(9, Math.min(Math.max(width, height) / 64, Math.min(width, height) / 24));

export interface Badge extends Point {
  /** The way from its middle to the place, which its corner points at. */
  to: Point;
}
/** The number stands beside its place and covers none of it: over it, or under it at the top. */
export function badgeAt({ x, y }: Point, { width }: Size, radius: number): Badge {
  const to = { x: x + 2 * radius > width ? 1 : -1, y: y < 2 * radius ? -1 : 1 };
  return { x: x - to.x * radius, y: y - to.y * radius, to };
}

/** The pin whose number, or whose place, is under a point: the last one is over the others. */
export const pinAt = (pins: readonly Pin[], point: Point, size: Size, radius: number) =>
  pins.findLast((pin) => {
    const badge = badgeAt(pin, size, radius);
    return Math.hypot(point.x - badge.x, point.y - badge.y) <= radius * 1.2;
  });

/** The space between a place and the card of its note, and around the card. */
const GAP = 10;
const EDGE = 8;
export interface Spot {
  left: number;
  top?: number;
  bottom?: number;
}
/**
 * Where the card of a note goes in the room: beside its place, and over or under it when no side has
 * the width. It grows away from the closest edge. `badge` is how wide a number is there.
 */
export function cardAt({ x, y }: Point, room: Size, width: number, badge: number): Spot {
  const low = y > room.height / 2;
  const right = x + badge + GAP;
  const left = x - badge - GAP - width;
  const beside = right + width <= room.width - EDGE ? right : left >= EDGE ? left : null;
  const off = beside === null ? -(badge + GAP) : badge;
  return {
    left: beside ?? Math.max(EDGE, Math.min(x - width / 2, room.width - width - EDGE)),
    ...(low ? { bottom: Math.max(EDGE, room.height - y - off) } : { top: Math.max(EDGE, y - off) }),
  };
}

const PLACE = /^\(\d+, \d+\) /;
export const lineOf = ({ x, y, words }: Pin) => `(${x}, ${y}) ${words.replace(/\s+/g, " ").trim()}`;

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
