import { BLURS } from "./blurs.ts";
import { thin } from "./color.ts";
import { FONTS } from "./fonts.ts";
import { CARD, PILLS, ROW, sheenOf, tintOf } from "./glass.ts";
import { CODE, fontOf, type Palette, PALETTES, washOf } from "./palettes.ts";

/** The space around a pane, where the ground shows. */
const GAP = 8;
/** The middle of the head of a pane, from the top of the window. Paseo's heads are 36 high. */
export const HEAD_LINE = GAP + 18;
/** The animation of nothing that starts when a theme of ours comes in use. */
export const DRESSED = "uraeda-dressed-";

/**
 * A little grain. A screen has 256 steps of each colour, and the glass has few of them: with none, each
 * step shows as a line. So it lies under the tint, which rounds the colours once more.
 */
const GRAIN = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="1.3" numOctaves="3" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 1.6 -.5"/></filter><rect width="240" height="240" filter="url(#n)" opacity=".06"/></svg>',
)}")`;

const inUse = ({ colors }: Palette) => `@container style(--colors-surface0: ${colors.background})`;

const codeOf = ({ appearance }: Palette) =>
  Object.entries(CODE[appearance])
    .flatMap(([color, parts]) => parts.map((part) => `--colors-syntax-${part}: ${color};`))
    .join(" ");

/**
 * What tells a theme from the others, as variables. Paseo keeps the colours of the theme in use in
 * variables of its own: a theme of ours is known by the first of them.
 */
function tokens(palette: Palette) {
  const { colors, lit, status, appearance } = palette;
  const [one, other] = lit.light;
  const dark = appearance === "dark";
  return `@keyframes ${DRESSED}${palette.id} {}
${inUse(palette)} {
  body {
    animation: ${DRESSED}${palette.id} 1ms;
    --ura-lit: 1;
    --ura-dark: ${dark ? 1 : 0};
    --ura-page: ${colors.background};
    --ura-blur: url("data:image/webp;base64,${BLURS[palette.id].data}");
    --ura-tint: ${thin(lit.glass, tintOf(palette, BLURS[palette.id].spots))};
    --ura-sheen: rgba(255, 255, 255, ${sheenOf(palette)});
    --ura-card: ${thin(colors.raised, CARD)};
    --ura-block: ${thin(colors.control, CARD)};
    --ura-well: ${thin(colors.background, CARD)};
    --ura-pill: ${thin(colors.raised, PILLS)};
    --ura-pill-hover: ${thin(colors.control, PILLS)};
    --ura-hover: ${thin(colors.sidebarHover, ROW)};
    --ura-open: ${thin(colors.sidebarSelected, ROW)};
    --ura-line: ${dark ? "rgba(255, 255, 255, .1)" : thin(colors.foreground, 0.12)};
    --ura-blend: ${dark ? "lighten" : "darken"};
    --ura-rest: ${colors.border};
    --ura-one: ${one};
    --ura-other: ${other};
    --ura-halo-one: ${thin(one, dark ? 0.5 : 0.28)};
    --ura-halo-other: ${thin(other, dark ? 0.5 : 0.28)};
    --ura-lamp: ${thin(colors.accent, dark ? 0.75 : 0.45)};
    --ura-lip: ${dark ? "rgba(255, 255, 255, .16)" : "rgba(255, 255, 255, .9)"};
    --ura-shade: ${dark ? "rgba(0, 0, 0, .6)" : thin(colors.foreground, 0.16)};
    --ura-needs: ${status.needs};
    --ura-needs-wash: ${thin(status.needs, washOf(palette))};
    --ura-needs-none: ${thin(status.needs, 0)};
    --ura-working: ${status.working};
    --ura-radius: ${lit.radius}px;
    --ura-font: "${fontOf(palette)}", var(--paseo-ui-font);
    --colors-surface-selected: ${colors.sidebarSelected};
    ${codeOf(palette)}
  }
}`;
}

