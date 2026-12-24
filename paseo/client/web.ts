import { createElement, type ReactNode, useId } from "react";
import { Platform } from "react-native";
import { imageMark, marksFor, picturesFolded, withoutImage } from "./image-marks.ts";

/** The parts of the page this file uses: the app's code is typed without the DOM. */
export interface Box {
  left: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}
export interface PageNode {
  closest(selector: string): PageNode | null;
  contains(other: unknown): boolean;
  querySelectorAll(selector: string): ArrayLike<PageNode>;
  getBoundingClientRect(): Box;
  getAttribute(name: string): string | null;
  scrollIntoView(options: object): void;
  prepend(node: PageNode): void;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  dispatchEvent(event: object): void;
  addEventListener(name: string, listener: (event: PageEvent) => void, options?: object): void;
  removeEventListener(name: string, listener: (event: PageEvent) => void, options?: object): void;
  readonly tagName: string;
  readonly parentElement: PageNode | null;
  readonly isContentEditable: boolean;
  readonly isConnected: boolean;
  click(): void;
  focus(options?: object): void;
  blur(): void;
  readonly children: ArrayLike<PageNode>;
  scrollTop: number;
  readonly scrollHeight: number;
  readonly textContent: string | null;
}
export interface TextBox extends PageNode {
  readonly value: string;
  readonly selectionStart: number;
  readonly selectionEnd: number;
  setSelectionRange(start: number, end: number): void;
}
export interface PageEvent {
  /** Each host has its own plugin: the first one to see an event takes it. */
  uraedaTook?: boolean;
  animationName?: string;
  clipboardData?: {
    items: ArrayLike<{ kind: string; type: string }>;
    setData(type: string, words: string): void;
  } | null;
  target: PageNode;
  clientX: number;
  clientY: number;
  deltaX: number;
  deltaY: number;
  ctrlKey: boolean;
  isTrusted: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  key: string;
  isComposing: boolean;
  preventDefault(): void;
  stopPropagation(): void;
}
interface Selection {
  isCollapsed: boolean;
  rangeCount: number;
  getRangeAt(index: number): {
    readonly endContainer: unknown;
    readonly endOffset: number;
    intersectsNode(node: PageNode): boolean;
    getClientRects(): ArrayLike<Box>;
  };
  removeAllRanges(): void;
  toString(): string;
}
interface Picker {
  type: string;
  accept: string;
  files: ArrayLike<object> | null;
  onchange: () => void;
  oncancel: () => void;
  click(): void;
}
interface Drawing {
  width: number;
  height: number;
  getContext(kind: "2d"): {
    drawImage(image: object, x: number, y: number, width: number, height: number): void;
  } | null;
  toDataURL(type: string): string;
}
interface Loaded {
  src: string;
  naturalWidth: number;
  naturalHeight: number;
  decode(): Promise<void>;
}
interface Page {
  Image: new () => Loaded;
  FileReader: new () => {
    result: string;
    onload(): void;
    onerror(): void;
    readAsDataURL(file: object): void;
  };
  KeyboardEvent: new (name: string, options: object) => object;
  Event: new (name: string) => object;
  WheelEvent: new (name: string, options: object) => object;
  MutationObserver: new (changed: () => void) => {
    observe(node: PageNode, what: object): void;
    disconnect(): void;
  };
  ResizeObserver: new (sized: () => void) => { observe(node: PageNode): void; disconnect(): void };
  getComputedStyle(node: PageNode): {
    overflowY: string;
    paddingLeft: string;
    paddingRight: string;
    cursor: string;
  };
  addEventListener(name: string, listener: (event: PageEvent) => void, options?: object): void;
  removeEventListener(name: string, listener: (event: PageEvent) => void, options?: object): void;
  document: PageNode & {
    readonly activeElement: PageNode | null;
    execCommand(name: string, ui: boolean, words?: string): boolean;
    createElement(name: "input"): Picker;
    createElement(name: "canvas"): Drawing;
    createElement(name: "style"): { textContent: string };
    readonly head: { append(node: object): void };
  };
  getSelection(): Selection | null;
  matchMedia(query: string): { matches: boolean };
  Highlight?: new (range: object) => object;
  CSS: { highlights?: { set(name: string, marks: object): void; delete(name: string): void } };
  localStorage: { getItem(key: string): string | null; setItem(key: string, value: string): void };
}
export const page = Platform.OS === "web" ? (globalThis as unknown as Page) : null;

