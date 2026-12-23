import type { PluginTheme } from "@getpaseo/plugin";
import { Platform, type PressableStateCallbackType } from "react-native";
import type { State } from "./state";

export type Theme = PluginTheme;

/** Paseo's own colours for a session's dot, which a plugin's theme leaves out. */
const DOTS = {
  dark: { needs: "#db932e", ready: "#35c264", working: "#5caaf6", failed: "#f7796d" },
  light: { needs: "#b37824", ready: "#299f51", working: "#268ae0", failed: "#f12e2f" },
};

export function isDark(theme: Theme): boolean {
  const [red = 0, green = 0, blue = 0] = channels(theme.colors.surface0) ?? [];
  return red * 0.3 + green * 0.6 + blue * 0.1 < 128;
}

export function dotColor(theme: Theme, state: State): string {
  return state === "quiet"
    ? theme.colors.foregroundMuted
    : DOTS[isDark(theme) ? "dark" : "light"][state];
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
