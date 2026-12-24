import { channels, type Channels, contrast, over } from "./color.ts";
import { CODE, type Palette, washOf } from "./palettes.ts";

/** How much of its own colour a card on a pane has, and a row under the pointer or open. */
export const CARD = 0.6;
export const ROW = 0.75;
/**
 * How much of the words' colour a row of the sidebar has under the pointer or open. A session that
 * works lies on a card, which has some at rest already: the rest is added, and no row is brighter.
 */
export const LIFT = { over: 0.05, open: 0.09 };
export const SESSION = { rest: 0.05, over: 0.03, open: 0.04 };
/** How much white the words of a part that failed take on a dark theme, to be read on that card. */
export const PALER = 0.28;
/** The second line of that card at rest, on a dark theme. */
export const FAINT = 0.85;
/** A pill floats over the words of a chat: it hides them, and lets their shade through. */
export const PILLS = 0.8;
/** The light that lies across the top left of a pane, in white. */
export const sheenOf = ({ appearance }: Palette) => (appearance === "dark" ? 0.05 : 0.35);

const parse = (color: string): Channels => channels(color) ?? [0, 0, 0];

/** All that words are read on, when the glass lies on these colours of a wallpaper. */
function surfaces(palette: Palette, spots: readonly string[], tint: number) {
  const { colors, status, lit } = palette;
  const plain = spots.map((spot) => over(parse(lit.glass), tint, parse(spot)));
  const pane = [...plain, ...plain.map((one) => over([255, 255, 255], sheenOf(palette), one))];
  const lying = (color: string, alpha: number) => pane.map((one) => over(parse(color), alpha, one));
  return {
    pane,
    waiting: lying(status.needs, washOf(palette)),
    row: [...lying(colors.sidebarSelected, ROW), ...lying(colors.sidebarHover, ROW)],
    card: lying(colors.raised, CARD),
    well: lying(colors.raised, CARD).map((one) => over(parse(colors.background), CARD, one)),
    block: lying(colors.control, CARD),
  };
}

/** The words that are too faint on some surface, with what they have and what they need. */
export function tooFaint(palette: Palette, spots: readonly string[], tint: number): string[] {
  const { colors, status, appearance } = palette;
  const dark = appearance === "dark";
  const found: string[] = [];
  for (const [place, on] of Object.entries(surfaces(palette, spots, tint))) {
    const check = (name: string, color: Channels, goal: number) => {
      const least = Math.min(...on.map((one) => contrast(color, one)));
      if (least < goal) found.push(`${name} on ${place}: ${least.toFixed(2)} of ${goal}`);
    };
    if (place === "block") {
      for (const [color, [name]] of Object.entries(CODE[appearance]))
        check(`code, ${name}`, parse(color), 4.5);
      check("text", parse(colors.foreground), 7);
      continue;
    }
    check("text", parse(colors.foreground), 7);
    check("muted", parse(colors.mutedForeground), 4.5);
    check("faint", parse(colors.foregroundExtraMuted), 4.5);
    for (const [state, color] of Object.entries(status)) {
      if (place === "waiting" && state !== "needs") continue;
      // On a light theme a state's words are darkened, as `inkColor` does.
      const ink = parse(color).map((part) => (dark ? part : Math.round(part * 0.66)));
      check(`${state} words`, ink, 4.5);
      // A dot always has its words beside it: on a light theme it stays a clear orange, not a brown.
      check(`${state} dot`, parse(color), dark ? 4.5 : 2.5);
    }
  }
  return found;
}

/** How thick the glass is: as the theme wants it, or more, until every word on it can be read. */
export function tintOf(palette: Palette, spots: readonly string[]): number {
  for (let tint = palette.lit.pane; tint < 1; tint += 0.01)
    if (!tooFaint(palette, spots, tint).length) return Number(tint.toFixed(2));
  return 1;
}