/** The page's own events choose a part of a reply: see `watchChoice`. */
export const followsPage = page !== null;
/** A mouse comes with a keyboard: a device that is touched has its own on the screen. */
export const hasKeyboard = () => page?.matchMedia("(pointer: fine)").matches ?? false;

export const CHIP = '[data-testid="composer-plugin-resource-attachment-pill"]';
export const TRAY = '[data-testid="composer-attachment-tray"]';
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

export const BOX = "textarea[data-composer-input]";
export const COMPOSER = '[data-testid="message-input-root"]';
export const LINE = '[data-testid="attachment-line"]';
const IMAGE = '[data-testid="composer-image-attachment-pill"]';
export const FOLDED = '[data-testid="attachment-summary"]';
/** How long Paseo takes at most to show a pasted picture above the words. */
const SHOWN = 5000;

/**
 * A pasted picture is named in the words, where the cursor is, and removing it takes its name away.
 * Paseo keeps the pictures, and tells no plugin of them: their chips are counted on the page.
 */
export function nameImages() {
  if (!page) return () => {};
  const { document } = page;
  const named = new WeakMap<PageNode, { many: number; at: number }>();
  const imagesIn = (node: PageNode | null | undefined) =>
    Array.from(node?.querySelectorAll(IMAGE) ?? []);
  /** Paseo folds what does not fit in the line, which then shows a small copy of the first pictures. */
  const countIn = (composer: PageNode | null) => {
    const line = composer?.querySelectorAll(LINE)[0];
    const folded = line?.querySelectorAll(FOLDED)[0];
    if (!folded) return imagesIn(line).length;
    return folded.querySelectorAll("img").length
      ? picturesFolded(folded.getAttribute("aria-label") ?? "")
      : 0;
  };
  // As if it were typed: Paseo sees it, and the user can undo it.
  const write = (words: string) =>
    document.execCommand(words ? "insertText" : "delete", false, words);

  const paste = (event: PageEvent) => {
    const box = event.target.closest?.(BOX) as TextBox | null;
    const many = Array.from(event.clipboardData?.items ?? []).filter(
      ({ kind, type }) => kind === "file" && type.startsWith("image/"),
    ).length;
    if (!box || !many || event.uraedaTook) return;
    event.uraedaTook = true;
    const last = named.get(box);
    // The chip of a picture that was just pasted may not be there yet.
    const coming =
      last && Date.now() - last.at < SHOWN && box.value.includes(imageMark(last.many))
        ? last.many
        : 0;
    const had = Math.max(countIn(box.closest(COMPOSER)), coming);
    write(marksFor(had, many, box.value.slice(0, box.selectionStart)));
    named.set(box, { many: had + many, at: Date.now() });
  };

  const press = (event: PageEvent) => {
    const chip = event.target.closest?.(IMAGE);
    if (!chip?.querySelectorAll("button, [role=button]")[1]?.contains(event.target)) return;
    if (event.uraedaTook) return;
    event.uraedaTook = true;
    const around = imagesIn(chip.closest(LIST) ?? chip.closest(LINE));
    const place = around.indexOf(chip) + 1;
    // The list of a folded line is drawn apart from its message box.
    const composer =
      chip.closest(COMPOSER) ??
      Array.from(document.querySelectorAll(COMPOSER)).find(
        (one) => one.getBoundingClientRect().width > 0 && countIn(one) === around.length,
      );
    const box = composer?.querySelectorAll(BOX)[0] as TextBox | undefined;
    if (!box || !place) return;
    const words = withoutImage(box.value, place);
    if (words === box.value) return;
    const cursor = withoutImage(box.value.slice(0, box.selectionStart), place).length;
    setTimeout(() => {
      box.focus();
      box.setSelectionRange(0, box.value.length);
      write(words);
      box.setSelectionRange(cursor, cursor);
    });
  };

  document.addEventListener("paste", paste, { capture: true });
  document.addEventListener("click", press, { capture: true });
  return () => {
    document.removeEventListener("paste", paste, { capture: true });
    document.removeEventListener("click", press, { capture: true });
  };
}

