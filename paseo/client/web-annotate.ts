import { createElement, useEffect, useRef } from "react";
import {
  type Badge,
  badgeAt,
  nameOf,
  notesText,
  pinsIn,
  type Area,
  type Point,
  radiusFor,
  type Size,
  wordsWith,
  wordsWithout,
} from "./pins.ts";
import { COMPOSER, FOLDED, type PageEvent, type PageNode, page } from "./web.ts";
import { boxIn, focusBox, pasteOf, select, wordsOf, write } from "./web-box.ts";
import { onlyComments, pressSend } from "./web-dock.ts";

/** What this file uses of the page beside what `web.ts` does. */
interface Brush {
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  lineJoin: string;
  font: string;
  textAlign: string;
  textBaseline: string;
  beginPath(): void;
  lineTo(x: number, y: number): void;
  arc(x: number, y: number, radius: number, from: number, to: number): void;
  fill(): void;
  strokeRect(x: number, y: number, width: number, height: number): void;
  fillText(words: string, x: number, y: number): void;
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  drawImage(image: object, x: number, y: number, width: number, height: number): void;
}
interface Canvas extends Size {
  getContext(kind: "2d"): Brush | null;
  toBlob(done: (blob: Blob | null) => void, type: string): void;
}
interface Element extends PageNode {
  type: string;
  src: string;
  innerHTML: string;
  readonly offsetWidth: number;
  readonly offsetHeight: number;
  readonly offsetTop: number;
  style: Record<string, string>;
  append(node: Element): void;
  remove(): void;
  click(): void;
  focus(): void;
  selectionStart: number;
}
interface Page {
  devicePixelRatio: number;
  navigator: { userAgent: string };
  location: { pathname: string };
  File: new (parts: Blob[], name: string, options: { type: string }) => object;
  DataTransfer: new () => { items: { add(file: object): void } };
  ClipboardEvent: new (name: string, options: object) => object;
  Image: new () => {
    src: string;
    naturalWidth: number;
    naturalHeight: number;
    decode(): Promise<void>;
  };
  document: {
    body: Element;
    activeElement: Element | null;
    createElement(name: string): Element;
    createElement(name: "canvas"): Canvas;
    querySelectorAll(selector: string): ArrayLike<Element>;
    addEventListener(name: string, listener: (event: never) => void, capture: boolean): void;
    removeEventListener(name: string, listener: (event: never) => void, capture: boolean): void;
  };
  addEventListener(name: "focus", listener: (event: Stoppable) => void, capture: true): void;
  removeEventListener(name: "focus", listener: (event: Stoppable) => void, capture: true): void;
}
interface Stoppable {
  stopPropagation(): void;
}
const web = page as unknown as Page | null;

/** Paseo's app on a phone can neither draw a picture nor take one from a plugin. */
export const annotates = web !== null;

const TOOLBAR = '[data-testid="zoomable-viewport-toolbar"]';
const LIGHTBOX = '[data-testid="attachment-lightbox"]';
const FILE = '[data-testid="image-file-preview"]';
const CLOSE = '[data-testid="attachment-lightbox-close"]';
const CHIP = '[data-testid="composer-image-attachment-pill"]';
const LIST = '[data-testid="attachment-list"]';
const POPOVER = '[data-testid="combobox-desktop-container"]';
const LIST_CLOSE =
  '[data-testid="attachment-sheet"] [role="button"], [data-testid="attachment-sheet"] button';
const OURS = "data-uraeda-annotate";
const SEEN = "uraeda-picture";
/** All that Paseo puts over the page for a picture. */
const OVERLAY = '[aria-modal="true"]';

const isShown = (node: PageNode) => node.getBoundingClientRect().width > 0;
const chipsOf = (composer: PageNode) =>
  Array.from(composer.querySelectorAll(CHIP)) as unknown as Element[];

