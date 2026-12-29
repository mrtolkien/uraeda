import { createElement, type ReactNode, useId } from "react";
import { Platform } from "react-native";
import { imageMark, marksFor, picturesFolded, withoutImage } from "./image-marks.ts";
import { boxAt, boxIn, focusBox, select, selectionOf, wordsOf, write } from "./web-box.ts";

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
  readonly clientHeight: number;
  readonly style: Record<string, string>;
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
  readonly type: string;
  /** The buttons of the mouse that are held. */
  readonly buttons: number;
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
interface Points {
  data: ArrayLike<number> & { set(from: number[]): void };
}
interface Drawing {
  width: number;
  height: number;
  getContext(kind: "2d"): {
    imageSmoothingQuality: string;
    drawImage(image: object, x: number, y: number, width: number, height: number): void;
    getImageData(x: number, y: number, width: number, height: number): Points;
    putImageData(points: Points, x: number, y: number): void;
  } | null;
  toDataURL(type: string, quality?: number): string;
}
interface Loaded {
  src: string;
  naturalWidth: number;
  naturalHeight: number;
  decode(): Promise<void>;
}
interface Asked<Value> {
  result: Value;
  error: unknown;
  onsuccess: () => void;
  onerror: () => void;
  onupgradeneeded: () => void;
}
interface Shelves {
  createObjectStore(name: string): void;
  transaction(name: string, mode: "readonly" | "readwrite"): { objectStore(name: string): Shelf };
}
interface Shelf {
  get(key: string): Asked<unknown>;
  put(value: unknown, key: string): Asked<unknown>;
}
interface Page {
  indexedDB: { open(name: string, version: number): Asked<Shelves> };
  BroadcastChannel: new (name: string) => {
    onmessage: () => void;
    postMessage(message: string): void;
    close(): void;
  };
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
    createElement(name: "style"): { textContent: string; remove(): void };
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
  const paste = (event: PageEvent) => {
    const box = boxAt(event.target);
    const many = Array.from(event.clipboardData?.items ?? []).filter(
      ({ kind, type }) => kind === "file" && type.startsWith("image/"),
    ).length;
    if (!box || !many || event.uraedaTook) return;
    event.uraedaTook = true;
    const last = named.get(box);
    // The chip of a picture that was just pasted may not be there yet.
    const coming =
      last && Date.now() - last.at < SHOWN && wordsOf(box).includes(imageMark(last.many))
        ? last.many
        : 0;
    const had = Math.max(countIn(box.closest(COMPOSER)), coming);
    write(box, marksFor(had, many, wordsOf(box).slice(0, selectionOf(box).start)));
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
    const box = boxIn(composer);
    if (!box || !place) return;
    const words = withoutImage(wordsOf(box), place);
    if (words === wordsOf(box)) return;
    setTimeout(() => {
      focusBox(box);
      const before = wordsOf(box).slice(0, selectionOf(box).start);
      select(box, 0, wordsOf(box).length);
      write(box, words);
      select(box, withoutImage(before, place).length);
    });
  };

  document.addEventListener("paste", paste, { capture: true });
  document.addEventListener("click", press, { capture: true });
  return () => {
    document.removeEventListener("paste", paste, { capture: true });
    document.removeEventListener("click", press, { capture: true });
  };
}

/** Adds rules to the page, until the plugin stops. */
export function addSheet(rules: string) {
  if (!page) return () => {};
  const style = page.document.createElement("style");
  style.textContent = rules;
  page.document.head.append(style);
  return () => style.remove();
}

/** Scrolls as little as it takes to see a view. */
export function keepInSight(view: unknown) {
  if (page && view) (view as PageNode).scrollIntoView({ block: "nearest", behavior: "smooth" });
}

/** Paseo hides a sidebar or a covered tab, and keeps it drawn. A phone's app draws only what it shows. */
export const onScreen = (view: unknown): boolean =>
  !page || (view !== null && (view as PageNode).getBoundingClientRect().width > 0);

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

/** Paseo's own name for the box that a chat scrolls in. */
export const CHAT = '[data-testid="agent-chat-scroll"]';
/** A message of a chat, by Paseo's name of it, while the chat has it drawn. */
export const rowOf = (chat: PageNode, message: string) =>
  Array.from(chat.querySelectorAll("[data-message-id]")).find(
    (one) => one.getAttribute("data-message-id") === message,
  );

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
  brought = Date.now();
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
    brought = Date.now();
    const tall = scroller && height > scroller.getBoundingClientRect().height;
    node.scrollIntoView({ block: tall ? "start" : "center", behavior: "smooth" });
  };
  look();
  return true;
}

let brought = 0;
/** How long the chat may take to go to a view, its first looks included. */
const GOES = 1000;
/** Whether the chat goes to a view now, which the user asked for. */
export const isGoing = () => Date.now() - brought < GOES;
/** Says so of a move that the caller makes itself, so that nothing moves the chat back. */
export const goes = () => void (brought = Date.now());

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

