/** The themes the plugin adds, each with the four colours of a session's state. */
export interface Palette {
  id: string;
  name: string;
  appearance: "dark" | "light";
  status: { needs: string; ready: string; working: string; failed: string };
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
  colors: {
    background: "#1e1e2e",
    foreground: "#cdd6f4",
    raised: "#282839",
    control: "#313244",
    border: "#3b3d52",
    accent: "#cba6f7",
    mutedForeground: "#a6adc8",
    ring: "#6c7086",
    sidebar: "#181825",
    sidebarHover: "#24243a",
    sidebarSelected: "#313244",
    surface3: "#313244",
    surface4: "#585b70",
    foregroundExtraMuted: "#8f95b2",
  },
};

export const LATTE: Palette = {
  id: "latte",
  name: "Uraeda Latte",
  appearance: "light",
  status: { needs: "#fe640b", ready: "#40a02b", working: "#1e66f5", failed: "#d20f39" },
  colors: {
    background: "#eff1f5",
    foreground: "#4c4f69",
    raised: "#f8f9fb",
    control: "#dce0e8",
    border: "#ccd0da",
    accent: "#8839ef",
    mutedForeground: "#6c6f85",
    ring: "#9ca0b0",
    sidebar: "#e6e9ef",
    sidebarHover: "#dce0e8",
    sidebarSelected: "#ccd0da",
    surface3: "#dce0e8",
    surface4: "#bcc0cc",
    foregroundExtraMuted: "#7c7f93",
  },
};

export const ROSE: Palette = {
  id: "rose-pine",
  name: "Uraeda Rosé Pine",
  appearance: "dark",
  status: { needs: "#f6c177", ready: "#9ccfd8", working: "#3e8fb0", failed: "#eb6f92" },
  colors: {
    background: "#191724",
    foreground: "#e0def4",
    raised: "#1f1d2e",
    control: "#26233a",
    border: "#35324a",
    accent: "#c4a7e7",
    mutedForeground: "#908caa",
    ring: "#6e6a86",
    sidebar: "#14121e",
    sidebarHover: "#21202e",
    sidebarSelected: "#2a273f",
    surface3: "#26233a",
    surface4: "#524f67",
    foregroundExtraMuted: "#817d9b",
  },
};

export const DAWN: Palette = {
  id: "rose-pine-dawn",
  name: "Uraeda Rosé Pine Dawn",
  appearance: "light",
  status: { needs: "#ea9d34", ready: "#56949f", working: "#286983", failed: "#b4637a" },
  colors: {
    background: "#faf4ed",
    foreground: "#575279",
    raised: "#fffaf3",
    control: "#f2e9e1",
    border: "#dfdad9",
    accent: "#907aa9",
    mutedForeground: "#797593",
    ring: "#9893a5",
    sidebar: "#f4ede8",
    sidebarHover: "#efe6df",
    sidebarSelected: "#e4dcd8",
    surface3: "#f2e9e1",
    surface4: "#cecacd",
    foregroundExtraMuted: "#8c889f",
  },
};

export const PALETTES = [MOCHA, LATTE, ROSE, DAWN];