/** A picture that Paseo shows large. */
export interface Shown {
  uri: string;
  /** What was pressed to see it, which says whose chat it is. */
  from: PageNode | null;
  /** Its place among the pictures of the message box, when it is one of them. */
  place: number | null;
  /** How many notes it came with. */
  marked: number;
  /** Leaves the view of the picture, when it is over the page. */
  leave(): void;
}

/** The view of a picture that has a tab. `again` reads the picture once more, with no notes. */
export type Tab = PageNode & { key: string; again(): void };

const LOOK = `
@keyframes ${SEEN} { to { outline-color: transparent } }
${TOOLBAR} { animation: ${SEEN} 1ms }
[${OURS}="tab"] > :not([${OURS}]) { visibility: hidden }`;

/** Who takes the pictures. `over` says whether it did: Paseo's own view stays otherwise. */
export interface Takers {
  over(picture: Shown): Promise<boolean>;
  tab(tab: Tab, uri: string): Promise<void>;
  isWritten(tab: Tab): boolean;
  gone(tabs: readonly Tab[]): void;
}

/**
 * Hears of each picture that Paseo shows large, over the chat or in a tab. Paseo tells no plugin
 * when it does: a style with an animation says when its toolbar comes on the page.
 */
export function watchPictures(takers: Takers) {
  if (!web) return () => {};
  const { document } = web;
  const style = document.createElement("style");
  style.innerHTML = LOOK;
  document.body.append(style);
  let pressed: Omit<Shown, "uri" | "leave"> = { from: null, place: null, marked: 0 };
  const tabs = new Map<Tab, () => void>();
  /** Paseo does not say either that it closed a tab: a press does it. */
  const prune = () => {
    const gone = [...tabs.keys()].filter((tab) => !tab.isConnected);
    for (const tab of gone) {
      tabs.get(tab)?.();
      tabs.delete(tab);
    }
    if (gone.length) takers.gone(gone);
  };

  const press = ({ target }: { target: PageNode }) => {
    if (tabs.size) setTimeout(prune, 1000);
    if (target.closest?.(`${LIGHTBOX}, [${OURS}]`)) return;
    const chip = target.closest?.(CHIP) ?? null;
    // The pictures of a folded line are listed apart from their message box. Those of a message
    // that was sent have no button to take them out.
    const listed = chip && chip.querySelectorAll("button, [role=button]").length > 1;
    const around = chip?.closest(COMPOSER) ?? (listed ? chip.closest(LIST) : null);
    const place = around ? chipsOf(around).indexOf(chip as Element) + 1 : 0;
    let named: PageNode | null = target;
    while (named && !named.textContent) named = named.parentElement;
    pressed = { from: target, place: place || null, marked: pinsIn(named?.textContent ?? "") };
  };
  const seen = ({ target, animationName }: { target: PageNode; animationName: string }) => {
    if (animationName !== SEEN) return;
    const over = target.closest(LIGHTBOX) as Element | null;
    if (over) return void takeOver(over, pressed, takers.over);
    const tab = target.closest(FILE) as Tab | null;
    if (!tab || tabs.has(tab)) return;
    // The tab of a picture can be given to the next one.
    prune();
    tab.key = `${tabs.size}-${Date.now()}`;
    tabs.set(tab, takeTab(tab, takers));
  };
  document.addEventListener("click", press, true);
  document.addEventListener("animationstart", seen, true);
  return () => {
    document.removeEventListener("click", press, true);
    document.removeEventListener("animationstart", seen, true);
    for (const stop of tabs.values()) stop();
    style.remove();
  };
}

/** Takes the picture of a tab, and takes it again when its file changes. */
function takeTab(tab: Tab, takers: Takers) {
  let last = "";
  const take = () => {
    const uri = imageIn(tab)?.src;
    if (!uri || uri === last || takers.isWritten(tab)) return;
    last = uri;
    void takers.tab(tab, uri);
  };
  tab.again = () => {
    last = imageIn(tab)?.src ?? "";
    void takers.tab(tab, last);
  };
  const changes = new page!.MutationObserver(take);
  changes.observe(tab, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["src"],
  });
  take();
  return () => changes.disconnect();
}

