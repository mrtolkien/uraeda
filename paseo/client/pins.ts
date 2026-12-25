import { imageMark, marksFor, notesHead, notesOf } from "./image-marks.ts";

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

/** A press moves a little, and a drag goes at least this far. */
export const isPress = (from: Point, to: Point, least: number) =>
  Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y)) < least;

/**
 * What the pointer marks: a box, or the point of a press. A drag may start beside the picture, and
 * one that never comes on it marks nothing.
 */
export function areaOf(from: Point, to: Point, size: Size, least: number): Area | null {
  const [a, b] = [inside(from, size), inside(to, size)];
  const isOn = from.x >= 0 && from.y >= 0 && from.x <= size.width && from.y <= size.height;
  if (isPress(from, to, least)) return isOn ? b : null;
  if (!isOn && (a.x === b.x || a.y === b.y)) return null;
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    far: { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y) },
  };
}

/**
 * How large a picture is shown at first: whole, and never over 100%, where each of its pixels is one
 * of the screen. A screenshot is then as large as what it shows.
 */
export const fitOf = ({ width, height }: Size, room: Size, pad: number, density: number) =>
  Math.max(
    0,
    Math.min((room.width - pad * 2) / width, (room.height - pad * 2) / height, 1 / density),
  );

/** A number is whole over any place or under it, even on a picture that is hardly larger. */
export const inShape = (radius: number, { width, height }: Size) =>
  Math.min(radius, Math.min(width, height) / 4);
/** How large a number is: the same to the eye on a small picture and a large one, or a long one. */
export const radiusFor = (size: Size) => {
  const [short, long] = [Math.min(size.width, size.height), Math.max(size.width, size.height)];
  return inShape(Math.max(9, Math.min(long / 64, short / 24)), size);
};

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

const PLACE = /^\((\d+), (\d+)\)(?: to \((\d+), (\d+)\))? /;
/** A line of the message box, with its place unless the user took that out. */
export function readLine(line: string): { place: Area | null; words: string } {
  const found = PLACE.exec(line);
  if (!found) return { place: null, words: line };
  const [x, y, farX, farY] = found.slice(1).map((digits) => Number(digits ?? NaN));
  const place = { x: x!, y: y! };
  return {
    place: Number.isNaN(farX) ? place : { ...place, far: { x: farX!, y: farY! } },
    words: line.slice(found[0].length),
  };
}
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
    pins: pins.map((pin, at) => ({ ...pin, words: readLine(own[at]!).words })),
  };
}

/**
 * The name of a picture with notes. It says how many they are: that is all that is left to know
 * them by once the app has started again, and the next number comes after them.
 */
export const nameOf = (notes: number) => (notes ? `annotated-${notes}.png` : "picture.png");
export const pinsIn = (name: string) => Number(/annotated-(\d+)\.png/.exec(name)?.[1] ?? 0);

/** The words once the picture at `had` is at `place`, after the others. */
const movedTo = (words: string, place: number, had: number | undefined) =>
  had
    ? words.replace(/\[Image (\d+)\]/g, (mark, digits: string) => {
        const own = Number(digits);
        if (own === had) return imageMark(place);
        return own > had ? imageMark(own - 1) : mark;
      })
    : words;

/** The words of the message box with a picture that has no notes: it is named as a paste names it. */
export function wordsWithout(words: string, place: number, had?: number): string {
  const moved = movedTo(words, place, had);
  const old = notesOf(place).exec(moved)?.[0].trim();
  if (old) return moved.replace(old, () => imageMark(place));
  return moved.includes(imageMark(place)) ? moved : moved + marksFor(place - 1, 1, moved);
}

/** The words of the message box with the notes. `had` is the place that the picture had there before. */
export function wordsWith(words: string, place: number, text: string, had?: number): string {
  const moved = movedTo(words, place, had);
  const old = notesOf(place).exec(moved)?.[0].trim();
  if (old) return moved.replace(old, () => text);
  const kept = moved.trim() === imageMark(place) ? "" : moved.trimEnd();
  return [kept, text].filter(Boolean).join("\n\n");
}