/** Scrolls as little as it takes to see a view. */
export function keepInSight(view: unknown) {
  if (page && view) (view as PageNode).scrollIntoView({ block: "nearest", behavior: "smooth" });
}

/** Goes on after the words that a field opens with: a page puts the cursor before them. */
export function toEnd(field: unknown) {
  const box = page && (field as TextBox | null);
  box?.setSelectionRange(box.value.length, box.value.length);
}

export function scrollerOf(node: PageNode, { getComputedStyle }: Page): PageNode | null {
  let box = node.parentElement;
  while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
  return box;
}

/**
 * Moves the chat, and makes it stay there. It follows its own end until the user turns the wheel
 * upward, so it is told that they did.
 */
export function scrollUp(scroller: PageNode, by: number, { Event, WheelEvent }: Page) {
  scroller.dispatchEvent(new WheelEvent("wheel", { deltaY: -1 }));
  scroller.scrollTop -= by;
  scroller.dispatchEvent(new Event("scroll"));
}

/**
 * Moves the chat to a view, once what opens in it has its height. What is taller than the chat is
 * read from its start. False where nothing can move it.
 */
export function bringInView(view: unknown): boolean {
  if (!page || !view) return false;
  const from = page;
  const node = view as PageNode;
  const scroller = scrollerOf(node, from);
  if (scroller) scrollUp(scroller, 2, from);
  let [height, frames, left] = [0, 0, LOOKS];
  const look = () => {
    const now = node.getBoundingClientRect().height;
    frames = now === height ? frames + 1 : 0;
    height = now;
    if (frames < STILL && left-- > 0) return requestAnimationFrame(look);
    const tall = scroller && height > scroller.getBoundingClientRect().height;
    node.scrollIntoView({ block: tall ? "start" : "center", behavior: "smooth" });
  };
  look();
  return true;
}

/** How many frames a view may take to have its height. */
const LOOKS = 40;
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

export interface Room {
  /** How far it starts to the left of the view. */
  left: number;
  width: number;
  /** The width of the view itself. */
  own: number;
}
/** The space between what fills the chat and the chat's own margin, as the text has in a narrow pane. */
const EDGE = 8;

/** Follows the room that the pane gives around a view of the chat, whose text stops at a width. */
export function watchRoom(view: unknown, tell: (room: Room) => void) {
  if (!page || !view) return () => {};
  const from = page;
  const node = view as PageNode;
  const scroller = scrollerOf(node, from);
  const inside = Array.from(scroller?.children ?? []).find((child) => child.contains(node));
  if (!inside) return () => {};
  const look = () => {
    const box = inside.getBoundingClientRect();
    const { paddingLeft, paddingRight } = from.getComputedStyle(inside);
    const { left, width: own } = node.getBoundingClientRect();
    tell({
      own,
      left: left - box.left - parseFloat(paddingLeft) - EDGE,
      width: box.width - parseFloat(paddingLeft) - parseFloat(paddingRight) - 2 * EDGE,
    });
  };
  look();
  const sizes = new from.ResizeObserver(look);
  sizes.observe(inside);
  return () => sizes.disconnect();
}

interface TableRoomProps {
  /** The columns, counted from 1, that stay on one line. */
  short: number[];
  /** The width that no cell asks to go over. */
  widest: string;
  /** The least width, in points, that a table with more to show gets: it scrolls sideways in less. */
  least: number;
  /** Whether it is at least as wide as its place. */
  fill: boolean;
  children: ReactNode;
}

/**
 * The room of a table, and how its cells wrap. Paseo lets the words of a plugin's row break
 * anywhere, so a column can get narrower than its own words: here they stay whole. Paseo's own app
 * on a phone draws tables its own way.
 */