/** Puts a view in a tab, in place of Paseo's. React still has it in `home`, as with `dock`. */
export function dockIn(tab: Tab, home: unknown, body: unknown) {
  if (!home || !body) return () => {};
  const [from, node] = [home as Element, body as Element];
  tab.setAttribute(OURS, "tab");
  node.setAttribute(OURS, "notes");
  (tab as unknown as Element).append(node);
  return () => {
    from.append(node);
    tab.removeAttribute(OURS);
  };
}

/** Paseo's picture, and not ours over it. */
const imageIn = (view: PageNode) =>
  (Array.from(view.querySelectorAll("img")) as unknown as Element[]).find(
    (image) => image.closest(`[${OURS}]`) === null || image.closest(`[${OURS}]`) === view,
  );

/** Ours comes in place of Paseo's view, which is not seen meanwhile. */
async function takeOver(
  view: Element,
  pressed: Omit<Shown, "uri" | "leave">,
  take: Takers["over"],
) {
  if (!(await comesTrue(() => Boolean(imageIn(view)?.src)))) return;
  const overlay = view.closest(OVERLAY) as Element | null;
  if (overlay) overlay.style.visibility = "hidden";
  const leave = () => (view.querySelectorAll(CLOSE)[0] as Element | undefined)?.click();
  const opens = await take({ ...pressed, uri: imageIn(view)!.src, leave });
  if (!opens && overlay) overlay.style.visibility = "";
}

/** The chat of a view is on the page, and not under another tab. */
export function chatIsShown(view: unknown) {
  let around = (view as PageNode | null | undefined)?.parentElement ?? null;
  while (around && !around.querySelectorAll(COMPOSER).length) around = around.parentElement;
  return around !== null && isShown(around);
}

/** Whose chat a press was in: the view that shares the closest part of the page with it. */
export function nearest(views: ReadonlyMap<string, unknown>, from: PageNode | null): string | null {
  const shown = [...views].filter(([, view]) => chatIsShown(view));
  for (let around = from; around; around = around.parentElement) {
    const found = shown.find(([, view]) => around!.contains(view));
    if (found) return found[0];
  }
  return shown[0]?.[0] ?? null;
}

