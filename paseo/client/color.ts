export type Channels = readonly number[];

/** The red, green, and blue of a colour. Themes give hex or rgb: anything else is null. */
export function channels(color: string): number[] | null {
  const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(color);
  if (hex) return hex.slice(1).map((part) => parseInt(part, 16));
  const rgb = /^rgba?\(([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/.exec(color);
  return rgb ? rgb.slice(1, 4).map(Number) : null;
}

/** A colour of the theme, thinned. */
export function thin(color: string, alpha: number): string {
  const parts = channels(color);
  return parts ? `rgba(${parts.join(", ")}, ${alpha})` : color;
}

/** `top` at a part of its strength, over `under`. */
export const over = (top: Channels, alpha: number, under: Channels): Channels =>
  top.map((part, index) => part * alpha + under[index]! * (1 - alpha));

/** How bright an eye sees a colour, from 0 to 1. */
const brightness = (parts: Channels) =>
  parts
    .map((part) => part / 255)
    .map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4))
    .reduce((sum, part, index) => sum + part * [0.2126, 0.7152, 0.0722][index]!, 0);

export function contrast(one: Channels, other: Channels) {
  const [low = 0, high = 0] = [brightness(one), brightness(other)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
}