export function TableRoom({ short, widest, least, fill, children }: TableRoomProps) {
  const id = useId();
  if (!page) return children;
  const cell = `[data-table="${id}"] :is(th, td)`;
  const rules = [
    `${cell}{max-width:${widest}}`,
    ...short.map((column) => `${cell}:nth-child(${column}){white-space:nowrap}`),
  ];
  const width = {
    width: "max-content",
    minWidth: fill ? "100%" : 0,
    maxWidth: `max(100%, ${least}px)`,
  };
  return createElement(
    "div",
    { "data-table": id, style: { overflowX: "auto", overflowY: "hidden", wordBreak: "normal" } },
    createElement("style", null, rules.join("")),
    createElement("div", { style: width }, children),
  );
}

/** The longest that a card takes to open, with what is drawn in it a moment later. */
const OPENS = 500;

/**
 * Keeps the top of a view where it is while it grows. The chat follows its own end, which would
 * take the start of what was opened off the screen. `whole` is the free space to leave under a view
 * that is read from its end, such as one with a field: it moves up by no more than that takes.
 */
export function holdTop(view: unknown, whole: number | null = null) {
  if (!page || !view) return;
  const from = page;
  const node = view as PageNode;
  const scroller = scrollerOf(node, from);
  if (!scroller) return;
  const { top } = node.getBoundingClientRect();
  // It runs once the chat has moved, and before anything is drawn.
  const sizes = new from.ResizeObserver(() => {
    const box = node.getBoundingClientRect();
    const moved = top - box.top;
    const end = whole === null ? 0 : scroller.getBoundingClientRect().bottom - whole;
    const late = whole === null ? 0 : Math.max(0, box.bottom + moved - end);
    if (moved - late > 1 || (late && moved - late < -1)) scrollUp(scroller, moved - late, from);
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

/** Paseo's own app on a phone gives a plugin no way to choose a file, nor to draw a picture. */
export const picksPictures = page !== null;

/** Asks for a picture of this device, as a `data:` address. Null when none is chosen. */
export function choosePicture(): Promise<string | null> {
  if (!page) return Promise.resolve(null);
  const { document, FileReader } = page;
  return new Promise((done, fail) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.oncancel = () => done(null);
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return done(null);
      const reader = new FileReader();
      reader.onload = () => done(reader.result);
      reader.onerror = () => fail(new Error("The file cannot be read"));
      reader.readAsDataURL(file);
    };
    input.click();
  });
}

const SQUARE = 256;

/** The whole picture in the middle of a small square, as a PNG: nothing of it is cut. */
export async function squared(uri: string): Promise<string> {
  if (!page) return uri;
  const image = new page.Image();
  image.src = uri;
  await image.decode();
  // A drawing that names no size of its own fills the square.
  const [width, height] = [image.naturalWidth || SQUARE, image.naturalHeight || SQUARE];
  const scale = SQUARE / Math.max(width, height);
  const canvas = page.document.createElement("canvas");
  canvas.width = canvas.height = SQUARE;
  const [wide, tall] = [width * scale, height * scale];
  canvas.getContext("2d")?.drawImage(image, (SQUARE - wide) / 2, (SQUARE - tall) / 2, wide, tall);
  return canvas.toDataURL("image/png");
}

/** Keeps a finger that holds something from scrolling the page, or opening its menu. */
export function holdPage(): () => void {
  if (!page) return () => {};
  const { document } = page;
  const stay = (event: PageEvent) => event.preventDefault();
  const names = ["touchmove", "contextmenu"];
  for (const name of names) document.addEventListener(name, stay, { passive: false });
  return () => {
    for (const name of names) document.removeEventListener(name, stay);
  };
}

/** What this device alone remembers. */
export const remembered = (key: string) => page?.localStorage.getItem(key) ?? null;
export const remember = (key: string, value: string) => page?.localStorage.setItem(key, value);

/** Tells every host's copy of this plugin on the page. The other windows hear `remember`. */
export const tellHere = (name: string) => page?.document.dispatchEvent(new page.Event(name));
export function heardHere(name: string, heard: () => void) {
  page?.document.addEventListener(name, heard);
  page?.addEventListener("storage", heard);
  return () => {
    page?.document.removeEventListener(name, heard);
    page?.removeEventListener("storage", heard);
  };
}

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