/** The workspace on the page, by its address. */
export const workspaceShown = () =>
  /\/workspace\/([^/?#]+)/.exec(web?.location.pathname ?? "")?.[1] ?? null;

export interface Picture extends Size {
  blob: Blob;
  /** An address of its own: Paseo takes its one back when it leaves the picture. */
  uri: string;
}

export async function readPicture(uri: string): Promise<Picture> {
  const blob = await (await fetch(uri)).blob();
  const own = URL.createObjectURL(blob);
  const image = await loaded(own);
  // A drawing can have no size of its own.
  return { blob, uri: own, width: image.naturalWidth || 1200, height: image.naturalHeight || 900 };
}

async function loaded(uri: string) {
  const image = new web!.Image();
  image.src = uri;
  await image.decode();
  return image;
}

export async function sameBytes(one: Blob, other: Blob): Promise<boolean> {
  if (one.size !== other.size) return false;
  const [a, b] = await Promise.all(
    [one, other].map(async (blob) => new Uint8Array(await blob.arrayBuffer())),
  );
  return a!.every((byte, at) => byte === b![at]);
}

/** The place in a chat's pictures of the one on the screen: the sizes tell which to compare. */
export async function findPicture(
  shown: Blob,
  all: readonly { size: number }[],
  read: (at: number) => Promise<string | null>,
): Promise<number | null> {
  for (const [at, { size }] of all.entries()) {
    if (size !== shown.size) continue;
    const uri = await read(at);
    if (uri && (await sameBytes(shown, await (await fetch(uri)).blob()))) return at;
  }
  return null;
}

/** One colour for every number, with a white edge: it is seen on a dark picture and on a light one. */
const INK = "#e6194b";
const EDGE = "#ffffff";

/** A disc with one corner, which points at the place. */
function drop(brush: Brush, { x, y, to }: Badge, radius: number, color: string) {
  const way = Math.atan2(to.y, to.x);
  brush.beginPath();
  brush.arc(x, y, radius, way + Math.PI / 4, way + (Math.PI * 7) / 4);
  brush.lineTo(x + to.x * radius, y + to.y * radius);
  brush.fillStyle = color;
  brush.fill();
}

/** The line of a box, in two colours as the numbers are. It is whole at the edge of the picture. */
function frame(brush: Brush, { x, y, far }: Area, size: Size, radius: number) {
  if (!far) return;
  const half = radius * 0.1;
  const across = (value: number) => Math.min(Math.max(value, half), size.width - half);
  const down = (value: number) => Math.min(Math.max(value, half), size.height - half);
  const [left, top] = [across(x), down(y)];
  brush.lineJoin = "round";
  for (const [color, wide] of [
    [EDGE, 0.42],
    [INK, 0.2],
  ] as const) {
    brush.strokeStyle = color;
    brush.lineWidth = radius * wide;
    brush.strokeRect(left, top, across(far.x) - left, down(far.y) - top);
  }
}

interface Numbers {
  pins: readonly Area[];
  /** The number of the first one. */
  first: number;
  radius: number;
}
/** The same numbers on the screen and in the picture that is sent. */
function paint(brush: Brush, size: Size, { pins, first, radius }: Numbers) {
  // A box covers no number.
  for (const pin of pins) frame(brush, pin, size, radius);
  pins.forEach((pin, index) => {
    const badge = badgeAt(pin, size, radius);
    const words = String(first + index);
    drop(brush, badge, radius, EDGE);
    drop(brush, badge, radius * 0.88, INK);
    brush.fillStyle = EDGE;
    brush.font = `700 ${radius * (words.length > 1 ? 1 : 1.15)}px system-ui, sans-serif`;
    brush.textAlign = "center";
    brush.textBaseline = "middle";
    brush.fillText(words, badge.x, badge.y + radius * 0.06);
  });
}

/** How many pixels of the screen make one of the page's. */
export const density = () => web?.devicePixelRatio ?? 1;

/** What a canvas can have at most: a phone draws nothing on a larger one. */
const MOST = 16_000_000;
/** The numbers over a picture that is shown `width` wide. */
export function Drawn({ picture, width, ...numbers }: Numbers & { picture: Size; width: number }) {
  const canvas = useRef<Canvas>(null);
  useEffect(() => {
    const brush = canvas.current?.getContext("2d");
    if (!web || !canvas.current || !brush) return;
    const scale = Math.min(
      (width / picture.width) * web.devicePixelRatio,
      Math.sqrt(MOST / (picture.width * picture.height)),
    );
    canvas.current.width = Math.round(picture.width * scale);
    canvas.current.height = Math.round(picture.height * scale);
    brush.setTransform(scale, 0, 0, scale, 0, 0);
    paint(brush, picture, numbers);
  });
  return createElement("canvas", {
    ref: canvas,
    style: { position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" },
  });
}

/** The picture at its own size, with its numbers in it. */
export async function withPins(
  picture: Picture,
  pins: readonly Area[],
  first: number,
): Promise<Blob> {
  const canvas = web!.document.createElement("canvas");
  const { width, height } = picture;
  canvas.width = width;
  canvas.height = height;
  const brush = canvas.getContext("2d")!;
  brush.drawImage(await loaded(picture.uri), 0, 0, width, height);
  paint(brush, picture, { pins, first, radius: radiusFor(picture) });
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  if (!blob) throw new Error("The picture cannot be drawn.");
  return blob;
}

/** Where a pointer is on the picture, in the picture's own pixels. */
export function pointOn(view: unknown, event: unknown, picture: Size): Point {
  const box = (view as PageNode).getBoundingClientRect();
  const { clientX, clientY } = event as { clientX: number; clientY: number };
  return {
    x: ((clientX - box.left) / box.width) * picture.width,
    y: ((clientY - box.top) / box.height) * picture.height,
  };
}

/** A place on the page. */
const onPage = ({ x, y }: Point) => ({ clientX: x, clientY: y });
export const pointAt = (view: unknown, place: Point, picture: Size) =>
  pointOn(view, onPage(place), picture);

export function middleOf(view: unknown): Point {
  const { left, top, width, height } = (view as PageNode).getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2 };
}

/** Scrolls the frame until a point of the picture is at a place on the page. */
export function scrollTo(frame: unknown, view: unknown, picture: Size, on: Point, to: Point) {
  const box = (view as PageNode).getBoundingClientRect();
  const node = frame as { scrollLeft: number; scrollTop: number };
  node.scrollLeft += box.left + (on.x / picture.width) * box.width - to.x;
  node.scrollTop += box.top + (on.y / picture.height) * box.height - to.y;
}

/** The middle button of a mouse: its number, and its part of the buttons that are held. */
const MIDDLE = 1;
const MIDDLE_HELD = 4;

/**
 * The wheel zooms, as two fingers on a trackpad do, and the middle button drags the picture. With
 * Shift, or sideways, the wheel scrolls it.
 */
export function watchFrame(
  frame: unknown,
  {
    zoom,
    drag,
    scroll,
  }: {
    zoom(by: number, at: Point): void;
    /** Where the middle button holds the picture, or null once nothing holds it. */
    drag(at: Point | null): void;
    scroll(to: Point): void;
  },
) {
  if (!web || !frame) return () => {};
  const node = frame as PageNode & { scrollLeft: number };
  let held = false;
  const release = () => {
    if (held) drag(null);
    held = false;
  };
  const heard: Record<string, (event: PageEvent) => void> = {
    wheel(event) {
      const { deltaX, deltaY, clientX, clientY } = event;
      // Always: a browser that scrolled once goes on to the end of the gesture, under the zoom.
      event.preventDefault();
      // A wheel turns a little under the finger that presses it.
      if (held) return;
      // A pinch comes with Ctrl, and zooms with Shift too.
      if ((event.shiftKey && !event.ctrlKey) || !deltaY) {
        // The point that a zoom held is no longer under the pointer.
        drag(null);
        node.scrollLeft += deltaX;
        node.scrollTop += deltaY;
        return;
      }
      zoom(Math.min(1.25, Math.max(0.8, Math.exp(-0.01 * deltaY))), { x: clientX, y: clientY });
    },
    pointerdown(event) {
      if (!isMiddle(event)) return;
      held = true;
      holdPointer(node, event);
      drag({ x: event.clientX, y: event.clientY });
    },
    pointermove(event) {
      if (!held) return;
      // Another button that is still held keeps the pointer, and says nothing when this one goes.
      if (event.buttons & MIDDLE_HELD) drag({ x: event.clientX, y: event.clientY });
      else release();
    },
    lostpointercapture: release,
    // The browser has uses of its own for this button: it scrolls by itself, or pastes, which
    // Chromium does on `mouseup` and Firefox on `auxclick`.
    mousedown: (event) => void (isMiddle(event) && event.preventDefault()),
    mouseup: (event) => void (isMiddle(event) && event.preventDefault()),
    auxclick: (event) => void (isMiddle(event) && event.preventDefault()),
    scroll: () => scroll({ x: node.scrollLeft, y: node.scrollTop }),
  };
  for (const [name, listener] of Object.entries(heard))
    node.addEventListener(name, listener, { passive: false });
  return () => {
    for (const [name, listener] of Object.entries(heard)) node.removeEventListener(name, listener);
  };
}
const isMiddle = (event: PageEvent) => (event as PageEvent & { button: number }).button === MIDDLE;

/** A press goes on when the pointer leaves the picture, and never scrolls the page. */
export function holdPointer(view: unknown, event: unknown) {
  const { pointerId } = event as { pointerId: number };
  (view as { setPointerCapture(id: number): void }).setPointerCapture(pointerId);
}

export function wordsIn(composer: PageNode | null) {
  const box = boxIn(composer);
  return box ? wordsOf(box) : "";
}

const wait = (time: number) => new Promise((resolve) => setTimeout(resolve, time));
/** How long Paseo takes at most to show a picture that it was given, or to take one out. */
const TAKES = 5000;
export async function comesTrue(holds: () => boolean) {
  for (const end = Date.now() + TAKES; Date.now() < end; await wait(30)) if (holds()) return true;
  return false;
}

/** The line that has pictures in it, maybe: one with only comments is not on the screen. */
const foldedIn = (composer: PageNode) => {
  const folded = composer.querySelectorAll(FOLDED)[0] as Element | undefined;
  return folded && !onlyComments(folded) ? folded : undefined;
};
/** The one list that is open. */
const list = () => web!.document.querySelectorAll(LIST)[0];
const picturesOf = (composer: PageNode) => {
  const around = foldedIn(composer) ? list() : composer;
  return around ? chipsOf(around) : [];
};
/** Paseo folds the pictures into one line when they do not fit: it is opened to see them. */
async function unfold(composer: PageNode) {
  const folded = foldedIn(composer);
  if (!folded || list()) return;
  folded.click();
  await comesTrue(() => list() !== undefined);
}
function fold() {
  if (!list()) return;
  // A sheet on a narrow page has a button for it. On a wide one, a press beside the list does it.
  const { document } = web!;
  const beside = document.querySelectorAll(POPOVER)[0]?.parentElement?.querySelectorAll("div")[0];
  ((document.querySelectorAll(LIST_CLOSE)[0] ?? beside) as Element | undefined)?.click();
}

/** What the line of a message box shows: it changes with each picture that comes or goes. */
const lineIn = (composer: PageNode) =>
  `${chipsOf(composer).length} ${foldedIn(composer)?.textContent ?? ""}`;

/**
 * Gives a message box the picture as a paste does, which is the one way in that Paseo has, and
 * writes its notes. `had` is its place in the message box when it was there: that one is taken out.
 */
export async function putInBox(
  composer: PageNode,
  blob: Blob,
  { size, first, lines }: { size: Size; first: number; lines: readonly string[] },
  had: number | null,
): Promise<void> {
  const { File, DataTransfer } = web!;
  const box = boxIn(composer);
  if (!box) throw new Error("The message box is not on the page.");
  const words = wordsOf(box);
  const writeAll = (text: string) => {
    // The dialog over a narrow page takes the focus back as soon as it hears that the box has it:
    // the words would then go in beside the old ones, at the caret. So it does not hear.
    const unheard = (event: Stoppable) => event.stopPropagation();
    web!.addEventListener("focus", unheard, true);
    focusBox(box);
    select(box, 0, wordsOf(box).length);
    write(box, text);
    web!.removeEventListener("focus", unheard, true);
  };
  await unfold(composer);
  let place = picturesOf(composer).length + 1;
  let line = lineIn(composer);
  const changes = () => comesTrue(() => lineIn(composer) !== line);
  focusBox(box);
  const files = new DataTransfer();
  files.items.add(new File([blob], nameOf(first + lines.length - 1), { type: "image/png" }));
  box.dispatchEvent(pasteOf(web!, "paste", files));
  if (!(await changes())) {
    fold();
    writeAll(words);
    throw new Error("The message box did not take the picture.");
  }
  let replaced = false;
  if (had) {
    line = lineIn(composer);
    await unfold(composer);
    const old = picturesOf(composer)[had - 1]?.querySelectorAll("button, [role=button]")[1];
    (old as Element | undefined)?.click();
    replaced = Boolean(old) && (await changes());
    // The plugin takes its name out of the words a moment later.
    await wait(50);
    if (replaced) place -= 1;
  }
  fold();
  const old = had && replaced ? had : undefined;
  if (!lines.length) return writeAll(wordsWithout(words, place, old));
  // What is typed next is not a part of the last note.
  const text = notesText(place, size, lines, first);
  writeAll(`${wordsWith(words, place, text, old).trimEnd()}\n\n`);
}

/** Sends the message once the editor is gone: it held the focus, which says whose message it is. */
export async function sendAfter(editor: unknown, composer: PageNode) {
  await comesTrue(() => !web!.document.body.contains(editor));
  const box = boxIn(composer);
  if (box) focusBox(box);
  pressSend();
}

const REACHED = "button:focus-visible, [role=button]:focus-visible";

export interface Keys {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  /** It is held down. */
  repeat: boolean;
  /** Tab brought the user to a button. One that was clicked has the focus too, and does not count. */
  onButton: boolean;
  /** What is under the view has the focus, such as the message box: Paseo's dialog hears no Esc. */
  outside: boolean;
  /** The key is in the field of a note. */
  inField: boolean;
  /** Paseo does not see it. */
  take(): void;
}

/**
 * Puts a view over the whole page, or over its own tab, and gives it the keys: a text field keeps
 * them to itself. Over the page it has them wherever the focus is: Paseo's own view of the picture can
 * give it back to the message box late, where ↵ would send. In Paseo's app, the top of the page moves the window otherwise.
 */
export function fillPage(view: unknown, over: boolean, press: (event: Keys) => void) {
  if (!web || !view) return () => {};
  const node = view as Element;
  const { style } = node;
  const position = over ? "fixed" : "absolute";
  Object.assign(style, { position, inset: "0px", zIndex: "10", outline: "none" });
  node.setAttribute("tabindex", "-1");
  if (over) {
    style.paddingTop = "env(safe-area-inset-top)";
    style.paddingBottom = "env(safe-area-inset-bottom)";
    style["-webkit-app-region"] = "no-drag";
    // The dialog gives the focus to its own close button, which is under the view.
    setTimeout(() => node.contains(web.document.activeElement) || node.focus(), 60);
  }
  const listener = (event: Parameters<Parameters<PageNode["addEventListener"]>[1]>[0]) => {
    const outside = !node.contains(event.target);
    const { key, repeat } = event as unknown as { key: string; repeat: boolean };
    press({
      ...{ key, repeat, outside },
      metaKey: event.metaKey,
      ctrlKey: event.ctrlKey,
      shiftKey: event.shiftKey,
      onButton: !outside && event.target.closest(REACHED) !== null,
      inField: !outside && (event.target as Element).selectionStart !== undefined,
      take() {
        event.preventDefault();
        event.stopPropagation();
      },
    });
  };
  const heard = (over ? web : node) as Pick<PageNode, "addEventListener" | "removeEventListener">;
  heard.addEventListener("keydown", listener, { capture: true });
  return () => heard.removeEventListener("keydown", listener, { capture: true });
}

/** Out of the field of a note. */
export const toPage = (view: unknown) => (view as Element | null)?.focus();

/** The note that had the focus is gone: the keys still come to the page. */
export function keepKeys(view: unknown) {
  const active = web?.document.activeElement;
  if (view && (!active || active === web?.document.body)) (view as Element).focus();
}

/** Paseo's app on a Mac draws the buttons of its window over the start of the page. */
export const underWindow = /Macintosh.*Electron/.test(web?.navigator.userAgent ?? "");
