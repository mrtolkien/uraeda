import { page } from "./web.ts";

/** Where macOS draws the middle of the window's three buttons, as Paseo asks for them, with no offset. */
const MIDDLE = 21;
/** What Paseo asks for itself, and the most that it takes. */
const USUAL = -4;
const MOST = 10;
/** Paseo puts them back when the theme changes, or when the window leaves the full screen: this comes after it. */
const AFTER = 150;

interface Window {
  updateChrome?(change: { trafficLightOffsetY: number }): Promise<unknown>;
  onResized?(told: () => void): unknown;
}
interface Desktop {
  document: { body: object };
  getComputedStyle(node: object): { getPropertyValue(name: string): string };
  innerWidth: number;
  outerWidth: number;
  setTimeout(act: () => void, after: number): number;
  clearTimeout(timer: number): void;
  paseoDesktop?: {
    windowChromeMode?: string;
    window?: { getCurrentWindow?(): Window | undefined };
  };
}

/** The offset that puts the buttons on a line of the page, which the user may have zoomed. */
export const offsetFor = (line: number, zoom: number) =>
  Math.max(-MOST, Math.min(MOST, Math.round(line * zoom - MIDDLE)));

/**
 * Paseo's app on a Mac draws the window's buttons over the page, on the line of its own flat heads.
 * Under our themes a head is lower, on a pane: they are moved to `line`, in points from the top.
 * `theme` is the animation that starts when one of our themes comes in use. Paseo puts them back
 * itself once another theme does.
 */
export function placeLights(line: number, theme: string): () => void {
  if (!page) return () => {};
  const { document } = page;
  const desktop = page as unknown as Desktop;
  if (desktop.paseoDesktop?.windowChromeMode !== "native-mac") return () => {};
  const own = desktop.paseoDesktop.window?.getCurrentWindow?.();
  const move = (trafficLightOffsetY: number) =>
    void own
      ?.updateChrome?.({ trafficLightOffsetY })
      .catch((error) => console.error("The window's buttons were not moved", error));
  const inUse = () =>
    desktop.getComputedStyle(desktop.document.body).getPropertyValue("--ura-lit").trim() === "1";
  const place = () => {
    if (inUse()) move(offsetFor(line, desktop.outerWidth / desktop.innerWidth || 1));
  };
  let timer = 0;
  const soon = () => {
    desktop.clearTimeout(timer);
    timer = desktop.setTimeout(place, AFTER);
  };
  const dressed = ({ animationName }: { animationName?: string }) => {
    if (animationName?.startsWith(theme)) soon();
  };
  place();
  document.addEventListener("animationstart", dressed);
  page.addEventListener("resize", soon);
  const deafen = own?.onResized?.(soon);
  return () => {
    desktop.clearTimeout(timer);
    document.removeEventListener("animationstart", dressed);
    page!.removeEventListener("resize", soon);
    if (typeof deafen === "function") deafen();
    if (inUse()) move(USUAL);
  };
}