/*
 * What stands before a space or a `>` never has a `:has()`: each node that comes on the page, as with
 * every word an agent writes, would make the browser look again at the style of the whole page, 25 ms
 * of a long chat. The box itself takes one at little cost: it says where one is, in `--ura-in`, and a
 * style query styles what is in it.
 */
const SHELL = '[data-testid="wide-shell"]';
const NARROW = '[data-testid="compact-shell"]';
const ANY = `:is(${SHELL}, ${NARROW})`;
const SIDEBAR = '[data-testid="agent-list-panel"]';
const PANE = '[data-testid^="workspace-pane-"]';
/** The files and changes of a workspace, beside its panes. */
const SIDE = '[data-testid="file-explorer-panel"]';
const TERMINAL = '[data-testid="terminal-surface"]';
const EMPTY = '[data-testid="new-workspace-header"]';
/** A page on a narrow window, inside the box that slides it in, whose colour is always the same grey. */
const SLIDE = '[style^="background-color: rgb(242, 242, 242)"]';
const SCREEN = `${SLIDE} > div > [style^="background-color"]`;
const TITLE = 'div:has(+ [data-testid="new-workspace-ref-picker-row"])';
const COMPOSER = '[data-testid="message-input-root"] > div > div > div:first-child';
/** On a Mac, Paseo lays the button of the sidebar over the page, beside the buttons of the window. */
const TOGGLE = '[style*="display: contents"] > div:has(> [data-testid="menu-button"])';
/** Every page of Paseo has one, also the pages that this sheet does not know. */
const HEAD = '[data-testid="composer-dock-header"]';
/** On a Mac, the button of the files lies over the page too, in the corner of the window. */
const FILES = `div:not(${HEAD} *, ${SIDE} *):has(> [data-testid="workspace-explorer-toggle"])`;

/** The panes of Paseo's other pages: the settings have two, and the others are one under their head. */
const SETTINGS = '[data-testid="settings-sidebar"]';
const DETAIL = '[data-testid="settings-detail-pane"]';
const OTHER = `:is(${DETAIL}, div:not(${PANE}, ${PANE} div, ${DETAIL} div):has(> ${HEAD}):not(:has(${PANE})))`;
/** The head of a workspace whose panes are side by side: it is a bar of its own, over them. */
const BAR = `${HEAD}:has(~ ${PANE}, ~ * ${PANE})`;
/** What scrolls under nothing but its own words: the messages of a chat, and Paseo's other pages. */
const FLOW = `:is([data-testid="agent-chat-scroll"], ${SETTINGS}, ${OTHER}, ${SCREEN}:not(:has(${PANE}, ${EMPTY})))`;
/** The small buttons that float over a chat. */
const PILL = `:is([data-testid="composer-track-scroll"] :is(button, [role="button"]), [data-testid="scroll-to-bottom-button"])`;
/** What opens over the panes: menus, lists to choose from, the Command Center, and what hides a chat. */
const OVER = `:is(${[
  '[role="menu"]',
  '[data-testid$="-menu-content"]',
  '[data-testid="combobox-desktop-container"]',
  '[data-testid="command-center-panel"]',
  '[data-testid="composer-autocomplete-popover"] > *',
  '[data-testid^="chat-outline-"]:not([data-testid$="-rail"])',
  '[data-testid="agent-history-overlay"]',
  '[data-testid="agent-archiving-overlay"]',
].join(", ")})`;
/** The box around the title, the pickers, and the field of the empty page. */
const FORM = 'div:has(> div > div > [data-testid="new-workspace-ref-picker-row"])';
/** The width that it lies in. */
const AROUND = 'div:has(> div > div > div > [data-testid="new-workspace-ref-picker-row"])';

/**
 * The glass. It shows the small blurred copy, laid as the wallpaper is, so that it looks like what
 * lies behind it: nothing is blurred while the page is drawn, and its darkest and brightest colours
 * are known.
 */
const glass = (still: "fixed" | "scroll") => `
  background: linear-gradient(135deg, var(--ura-sheen), transparent 34%), linear-gradient(var(--ura-tint), var(--ura-tint)),
    ${GRAIN}, var(--ura-blur) center / cover ${still}, var(--ura-page) !important;`;