const answer = <Value>(asked: Asked<Value>) =>
  new Promise<Value>((done, fail) => {
    asked.onsuccess = () => done(asked.result);
    asked.onerror = () => fail(asked.error);
  });

/** One thing that this device keeps, too big for `remember`. Whoever watches hears of a change elsewhere. */
export function shelf<Value>(name: string) {
  const open = async (mode: "readonly" | "readwrite") => {
    const asked = page!.indexedDB.open(name, 1);
    asked.onupgradeneeded = () => asked.result.createObjectStore("kept");
    return (await answer(asked)).transaction("kept", mode).objectStore("kept");
  };
  const channel = page ? new page.BroadcastChannel(name) : null;
  return {
    get: async () => ((await answer((await open("readonly")).get("one"))) as Value) ?? null,
    async put(value: Value | null) {
      await answer((await open("readwrite")).put(value, "one"));
      channel?.postMessage("changed");
    },
    watch(changed: () => void) {
      if (!page) return () => {};
      const heard = new page.BroadcastChannel(name);
      heard.onmessage = changed;
      return () => heard.close();
    },
  };
}

async function loaded(uri: string) {
  const image = new page!.Image();
  image.src = uri;
  await image.decode();
  return image;
}

function drawn(image: object, width: number, height: number) {
  const canvas = page!.document.createElement("canvas");
  [canvas.width, canvas.height] = [Math.round(width), Math.round(height)];
  const paper = canvas.getContext("2d")!;
  paper.imageSmoothingQuality = "high";
  paper.drawImage(image, 0, 0, canvas.width, canvas.height);
  return { canvas, paper };
}

const WIDEST = 5120;

/** More colour and less contrast, as `calm` of `wallpapers.py` does: thin glass is then enough. */
function calmed(from: ArrayLike<number>, dark: boolean): number[] {
  const out: number[] = [];
  for (let at = 0; at < from.length; at += 4) {
    const parts = [0, 1, 2].map((part) => from[at + part]! / 255);
    const grey = parts[0]! * 0.2126 + parts[1]! * 0.7152 + parts[2]! * 0.0722;
    const rich = parts.map((part) => Math.min(1, Math.max(0, grey + (part - grey) * 1.35)));
    const far = dark ? rich : rich.map((part) => 1 - part);
    const less = 1 + (dark ? 0.9 : 0.7) * Math.max(...far);
    out.push(...far.map((part) => Math.round((dark ? part / less : 1 - part / less) * 255)), 255);
  }
  return out;
}

/** The small copy, drawn larger step by step, which makes it soft. */
function softened(small: Drawing, dark: boolean) {
  const paper = small.getContext("2d")!;
  const points = paper.getImageData(0, 0, small.width, small.height);
  const colors = calmed(points.data, dark);
  points.data.set(colors);
  const one = drawn(small, small.width, small.height);
  one.paper.putImageData(points, 0, 0);
  let soft = one.canvas;
  for (let times = 0; times < 2; times += 1)
    soft = drawn(soft, soft.width * 2, soft.height * 2).canvas;
  // A lossy picture would show its blocks once it fills a window.
  return { blur: soft.toDataURL("image/png"), spots: ends(colors) };
}

/** A picture of the user, no larger than a window needs, with the glass of a dark and a light theme. */
export async function asWallpaper(uri: string) {
  const image = await loaded(uri);
  const [width, height] = [image.naturalWidth || WIDEST, image.naturalHeight || WIDEST];
  const part = Math.min(1, WIDEST / Math.max(width, height));
  const { canvas } = drawn(image, width * part, height * part);
  // Halved until it is tiny, then drawn large again: that blurs it in every browser.
  let small = canvas;
  while (Math.max(small.width, small.height) > 48)
    small = drawn(small, Math.max(1, small.width / 2), Math.max(1, small.height / 2)).canvas;
  return {
    uri: canvas.toDataURL("image/webp", 0.86),
    dark: softened(small, true),
    light: softened(small, false),
  };
}

/** The colours at the ends of a picture: the darkest, the brightest, the reddest, and so on. */
function ends(data: ArrayLike<number>): string[] {
  const ways = [
    [0.2126, 0.7152, 0.0722],
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  const found = new Set<string>();
  for (const way of ways) {
    let [low, high] = [0, 0];
    const much = (at: number) =>
      way.reduce((sum, part, index) => sum + part * data[at + index]!, 0);
    for (let at = 0; at < data.length; at += 4) {
      if (much(at) < much(low)) low = at;
      if (much(at) > much(high)) high = at;
    }
    for (const at of [low, high]) found.add(`rgb(${data[at]}, ${data[at + 1]}, ${data[at + 2]})`);
  }
  return [...found];
}

const SQUARE = 256;

/** The whole picture in the middle of a small square, as a PNG: nothing of it is cut. */
export async function squared(uri: string): Promise<string> {
  if (!page) return uri;
  const image = await loaded(uri);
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
