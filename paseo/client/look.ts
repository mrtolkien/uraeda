import type { PluginTheme } from "@getpaseo/plugin";
import { Platform, type PressableStateCallbackType } from "react-native";
import { channels, contrast, over, thin } from "./color.ts";
import { CARD, FAINT, PALER } from "./glass.ts";
import { fontOf, LATTE, MOCHA, type Palette, PALETTES } from "./palettes.ts";
import type { State } from "./state.ts";

export { thin };

export type Theme = PluginTheme;

const themes = new Map<string, Theme>();
/** One object for one look: Paseo makes a new one at each drawing, and all that takes it is drawn again. */
export function steady(theme: Theme): Theme {
  const key = JSON.stringify(theme);
  const known = themes.get(key);
  if (known) return known;
  themes.set(key, theme);
  return theme;
}

export function isDark(theme: Theme): boolean {
  const [red = 0, green = 0, blue = 0] = channels(theme.colors.surface0) ?? [];
  return red * 0.3 + green * 0.6 + blue * 0.1 < 128;
}

/** The active theme, when it is one of ours. */
export function ours(theme: Theme): Palette | undefined {
  const surface = channels(theme.colors.surface0)?.join();
  return PALETTES.find((palette) => channels(palette.colors.background)?.join() === surface);
}

/** A state's colour: the active theme's when it is one of ours, or else Catppuccin's. */
export function dotColor(theme: Theme, state: State): string {
  if (state === "quiet") return theme.colors.foregroundMuted;
  return (ours(theme) ?? (isDark(theme) ? MOCHA : LATTE)).status[state];
}

/** Under a whole view: nothing on a page that our sheet lights, where the pane and its ground show. */
export const pageColor = (theme: Theme) =>
  Platform.OS === "web" && ours(theme) ? "transparent" : theme.colors.surface0;

/** Under what lies on a view: on a page that our sheet lights, the glass shows a little through it. */
export const cardColor = (theme: Theme) =>
  Platform.OS === "web" && ours(theme) ? thin(theme.colors.surface1, CARD) : theme.colors.surface1;

/** Under a field or a choice in a card: glass too, a little deeper than the card. */
export const wellColor = (theme: Theme) =>
  Platform.OS === "web" && ours(theme) ? thin(theme.colors.surface0, CARD) : theme.colors.surface0;

/** The letters of a title. A phone's own app cannot load them, and keeps its own. */
export function titleFont(theme: Theme) {
  const own = Platform.OS === "web" ? ours(theme) : undefined;
  return own ? { fontFamily: `"${fontOf(own)}", var(--paseo-ui-font)` } : null;
}

/** A light around what is lit, on a dark theme: on a light one it would be a stain. */
export const glowOf = (theme: Theme, color: string, reach: number) =>
  isDark(theme) ? { boxShadow: `0 0 ${reach}px ${thin(color, 0.55)}` } : null;

/** The same colour for words: on a light theme it is darkened, so that small text can be read. */
export function inkColor(theme: Theme, state: State): string {
  const color = dotColor(theme, state);
  if (state === "quiet" || isDark(theme)) return color;
  const from = channels(color);
  return from ? `rgb(${from.map((part) => Math.round(part * 0.66)).join(", ")})` : color;
}

/** The words of a part that failed. They are small, and the row can be open: on a dark theme they are paler. */
export function failedInk(theme: Theme): string {
  const from = isDark(theme) && channels(dotColor(theme, "failed"));
  if (!from) return inkColor(theme, "failed");
  return `rgb(${over([255, 255, 255], PALER, from).map(Math.round).join(", ")})`;
}

/**
 * The accent for words, icons, and lines. Paseo's dark themes have one dark enough to carry white
 * text: it is taken towards the colour of the text until it can be read.
 */
export function accentInk({ colors }: Theme): string {
  const accent = channels(colors.accent);
  const text = channels(colors.foreground);
  const surface = channels(colors.surface0);
  if (!accent || !text || !surface) return colors.accent;
  for (let part = 0; part < 1; part += 0.05) {
    const mixed = accent.map((from, index) => Math.round(from + (text[index]! - from) * part));
    if (contrast(mixed, surface) >= 4.5) return `rgb(${mixed.join(", ")})`;
  }
  return colors.foreground;
}

/** The theme with all its words muted, for what asks for nothing: weight alone then ranks them. */
export const hushed = ({ colors, ...theme }: Theme): Theme => ({
  ...theme,
  colors: { ...colors, foreground: colors.foregroundMuted },
});

/**
 * The theme for the line under a title that is itself muted: a size smaller, and fainter at rest on
 * a dark theme. On a lighter ground, small words in a fainter grey cannot be read.
 */
export function under(theme: Theme, rests: boolean): Theme {
  const { foregroundMuted } = theme.colors;
  return {
    ...theme,
    fontSize: theme.fontSize && { ...theme.fontSize, sm: size(theme).small - 1 },
    colors: {
      ...theme.colors,
      foregroundMuted: isDark(theme) && rests ? thin(foregroundMuted, FAINT) : foregroundMuted,
    },
  };
}

export const size = (theme: Theme) => ({
  small: theme.fontSize?.sm ?? 12,
  base: theme.fontSize?.base ?? 14,
  content: theme.fontSize?.content ?? 15,
});

/** What the machine says: a branch, a time, a count, a letter to pick. */
export const MONO = Platform.select({
  ios: "Menlo",
  web: "ui-monospace, Menlo, monospace",
  default: "monospace",
});

/**
 * Rank is said by size, weight and font, since colour is kept for state: what a thing is, its
 * parts, the parts of those, their text, and what is only looked up.
 */
export function type(theme: Theme) {
  const { base } = size(theme);
  const { foreground, foregroundMuted } = theme.colors;
  const step = (by: number, lineHeight: number, fontWeight: "400" | "600" | "700") => ({
    color: foreground,
    fontSize: base + by,
    lineHeight,
    fontWeight,
  });
  return {
    h1: { ...step(9, 30, "700"), letterSpacing: -0.3, ...titleFont(theme) },
    title: { ...step(5, 26, "700"), letterSpacing: -0.2 },
    h2: { ...step(3, 24, "700"), ...titleFont(theme) },
    h3: step(1, 21, "600"),
    body: step(0, 21, "400"),
    quiet: { ...step(0, 21, "400"), color: foregroundMuted },
    meta: { ...step(-2, 16, "400"), color: foregroundMuted },
    fact: { ...step(-2, 16, "400"), color: foregroundMuted, fontFamily: MONO },
  };
}

export const nativeDriver = Platform.OS !== "web";

/** React Native's own type leaves out `hovered`, which the web gives. */
export type Press = PressableStateCallbackType & { hovered?: boolean };