/** A field on a pane, with the two lights in its border: the glass goes on in it, and hides them. */
const FIELD = `
  background: linear-gradient(var(--ura-card), var(--ura-card)) padding-box,
    ${GRAIN} padding-box, linear-gradient(var(--ura-tint), var(--ura-tint)) padding-box, var(--ura-blur) center / cover fixed padding-box,
    linear-gradient(100deg, var(--ura-one), var(--ura-other)) border-box !important;`;
const EDGE = `
  border-radius: var(--ura-radius);
  box-shadow: 0 0 0 1px var(--ura-line), inset 0 1px 0 var(--ura-lip), 0 14px 36px -14px var(--ura-shade);`;

/** One wallpaper under the whole window, with panes of glass over it. */
const ROOM = `
#root { background: var(--ura-blur) center / cover; }
/* Paseo paints the page's colour many times, one box in the other: the wallpaper shows once none does. */
${ANY} {
  --colors-surface0: transparent;
  --colors-background: transparent;
  --colors-surface-sidebar: transparent;
  --colors-surface-workspace: transparent;
  --colors-surface-sidebar-hover: var(--ura-hover);
  --colors-surface-sidebar-selected: var(--ura-open);
  --colors-surface-selected: var(--ura-open);
  background: none;
}
/* A card is of glass only where nothing passes under it: what floats over a chat is solid, or frosted. */
${ANY} ${FLOW} { --colors-surface1: var(--ura-card); --colors-surface2: var(--ura-block); }
#root div:has(${ANY}), ${ANY} div:not(${PANE}, ${SIDE}, ${OTHER}):has(${HEAD}, ${EMPTY}),
${ANY} ${SLIDE}, ${NARROW} ${SCREEN}:has(${EMPTY}) { background-color: transparent !important; }
/* A table writes the flat colours of the theme on its rows. */
${ANY} table thead tr { background-color: var(--ura-block) !important; }
${ANY} table tbody tr { background-color: var(--ura-card) !important; }
${ANY} table tbody tr:nth-child(odd) { background-color: var(--ura-well) !important; }
/* What passes under a pill shows as a soft shade, never as words. They are small, so the blur costs little. */
${ANY} ${PILL} {
  --colors-surface1: var(--ura-pill);
  --colors-surface2: var(--ura-pill-hover);
  backdrop-filter: blur(5px);
}
/* A few buttons write their words in the page's colour, and so does the search in a chat. */
${ANY} :is(button, [role="button"], [data-testid="agent-chat-scroll"] [dir="auto"]) { --colors-surface0: var(--ura-page); }
:is(${PANE}, ${SIDE}), ${SHELL} :is(${SETTINGS}, ${OTHER}, ${BAR}), ${NARROW} ${SCREEN}:not(:has(${EMPTY})), ${OVER} {${glass("fixed")}
}
/* On a wide window the panes lie on the wallpaper. A narrow one gives them all its width. */
${SHELL} :is(${PANE}, ${SIDE}, ${SETTINGS}, ${OTHER}, ${BAR}) {
  margin: ${GAP}px;${EDGE}
}
${SHELL} ${SIDE} { margin-left: 0 !important; }
/* Side by side, each pane has a half of the space between two. */
${SHELL} ${BAR} { margin-bottom: 0 !important; --ura-in: bar; }
${SHELL} ${BAR} ~ div { padding: ${GAP / 2}px; --ura-in: split; }
@container style(--ura-in: bar) { ${SHELL} ${HEAD} > div > div > div { border-bottom-color: transparent; } }
@container style(--ura-in: split) { ${SHELL} ${PANE} { margin: ${GAP / 2}px !important; } }
${SHELL} ${SETTINGS} { margin-right: 0 !important; border-right-width: 0; }
${SHELL} :is(${SETTINGS}, ${OTHER}), ${SIDE}, ${SHELL} ${PANE}:has(${TERMINAL}) { overflow: hidden; }
/* A terminal paints its own ground, in the colour of the page: the glass shows where that is all there is. */
${ANY} div:has(> ${TERMINAL}) { padding: 6px 0 0 8px; }
${ANY} ${PANE}:has(${TERMINAL}) { isolation: isolate; }
${ANY} ${PANE} > div:has(${TERMINAL}) { mix-blend-mode: var(--ura-blend); }
${SHELL} ${SIDEBAR} { padding: ${GAP}px 0 ${GAP}px ${GAP}px; }
${SHELL} ${SIDEBAR} > div {${glass("fixed")}${EDGE}
  overflow: hidden;
}
/* The panes are lower than Paseo's flat heads, and \`placeLights\` moves the buttons of the window as much. */
${SHELL} ${TOGGLE} { margin-top: ${GAP - 1}px; }
${SHELL} ${FILES} { translate: -${GAP}px ${GAP}px; }
/* On the empty page no pane is under it once the sidebar is closed: it has a small one, with the window's buttons. */
${SHELL}:has(${EMPTY}) { --ura-in: empty; }
@container style(--ura-in: empty) {
  ${SHELL} ${TOGGLE}:has(> [aria-expanded="false"])::before {
    content: "";
    position: absolute;
    inset: 0 4px 0 ${GAP}px;
    z-index: -1;${glass("fixed")}${EDGE}
  }
}
${SHELL} ${EMPTY} [data-testid="menu-button"] {${glass("fixed")}${EDGE}
  left: ${GAP}px;
  top: ${GAP}px;
}
${SIDEBAR} > div, ${SIDEBAR} > div > div, ${SIDEBAR} > div > div > div { border-right-color: transparent; }
/* The panel is wider than its form where there is room, and keeps the gap to the sidebar and the window's edge. */
${SHELL} ${AROUND} { container-type: inline-size; }
/* It lies low, so that what grows or shines in the wallpaper is seen over it. A long draft takes this space back. */
${SHELL} ${AROUND}::before { content: ""; flex: 7 1 0; }
${SHELL} ${AROUND}::after { content: ""; flex: 3 1 0; }
${SHELL} ${FORM}::before {
  content: "";
  position: absolute;
  inset: -24px calc(-1 * clamp(-${GAP}px, (100cqw - 100%) / 2 - ${GAP}px, 14px)) -22px;
  z-index: -1;${glass("fixed")}${EDGE}
}
/* On a narrow window the sidebar fills it, and the empty page lies on the wallpaper itself. */
${NARROW} ${SIDEBAR} > div > div > div { background: none !important; }
${NARROW} ${EMPTY} {${glass("fixed")}
  box-shadow: 0 1px 0 var(--ura-line);
}
${NARROW} [data-testid="new-workspace-ref-picker-row"] :is(button, [role="button"]) {${glass("fixed")}${EDGE}
}
${NARROW} ${SIDEBAR} > div {${glass("scroll")}
}
/* The gap already parts two panes: the line between them shows under the pointer. */
[data-testid="workspace-split-resize-handle"]:not(:hover, :active) { background-color: transparent !important; }
`;

