import type { BLURS } from "./blurs.ts";
import type { FONTS } from "./fonts.ts";

/** What a page adds to a theme's flat colours. A phone's own app has no page, and shows the colours alone. */
export interface Lit {
  /** The two ends of the light around what has the keyboard. */
  light: readonly [string, string];
  /** The colour of the glass: darker than the page on a dark theme. */
  glass: string;
  /** How much of the wallpaper the glass hides, from 0 to 1. It hides more where words need it. */
  pane: number;
  radius: number;
  font: keyof typeof FONTS;
}

/** The themes the plugin adds, each with the four colours of a session's state. */
export interface Palette {
  id: keyof typeof BLURS;
  name: string;
  appearance: "dark" | "light";
  status: { needs: string; ready: string; working: string; failed: string };
  lit: Lit;
  colors: {
    background: string;
    foreground: string;
    raised: string;
    control: string;
    border: string;
    accent: string;
    mutedForeground: string;
    ring: string;
    sidebar: string;
    sidebarHover: string;
    sidebarSelected: string;
    surface3: string;
    surface4: string;
    foregroundExtraMuted: string;
  };
}

export const MOCHA: Palette = {
  id: "mocha",
  name: "Uraeda Mocha",
  appearance: "dark",
  status: { needs: "#fab387", ready: "#a6e3a1", working: "#89b4fa", failed: "#f38ba8" },
  lit: {
    light: ["#cba6f7", "#89b4fa"],
    glass: "#0e0e18",
    pane: 0.48,
    radius: 12,
    font: "slab",
  },
  colors: {
    // Catppuccin's own is #1e1e2e. The sheet of styles knows a theme by this colour, and another plugin
    // may bring the same Catppuccin: one shade apart, theirs stays as they made it.
    background: "#1e1e2f",
    foreground: "#cdd6f4",
    raised: "#282839",
    control: "#313244",
    border: "#3b3d52",
    accent: "#cba6f7",
    mutedForeground: "#b8bfdb",
    ring: "#6c7086",
    sidebar: "#181825",
    sidebarHover: "#24243a",
    sidebarSelected: "#313244",
    surface3: "#313244",
    surface4: "#585b70",
    foregroundExtraMuted: "#adb4d0",
  },
};

export const LATTE: Palette = {
  id: "latte",
  name: "Uraeda Latte",
  appearance: "light",
  status: { needs: "#dc5200", ready: "#2a821a", working: "#1e66f5", failed: "#d20f39" },
  lit: {
    light: ["#8839ef", "#1e66f5"],
    glass: "#f7f8fc",
    pane: 0.48,
    radius: 12,
    font: "slab",
  },
  colors: {
    background: "#eff1f6",
    foreground: "#34374f",
    raised: "#f8f9fb",
    control: "#dce0e8",
    border: "#ccd0da",
    accent: "#8839ef",
    mutedForeground: "#4b4e66",
    ring: "#9ca0b0",
    sidebar: "#e6e9ef",
    sidebarHover: "#dce0e8",
    sidebarSelected: "#ccd0da",
    surface3: "#dce0e8",
    surface4: "#bcc0cc",
    foregroundExtraMuted: "#53566d",
  },
};

/** Black liquid metal under a pink and a cyan light, with the letters of a machine. */
const NEON: Palette = {
  id: "neon",
  name: "Uraeda Neon",
  appearance: "dark",
  status: { needs: "#ffa24a", ready: "#4dfbad", working: "#48c6ff", failed: "#ff7285" },
  lit: {
    light: ["#ff4fc3", "#27e3ff"],
    glass: "#05050c",
    pane: 0.48,
    radius: 4,
    font: "chamfer",
  },
  colors: {
    background: "#0b0b16",
    foreground: "#e6ecff",
    raised: "#141429",
    control: "#1d1d38",
    border: "#2d2d55",
    accent: "#ff6fcf",
    mutedForeground: "#b9bfe6",
    ring: "#27e3ff",
    sidebar: "#09091a",
    sidebarHover: "#17172f",
    sidebarSelected: "#222244",
    surface3: "#222244",
    surface4: "#4a4a80",
    foregroundExtraMuted: "#abb1dc",
  },
};

