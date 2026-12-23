import type { PluginTheme } from "@getpaseo/plugin";
import { Platform, type PressableStateCallbackType } from "react-native";
import { LATTE, MOCHA, PALETTES } from "./palettes";
import type { State } from "./state";

export type Theme = PluginTheme;

export function isDark(theme: Theme): boolean {
  const [red = 0, green = 0, blue = 0] = channels(theme.colors.surface0) ?? [];
  return red * 0.3 + green * 0.6 + blue * 0.1 < 128;
}

/** A state's colour: the active theme's when it is one of ours, or else Catppuccin's. */
export function dotColor(theme: Theme, state: State): string {
  if (state === "quiet") return theme.colors.foregroundMuted;
  const surface = channels(theme.colors.surface0)?.join();
  const own = PALETTES.find((palette) => channels(palette.colors.background)?.join() === surface);
  return (own ?? (isDark(theme) ? MOCHA : LATTE)).status[state];
}

/** The same colour for words: on a light theme it is darkened, so that small text can be read. */
export function inkColor(theme: Theme, state: State): string {
  const color = dotColor(theme, state);
  if (state === "quiet" || isDark(theme)) return color;
  const from = channels(color);
  return from ? `rgb(${from.map((part) => Math.round(part * 0.66)).join(", ")})` : color;
}

/** A colour of the theme, thinned. Themes give hex or rgb: anything else stays as it is. */
export function thin(color: string, alpha: number): string {
  const parts = channels(color);
  return parts ? `rgba(${parts.join(", ")}, ${alpha})` : color;
}

function channels(color: string): number[] | null {
  const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(color);
  if (hex) return hex.slice(1).map((part) => parseInt(part, 16));
  const rgb = /^rgba?\(([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/.exec(color);
  return rgb ? rgb.slice(1, 4).map(Number) : null;
}

export const size = (theme: Theme) => ({
  small: theme.fontSize?.sm ?? 12,
  base: theme.fontSize?.base ?? 14,
  content: theme.fontSize?.content ?? 15,
});

export const nativeDriver = Platform.OS !== "web";

/** React Native's own type leaves out `hovered`, which the web gives. */
export type Press = PressableStateCallbackType & { hovered?: boolean };
