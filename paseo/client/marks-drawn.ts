import { imageMark } from "./image-marks.ts";

export interface Point {
  x: number;
  y: number;
}
export interface Size {
  width: number;
  height: number;
}
export type Tool = "box" | "arrow" | "pen";
/** Its number is its place among the marks, so it follows when one before it goes. */
export interface Mark {
  id: number;
  /** `pin` is a press with no drag: its number alone shows the place. */
  kind: Tool | "pin";
  /** In the picture's own pixels. A box has two corners, and an arrow its tail and its head. */
  points: readonly Point[];
}

/** How thick a line is, and how large a number: the same to the eye on a small picture and a large one. */
export function sizesFor({ width, height }: Size) {
  const long = Math.max(width, height);
  return { line: Math.max(2, long / 320), badge: Math.max(9, long / 64) };
}

const clamp = (value: number, most: number) => Math.min(Math.max(value, 0), most);
/** A place that a finger left the picture from counts as its edge. */
export const inside = ({ x, y }: Point, { width, height }: Size): Point => ({
  x: clamp(x, width),
  y: clamp(y, height),
});

const apart = (one: Point, other: Point) => Math.hypot(one.x - other.x, one.y - other.y);

/** What a drag draws. `least` is how far one goes before it is more than a press. */
export function markOf(id: number, tool: Tool, drag: readonly Point[], least: number): Mark | null {
  const [from] = drag;
  const to = drag.at(-1);
  if (!from || !to) return null;
  if (drag.every((point) => apart(from, point) < least)) return { id, kind: "pin", points: [from] };
  if (tool === "pen") return { id, kind: tool, points: thinned(drag, least / 3) };
  return { id, kind: tool, points: [from, to] };
}

/** A pen says a hundred places a second: those that add nothing to the line go. */
function thinned(points: readonly Point[], least: number): Point[] {
  const kept: Point[] = [];
  for (const point of points) {
    const last = kept.at(-1);
    if (!last || apart(last, point) >= least) kept.push(point);
  }
  return kept;
}

export function boxOfMark({ points }: Mark): Point & Size {
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/** Where the number goes: a corner of a box, and the start of a line. All of it stays in the picture. */
export function badgeAt(mark: Mark, size: Size): Point {
  const { badge } = sizesFor(size);
  const { x, y } = mark.kind === "box" ? boxOfMark(mark) : mark.points[0]!;
  return {
    x: Math.max(badge, Math.min(x, size.width - badge)),
    y: Math.max(badge, Math.min(y, size.height - badge)),
  };
}

/** The two ends of an arrow's head. A short arrow has a smaller one. */
export function headOf(from: Point, to: Point, line: number): [Point, Point] {
  const long = Math.min(line * 6, apart(from, to) * 0.6);
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const end = (turn: number) => ({
    x: to.x - long * Math.cos(angle + turn),
    y: to.y - long * Math.sin(angle + turn),
  });
  return [end(0.5), end(-0.5)];
}

/**
 * What the agent reads about a picture with marks: the numbers are the ones drawn on it, which
 * start after 1 on a picture that came with marks of its own.
 */
export function notesText(place: number, notes: readonly string[], first = 1): string {
  const lines = notes.map(
    (note, index) => `${first + index}. ${note.replace(/\s+/g, " ").trim() || "(no note)"}`,
  );
  return [`${imageMark(place)} with my numbered marks:`, ...lines].join("\n");
}

/** The notes that the words have on a picture already: its marks are in it, with their numbers. */
export function notesIn(words: string, place: number): { first: number; notes: string[] } | null {
  const [, after = ""] = words.split(`${notesText(place, [])}\n`);
  const first = Number(/^\d+(?=\. )/.exec(after)?.[0] ?? 0);
  const notes: string[] = [];
  for (const line of after.split("\n")) {
    const start = `${first + notes.length}. `;
    if (!line.startsWith(start)) break;
    notes.push(line.slice(start.length));
  }
  return notes.length ? { first, notes } : null;
}

/**
 * The name of a picture with marks. It says how many they are: that is all that is left to know
 * them by once the app has started again, and the next number comes after them.
 */
export const nameOf = (marks: number) => `annotated-${marks}.png`;
export const marksIn = (name: string) => Number(/annotated-(\d+)\.png/.exec(name)?.[1] ?? 0);

/**
 * The words of the message box with the notes. `had` is what a picture that is drawn on again was:
 * its place, which the new one takes over, and the notes that it had.
 */
export function wordsWith(
  words: string,
  place: number,
  notes: readonly string[],
  had?: { place: number; notes: readonly string[] },
  first = 1,
): string {
  const text = notesText(place, notes, first);
  const moved = had
    ? words.replace(/\[Image (\d+)\]/g, (mark, digits: string) => {
        const own = Number(digits);
        if (own === had.place) return imageMark(place);
        return own > had.place ? imageMark(own - 1) : mark;
      })
    : words;
  const old = had?.notes.length ? notesText(place, had.notes, first) : null;
  if (old && moved.includes(old)) return moved.replace(old, () => text);
  const kept = moved.trim() === imageMark(place) ? "" : moved.trimEnd();
  return [kept, text].filter(Boolean).join("\n\n");
}