/** A desert under dust: rose and gold on burnt brown. The accent is candle white, so orange stays a state. */
const EMBER: Palette = {
  id: "ember",
  name: "Uraeda Ember",
  appearance: "dark",
  status: { needs: "#ff9a4d", ready: "#b9d982", working: "#86bdea", failed: "#ff8277" },
  lit: {
    light: ["#ff7a8c", "#ffcb73"],
    glass: "#0f0806",
    pane: 0.48,
    radius: 14,
    font: "press",
  },
  colors: {
    background: "#1a1210",
    foreground: "#f6e9dc",
    raised: "#281c18",
    control: "#35261f",
    border: "#4a352b",
    accent: "#f5dcbc",
    mutedForeground: "#dcc7b7",
    ring: "#ffcb73",
    sidebar: "#150e0c",
    sidebarHover: "#2a1d18",
    sidebarSelected: "#3a2921",
    surface3: "#3a2921",
    surface4: "#6a4d3e",
    foregroundExtraMuted: "#d0b9a8",
  },
};

/** A tree of light in blossom, in a wet street at night: rose, iris, and foam on a violet that is nearly black. */
const SAKURA: Palette = {
  id: "sakura",
  name: "Uraeda Sakura",
  appearance: "dark",
  status: { needs: "#ffae5c", ready: "#8fe3b0", working: "#86cdf0", failed: "#ff8592" },
  lit: {
    light: ["#ff8fb4", "#b49bff"],
    glass: "#100c1b",
    pane: 0.48,
    radius: 9,
    font: "neon",
  },
  colors: {
    background: "#1a1626",
    foreground: "#ebe5fb",
    raised: "#241f35",
    control: "#2f2944",
    border: "#443b60",
    accent: "#f4b3cb",
    mutedForeground: "#cbc1e6",
    ring: "#b49bff",
    sidebar: "#14111f",
    sidebarHover: "#282139",
    sidebarSelected: "#372e50",
    surface3: "#372e50",
    surface4: "#645886",
    foregroundExtraMuted: "#beb3dc",
  },
};

/** A print in two inks, blue and fluorescent pink, on grey paper. */
const RISO: Palette = {
  id: "riso",
  name: "Uraeda Riso",
  appearance: "light",
  status: { needs: "#da4f00", ready: "#0d8551", working: "#2b6fe0", failed: "#dc2350" },
  lit: {
    light: ["#ff48b0", "#3247d8"],
    glass: "#f6f8f5",
    pane: 0.48,
    radius: 6,
    font: "print",
  },
  colors: {
    background: "#f1f3f0",
    foreground: "#1b2563",
    raised: "#fbfcfa",
    control: "#dde2e2",
    border: "#b7bfd8",
    accent: "#2f43d0",
    mutedForeground: "#404a80",
    ring: "#ff48b0",
    sidebar: "#e4e8e6",
    sidebarHover: "#d8dde0",
    sidebarSelected: "#c9d0dc",
    surface3: "#dbe0e4",
    surface4: "#aab3cc",
    foregroundExtraMuted: "#485187",
  },
};

/** How strong the light behind a row that needs the user is, where it starts. */
export const washOf = ({ appearance }: Palette) => (appearance === "dark" ? 0.1 : 0.08);

/** The colours of code. Paseo's own are too faint for its comments, and for yellow on a light block. */
export const CODE = {
  dark: {
    "#d7a3ea": ["keyword"],
    "#a3a9bb": ["comment", "meta"],
    "#a5d189": ["string", "regexp", "link", "diff-addition"],
    "#e0ae7c": ["number", "literal", "attribute", "property", "escape"],
    "#82c0f5": ["function", "definition", "heading"],
    "#e9c987": ["class", "type"],
    "#f2949c": ["tag", "diff-deletion"],
    "#c4cad6": ["variable", "punctuation"],
    "#74c8d3": ["operator"],
  },
  light: {
    "#86208a": ["keyword"],
    "#585b6c": ["comment", "meta"],
    "#23632a": ["string", "regexp", "link", "diff-addition"],
    "#784a00": ["number", "literal", "attribute", "property", "escape"],
    "#2350b8": ["function", "definition", "heading"],
    "#735000": ["class", "type"],
    "#a92c26": ["tag", "diff-deletion"],
    "#33353f": ["variable", "punctuation"],
    "#00597f": ["operator"],
  },
} as const;

/** The family of a theme's titles, as the page knows it. */
export const fontOf = ({ lit }: Palette) => `Uraeda ${lit.font}`;

export const PALETTES = [MOCHA, LATTE, SAKURA, NEON, EMBER, RISO];