/** The light says where the keys go. It comes and goes, and never moves by itself. */
const LIGHT = `
${COMPOSER} {
  border-color: var(--ura-rest) !important;
  border-radius: calc(var(--ura-radius) + 4px) !important;${FIELD}
  box-shadow: inset 0 1px 0 var(--ura-lip), 0 8px 24px -14px var(--ura-shade);
  transition: border-color 300ms ease-out, box-shadow 300ms ease-out !important;
}
${COMPOSER}:focus-within {
  border-color: transparent !important;
  box-shadow: inset 0 1px 0 var(--ura-lip), -5px 0 20px -6px var(--ura-halo-one), 5px 0 20px -6px var(--ura-halo-other),
    0 0 26px -12px var(--ura-halo-one);
}
[data-testid="uraeda-field"]:focus-within {
  border-color: transparent !important;${FIELD}
  box-shadow: -4px 0 14px -5px var(--ura-halo-one), 4px 0 14px -5px var(--ura-halo-other);
}
/* A terminal has no field of its own to light, so its pane is lit. */
${SHELL} ${PANE}:has(${TERMINAL}) { transition: box-shadow 300ms ease-out; }
${SHELL} ${PANE}:has(${TERMINAL})::after {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 1;
  padding: 1px;
  border-radius: inherit;
  background: linear-gradient(100deg, var(--ura-one), var(--ura-other));
  mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
  opacity: 0;
  transition: opacity 300ms ease-out;
  pointer-events: none;
}
${SHELL} ${PANE}:has(${TERMINAL}:focus-within) {
  box-shadow: -5px 0 20px -6px var(--ura-halo-one), 5px 0 20px -6px var(--ura-halo-other);
}
${SHELL} ${PANE}:has(${TERMINAL}:focus-within)::after { opacity: 1; }
/* The editor that the message box is after 0.22.4 sets its own caret with one class. */
[data-composer-input], [data-prompt-editor][data-prompt-editor] { caret-color: var(--ura-one); }
[data-testid="workspace-create-submit"], [data-testid="message-input-root"] [aria-label^="Send"] {
  border-radius: 99px;
  box-shadow: 0 0 16px -2px var(--ura-lamp);
}
`;

