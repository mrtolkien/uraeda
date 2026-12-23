import { createElement } from "react";
import { Platform } from "react-native";

/** The parts of the page this file uses: the app's code is typed without the DOM. */
interface Box {
  left: number;
  top: number;
  bottom: number;
  width: number;
}
interface PageNode {
  closest(selector: string): PageNode | null;
  contains(other: unknown): boolean;
  querySelectorAll(selector: string): ArrayLike<PageNode>;
  getBoundingClientRect(): Box;
  getAttribute(name: string): string | null;
  scrollIntoView(options: object): void;
  dispatchEvent(event: object): void;
  addEventListener(name: string, listener: (event: PageEvent) => void, options?: object): void;
  removeEventListener(name: string, listener: (event: PageEvent) => void, options?: object): void;
  readonly tagName: string;
  readonly parentElement: PageNode | null;
  scrollTop: number;
  readonly scrollHeight: number;
  readonly textContent: string | null;
}
interface PageEvent {
  target: PageNode;
  clientX: number;
  clientY: number;
  deltaX: number;
  deltaY: number;
  ctrlKey: boolean;
  isTrusted: boolean;
  metaKey: boolean;
  preventDefault(): void;
  stopPropagation(): void;
}
interface Selection {
  isCollapsed: boolean;
  anchorNode: unknown;
  focusNode: unknown;
  toString(): string;
}
interface Page {
  KeyboardEvent: new (name: string, options: object) => object;
  Event: new (name: string) => object;
  WheelEvent: new (name: string, options: object) => object;
  ResizeObserver: new (sized: () => void) => { observe(node: PageNode): void; disconnect(): void };
  getComputedStyle(node: PageNode): { overflowY: string };
  document: PageNode;
  getSelection(): Selection | null;
  localStorage: { getItem(key: string): string | null; setItem(key: string, value: string): void };
}
const page = Platform.OS === "web" ? (globalThis as unknown as Page) : null;

const CHIP = '[data-testid="composer-plugin-resource-attachment-pill"]';
const TRAY = '[data-testid="composer-attachment-tray"]';
const LIST = '[data-testid="attachment-list"]';

/**
 * Paseo opens the link of an attachment when its chip is pressed, and tells no plugin. A comment
 * has no page to open: the press is taken here, and `open` says whether the chip is one of ours.
 * A chip is told by its words, and by its place among those with the same words.
 */
export function watchChips(
  open: (words: string, place: number) => boolean,
  remove: (words: string, place: number) => void,
) {
  if (!page) return () => {};
  const press = (event: PageEvent) => {
    const chip = event.target.closest?.(CHIP);
    if (!chip) return;
    const words = chip.textContent ?? "";
    const around = chip.closest(LIST) ?? chip.closest(TRAY);
    const same = Array.from(around?.querySelectorAll(CHIP) ?? []).filter(
      (other) => other.textContent === words,
    );
    const place = Math.max(0, same.indexOf(chip));
    if (chip.querySelectorAll('[role="button"]')[1]?.contains(event.target)) remove(words, place);
    else if (open(words, place)) {
      event.preventDefault();
      event.stopPropagation();
      // The list of a folded line makes room for what was opened from it.
      if (chip.closest(LIST))
        chip.dispatchEvent(
          new page.KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
        );
    }
  };
  page.document.addEventListener("click", press, { capture: true });
  return () => page.document.removeEventListener("click", press, { capture: true });
}

/** The width of the line of chips that holds these words, or null when none is there. */
export function lineWith(words: string): number | null {
  if (!page) return null;
  const line = Array.from(page.document.querySelectorAll(TRAY)).find(
    (tray) => tray.textContent?.includes(words) && tray.getBoundingClientRect().width > 0,
  );
  return line ? line.getBoundingClientRect().width : null;
}

/** The words selected inside a view, or nothing when the selection leaves it. */
export function selectedIn(view: unknown): string | null {
  const selection = page?.getSelection();
  if (!selection || selection.isCollapsed || !view) return null;
  const node = view as PageNode;
  if (!node.contains(selection.anchorNode) || !node.contains(selection.focusNode)) return null;
  return selection.toString().trim() || null;
}

function scrollerOf(node: PageNode, { getComputedStyle }: Page): PageNode | null {
  let box = node.parentElement;
  while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
  return box;
}

/**
 * Moves the chat, and makes it stay there. It follows its own end until the user turns the wheel
 * upward, so it is told that they did.
 */
function scrollUp(scroller: PageNode, by: number, { Event, WheelEvent }: Page) {
  scroller.dispatchEvent(new WheelEvent("wheel", { deltaY: -1 }));
  scroller.scrollTop -= by;
  scroller.dispatchEvent(new Event("scroll"));
}

export function bringInView(view: unknown): boolean {
  if (!page || !view) return false;
  const node = view as PageNode;
  const scroller = scrollerOf(node, page);
  if (scroller) scrollUp(scroller, 2, page);
  node.scrollIntoView({ block: "center", behavior: "smooth" });
  return true;
}

const STILL = 5;

/** Moves the pane as little as it takes to see all of a view, once the room of that view is open. */
export function reveal(view: unknown) {
  if (!page || !view) return;
  const node = view as PageNode;
  const scroller = scrollerOf(node, page);
  let [height, frames] = [0, 0];
  const look = () => {
    frames = scroller?.scrollHeight === height ? frames + 1 : 0;
    height = scroller?.scrollHeight ?? 0;
    if (scroller && frames < STILL) requestAnimationFrame(look);
    else node.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
  look();
}

/** The longest that a card takes to open, with what is drawn in it a moment later. */
const OPENS = 500;

/**
 * Keeps the top of a view where it is while it grows. The chat follows its own end, which would
 * take the start of what was opened off the screen.
 */
export function holdTop(view: unknown) {
  if (!page || !view) return;
  const from = page;
  const node = view as PageNode;
  const scroller = scrollerOf(node, from);
  if (!scroller) return;
  const { top } = node.getBoundingClientRect();
  // It runs once the chat has moved, and before anything is drawn.
  const sizes = new from.ResizeObserver(() => {
    const moved = top - node.getBoundingClientRect().top;
    if (moved > 1) scrollUp(scroller, moved, from);
  });
  const leave = ({ isTrusted }: { isTrusted: boolean }) => {
    if (!isTrusted) return;
    sizes.disconnect();
    scroller.removeEventListener("wheel", leave);
  };
  sizes.observe(node);
  scroller.addEventListener("wheel", leave, { passive: true });
  setTimeout(() => leave({ isTrusted: true }), OPENS);
}

export interface Named {
  text: string;
  /** From the left of the view. */
  left: number;
  /** Where a box about it goes: over it when the page has room there, or else under it. */
  at: { bottom: number } | { top: number };
}

/** The tallest box, with the head of the chat and Paseo's own label over a path. */
const OVER = 380;
const LABEL = 36;

/** The code or the link under the pointer, as its words or its address. */
export function namedUnder(event: unknown, view: unknown): Named | null {
  if (!page || !view) return null;
  const { target } = event as PageEvent;
  const node = target?.closest?.("a[href], code");
  if (!node || !(view as PageNode).contains(node)) return null;
  const href = node.getAttribute("href");
  const box = node.getBoundingClientRect();
  const from = (view as PageNode).getBoundingClientRect();
  return {
    text: href?.startsWith("http") ? href : (node.textContent ?? ""),
    left: box.left - from.left,
    at:
      box.top > OVER
        ? { bottom: from.bottom - box.top + LABEL }
        : { top: box.bottom - from.top + 6 },
  };
}

/** The wheel over a view, with the pointer's place in it. */
export function onWheel(
  view: unknown,
  turn: (wheel: { x: number; y: number; dx: number; dy: number; zoom: boolean }) => void,
) {
  if (!page || !view) return () => {};
  const node = view as PageNode;
  const listener = (event: PageEvent) => {
    event.preventDefault();
    const box = node.getBoundingClientRect();
    turn({
      x: event.clientX - box.left,
      y: event.clientY - box.top,
      dx: event.deltaX,
      dy: event.deltaY,
      zoom: event.ctrlKey || event.metaKey,
    });
  };
  node.addEventListener("wheel", listener, { passive: false });
  return () => node.removeEventListener("wheel", listener);
}

/** What this device alone remembers. */
export const remembered = (key: string) => page?.localStorage.getItem(key) ?? null;
export const remember = (key: string, value: string) => page?.localStorage.setItem(key, value);

export const playsVideo = Platform.OS === "web";

/** React Native has no video of its own. */
export const Video = ({ uri, border }: { uri: string; border: string }) =>
  playsVideo
    ? createElement("video", {
        src: uri,
        controls: true,
        playsInline: true,
        style: {
          alignSelf: "flex-start",
          boxSizing: "border-box",
          maxWidth: "100%",
          maxHeight: 420,
          borderRadius: 10,
          border: `1px solid ${border}`,
        },
      })
    : null;