/** The titles of Paseo's own pages, in the letters of the theme. */
const TITLES = `
${TITLE} { --ura-in: title; }
@container style(--ura-in: title) {
  [dir="auto"] {
    font-family: var(--ura-font) !important;
    font-size: 34px !important;
    font-weight: 700 !important;
    line-height: 42px !important;
  }
}
[data-testid="page-title"], [data-testid="page-title"] * { font-family: var(--ura-font) !important; font-weight: 700 !important; }
[data-testid="new-workspace-import-session"] { background-color: var(--ura-card) !important; }
`;

/** The parts of the plugin's own views that a flat colour cannot draw. */
const VIEWS = `
[data-testid="uraeda-row-needs"] {
  background-image: linear-gradient(90deg, var(--ura-needs-wash), var(--ura-needs-none) 85%);
}
[data-testid="uraeda-bar"] {
  background-image: linear-gradient(var(--ura-one), var(--ura-other));
  box-shadow: 0 0 10px var(--ura-halo-one);
}
`;

const REST = `
@media (prefers-reduced-motion: reduce) {
  ${COMPOSER}, ${PANE}, ${PANE}::after { transition: none !important; }
}
`;

const faces = () =>
  Object.entries(FONTS)
    .map(
      ([name, data]) =>
        `@font-face { font-family: "Uraeda ${name}"; src: url("data:font/woff2;base64,${data}") format("woff2"); font-display: block; }`,
    )
    .join("\n");

const behind = (uri: string) => `#root { background-image: url("${uri}"); }`;

/** The wallpaper of a theme, over its blurred copy. */
export const wallSheet = (palette: Palette, uri: string) => `${inUse(palette)} { ${behind(uri)} }`;

/** A blurred copy of a picture, and the colours at its ends. */
interface Soft {
  blur: string;
  spots: string[];
}
/** A picture of the user, with a copy for the glass of the dark themes and one for the light ones. */
export interface Own {
  uri: string;
  dark: Soft;
  light: Soft;
}

/** The user's own wallpaper, under every theme of ours, each with glass as thick as its words need. */
export const ownSheet = (own: Own) =>
  PALETTES.map((palette) => {
    const { blur, spots } = own[palette.appearance];
    return `${inUse(palette)} {
  body {
    --ura-blur: url("${blur}");
    --ura-tint: ${thin(palette.lit.glass, tintOf(palette, spots))};
  }
  ${behind(own.uri)}
}`;
  }).join("\n");

/** The whole sheet. It does nothing until one of our themes is picked, and stops once another is. */
export const sheet = () =>
  [
    faces(),
    ...PALETTES.map(tokens),
    `@container style(--ura-lit: 1) {${ROOM}${LIGHT}${TITLES}${VIEWS}${REST}}`,
  ].join("\n");
