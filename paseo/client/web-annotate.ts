import { createElement, useEffect, useRef } from "react";
import {
  badgeAt,
  boxOfMark,
  headOf,
  marksIn,
  type Mark,
  nameOf,
  type Point,
  type Size,
  sizesFor,
  wordsWith,
} from "./marks-drawn.ts";
import { BOX, COMPOSER, type PageNode, page } from "./web.ts";
import { onlyComments, pressSend } from "./web-dock.ts";

/** What this file uses of the page beside what `web.ts` does. */
interface Brush {
  lineWidth: number;
  lineCap: string;
  lineJoin: string;
  strokeStyle: string;
  fillStyle: string;
  font: string;
  textAlign: string;
  textBaseline: string;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  arc(x: number, y: number, radius: number, from: number, to: number): void;
  rect(x: number, y: number, width: number, height: number): void;
  stroke(): void;
  fill(): void;
  fillText(words: string, x: number, y: number): void;
  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  clearRect(x: number, y: number, width: number, height: number): void;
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
  value: string;
  selectionStart: number;
  setSelectionRange(start: number, end: number): void;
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
    execCommand(name: string, ui: boolean, words: string): boolean;
  };
}
const web = page as unknown as Page | null;

/** Paseo's app on a phone can neither draw a picture nor take one from a plugin. */
export const annotates = web !== null;

const TOOLBAR = '[data-testid="zoomable-viewport-toolbar"]';
const LIGHTBOX = '[data-testid="attachment-lightbox"]';
const FILE = '[data-testid="image-file-preview"]';
const CLOSE = '[data-testid="attachment-lightbox-close"]';
const CHIP = '[data-testid="composer-image-attachment-pill"]';
const FOLDED = '[data-testid="attachment-summary"]';
const LIST = '[data-testid="attachment-list"]';
const POPOVER = '[data-testid="combobox-desktop-container"]';
const LIST_CLOSE =
  '[data-testid="attachment-sheet"] [role="button"], [data-testid="attachment-sheet"] button';
const OURS = "data-uraeda-annotate";
const SEEN = "uraeda-picture";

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
  /** How many marks it came with. */
  marked: number;
  /** Leaves the view of the picture, when it is over the page. */
  leave(): void;
}

const LOOK = `
@keyframes ${SEEN} { to { outline-color: transparent } }
${TOOLBAR} { animation: ${SEEN} 1ms }
[${OURS}] {
  position: absolute; transform: translateY(-50%); z-index: 2; height: 28px; padding: 0 12px 0 9px;
  display: flex; align-items: center; gap: 6px; border-radius: 7px; cursor: pointer;
  border: 1px solid var(--colors-border); background: var(--colors-surface2);
  color: var(--colors-foreground); font: 500 13px system-ui, sans-serif;
}
[${OURS}]:hover { border-color: var(--colors-foreground-muted) }
@media (pointer: coarse) { [${OURS}] { height: 36px } }`;
/** How far Paseo's buttons are from the edge, and ours from them. */
const GAP = 8;
const PENCIL =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.600 4.600a2 2 0 0 1-2.800 0l-5.200-5.200a2 2 0 0 1 0-2.800L14 4"/></svg>';

/**
 * Puts "Annotate" on each picture that Paseo shows large, over the chat or in a tab. Paseo tells no
 * plugin when it shows one: a style with an animation says when its toolbar comes on the page.
 * `annotate` says whether there is a message box for the picture.
 */
export function watchPictures(annotate: (picture: Shown) => boolean) {
  if (!web) return () => {};
  const { document } = web;
  const style = document.createElement("style");
  style.innerHTML = LOOK;
  document.body.append(style);
  let pressed: Omit<Shown, "uri" | "leave"> = { from: null, place: null, marked: 0 };

  const press = ({ target }: { target: PageNode }) => {
    if (target.closest?.(`${LIGHTBOX}, [${OURS}]`)) return;
    const chip = target.closest?.(CHIP) ?? null;
    // The pictures of a folded line are listed apart from their message box. Those of a message
    // that was sent have no button to take them out.
    const listed = chip && chip.querySelectorAll("button, [role=button]").length > 1;
    const around = chip?.closest(COMPOSER) ?? (listed ? chip.closest(LIST) : null);
    const place = around ? chipsOf(around).indexOf(chip as Element) + 1 : 0;
    let named: PageNode | null = target;
    while (named && !named.textContent) named = named.parentElement;
    pressed = { from: target, place: place || null, marked: marksIn(named?.textContent ?? "") };
  };
  const seen = ({ target, animationName }: { target: PageNode; animationName: string }) => {
    if (animationName !== SEEN) return;
    const view = target.closest(`${LIGHTBOX}, ${FILE}`) as Element | null;
    if (!view || view.querySelectorAll(`[${OURS}]`).length) return;
    const over = view.closest(LIGHTBOX) !== null;
    const { from, place, marked } = pressed;
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute(OURS, "");
    // Beside Paseo's own buttons, which are fewer in a tab and larger on a narrow page.
    const { offsetWidth, offsetHeight, offsetTop } = target as Element;
    Object.assign(button.style, {
      top: `${offsetTop + offsetHeight / 2}px`,
      right: `${offsetWidth + GAP * 2}px`,
    });
    button.innerHTML = `${PENCIL}<span>Annotate</span>`;
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      const image = view.querySelectorAll("img")[0] as unknown as Element | undefined;
      if (!image) return;
      const opens = annotate({
        uri: image.src,
        from: over ? from : view,
        place: over ? place : null,
        marked: over ? marked : 0,
        leave: () =>
          over ? (view.querySelectorAll(CLOSE)[0] as Element | undefined)?.click() : undefined,
      });
      if (!opens) button.innerHTML = "<span>Open a chat first</span>";
    });
    view.append(button);
  };
  document.addEventListener("click", press, true);
  document.addEventListener("animationstart", seen, true);
  return () => {
    document.removeEventListener("click", press, true);
    document.removeEventListener("animationstart", seen, true);
    for (const button of Array.from(document.querySelectorAll(`[${OURS}]`))) button.remove();
    style.remove();
  };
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

/** One colour for every mark, with a white edge: it is seen on a dark picture and on a light one. */
const INK = "#e6194b";
const EDGE = "#ffffff";

function trace(brush: Brush, mark: Mark, line: number) {
  const [from, ...rest] = mark.points as [Point, ...Point[]];
  brush.beginPath();
  if (mark.kind === "box") {
    const { x, y, width, height } = boxOfMark(mark);
    brush.rect(x, y, width, height);
  } else {
    brush.moveTo(from.x, from.y);
    for (const { x, y } of rest) brush.lineTo(x, y);
  }
  if (mark.kind === "arrow") {
    const to = rest[0]!;
    const [one, other] = headOf(from, to, line);
    brush.moveTo(one.x, one.y);
    brush.lineTo(to.x, to.y);
    brush.lineTo(other.x, other.y);
  }
  brush.stroke();
}

/** The same drawing on the screen and in the picture that is sent. */
function paint(
  brush: Brush,
  size: Size,
  { marks, first, active }: { marks: readonly Mark[]; first: number; active: number | null },
) {
  const { line, badge } = sizesFor(size);
  brush.lineCap = brush.lineJoin = "round";
  for (const mark of marks) {
    if (mark.kind === "pin") continue;
    const thick = mark.id === active ? line * 1.6 : line;
    brush.lineWidth = thick + line;
    brush.strokeStyle = EDGE;
    trace(brush, mark, line);
    brush.lineWidth = thick;
    brush.strokeStyle = INK;
    trace(brush, mark, line);
  }
  // Every number is over every line.
  marks.forEach((mark, index) => {
    const { x, y } = badgeAt(mark, size);
    const disc = (radius: number, color: string) => {
      brush.beginPath();
      brush.arc(x, y, radius, 0, Math.PI * 2);
      brush.fillStyle = color;
      brush.fill();
    };
    disc(badge, EDGE);
    disc(badge - line / 2, INK);
    brush.fillStyle = EDGE;
    brush.font = `700 ${badge * 1.15}px system-ui, sans-serif`;
    brush.textAlign = "center";
    brush.textBaseline = "middle";
    brush.fillText(String(first + index), x, y + badge * 0.06);
  });
}

/** The marks over a picture that is shown `width` wide. */
export function Drawn({
  picture,
  width,
  marks,
  first,
  active,
}: {
  picture: Size;
  width: number;
  marks: readonly Mark[];
  /** The number of the first one. */
  first: number;
  active: number | null;
}) {
  const canvas = useRef<Canvas>(null);
  useEffect(() => {
    const brush = canvas.current?.getContext("2d");
    if (!web || !canvas.current || !brush) return;
    const scale = (width / picture.width) * web.devicePixelRatio;
    canvas.current.width = Math.round(picture.width * scale);
    canvas.current.height = Math.round(picture.height * scale);
    brush.setTransform(scale, 0, 0, scale, 0, 0);
    paint(brush, picture, { marks, first, active });
  });
  return createElement("canvas", {
    ref: canvas,
    style: { position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" },
  });
}

/** The picture at its own size, with its marks in it. */
export async function withMarks(
  picture: Picture,
  marks: readonly Mark[],
  first: number,
): Promise<Blob> {
  const canvas = web!.document.createElement("canvas");
  const { width, height } = picture;
  canvas.width = width;
  canvas.height = height;
  const brush = canvas.getContext("2d")!;
  brush.drawImage(await loaded(picture.uri), 0, 0, width, height);
  paint(brush, picture, { marks, first, active: null });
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

/** A drag goes on when the pointer leaves the picture, and never scrolls the page. */
export function holdPointer(view: unknown, event: unknown) {
  const { pointerId } = event as { pointerId: number };
  (view as { setPointerCapture(id: number): void }).setPointerCapture(pointerId);
}

const boxIn = (composer: PageNode) => composer.querySelectorAll(BOX)[0] as Element | undefined;
export const wordsIn = (composer: PageNode | null) => (composer && boxIn(composer)?.value) ?? "";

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
 * writes its notes. A picture of the message box that was drawn on is then taken out.
 */
export async function putInBox(
  composer: PageNode,
  blob: Blob,
  { first, notes }: { first: number; notes: readonly string[] },
  had?: { place: number; notes: readonly string[] },
): Promise<void> {
  const { File, DataTransfer, ClipboardEvent, document } = web!;
  const box = boxIn(composer);
  if (!box) throw new Error("The message box is not on the page.");
  const words = box.value;
  const write = (text: string) => {
    box.focus();
    box.setSelectionRange(0, box.value.length);
    // As if it were typed: Paseo sees it, and the user can undo it.
    document.execCommand(text ? "insertText" : "delete", false, text);
  };
  await unfold(composer);
  let place = picturesOf(composer).length + 1;
  let line = lineIn(composer);
  const changes = () => comesTrue(() => lineIn(composer) !== line);
  box.focus();
  const files = new DataTransfer();
  files.items.add(new File([blob], nameOf(first + notes.length - 1), { type: "image/png" }));
  box.dispatchEvent(
    new ClipboardEvent("paste", { clipboardData: files, bubbles: true, cancelable: true }),
  );
  if (!(await changes())) {
    fold();
    write(words);
    throw new Error("The message box did not take the picture.");
  }
  let replaced = false;
  if (had) {
    line = lineIn(composer);
    await unfold(composer);
    const old = picturesOf(composer)[had.place - 1]?.querySelectorAll("button, [role=button]")[1];
    (old as Element | undefined)?.click();
    replaced = Boolean(old) && (await changes());
    // The plugin takes its name out of the words a moment later.
    await wait(50);
    if (replaced) place -= 1;
  }
  fold();
  // What is typed next is not a part of the last note.
  write(`${wordsWith(words, place, notes, replaced ? had : undefined, first).trimEnd()}\n\n`);
}

/** Sends the message once the editor is gone: it held the focus, which says whose message it is. */
export async function sendAfter(editor: unknown, composer: PageNode) {
  await comesTrue(() => !web!.document.body.contains(editor));
  boxIn(composer)?.focus();
  pressSend();
}

export interface Keys {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  /** The key is in the field of a note. */
  inField: boolean;
  /** Words are in that field, and the key is about them. */
  inWords: boolean;
  /** Paseo does not see it. */
  take(): void;
}

/**
 * Puts a view over the whole page, and gives it the keys: a text field keeps them to itself. In
 * Paseo's app, the top of the page moves the window otherwise.
 */
export function fillPage(view: unknown, press: (event: Keys) => void) {
  if (!web || !view) return () => {};
  const node = view as Element;
  const { style } = node;
  Object.assign(style, { position: "fixed", inset: "0px", zIndex: "10", outline: "none" });
  style.paddingTop = "env(safe-area-inset-top)";
  style.paddingBottom = "env(safe-area-inset-bottom)";
  style["-webkit-app-region"] = "no-drag";
  node.setAttribute("tabindex", "-1");
  // The dialog gives the focus to its own close button, which is under the view.
  setTimeout(() => node.contains(web.document.activeElement) || node.focus(), 60);
  const listener = (event: Parameters<Parameters<PageNode["addEventListener"]>[1]>[0]) => {
    const { key } = event as unknown as { key: string };
    press({
      key,
      metaKey: event.metaKey,
      ctrlKey: event.ctrlKey,
      inField: (event.target as Element).selectionStart !== undefined,
      inWords: Boolean((event.target as Element).value),
      take() {
        event.preventDefault();
        event.stopPropagation();
      },
    });
  };
  node.addEventListener("keydown", listener, { capture: true });
  return () => node.removeEventListener("keydown", listener, { capture: true });
}

/** Out of the field of a note. */
export const toPage = (view: unknown) => (view as Element | null)?.focus();

/** The same for a key that the field does not get. False when no note has the focus. */
export function leaveNote(view: unknown): boolean {
  const active = web?.document.activeElement;
  if (!active || active.selectionStart === undefined || !(view as Element).contains(active))
    return false;
  toPage(view);
  return true;
}

/** The note that had the focus is gone: the keys still come to the page. */
export function keepKeys(view: unknown) {
  const active = web?.document.activeElement;
  if (view && (!active || active === web?.document.body)) (view as Element).focus();
}

/** Paseo's app on a Mac draws the buttons of its window over the start of the page. */
export const underWindow = /Macintosh.*Electron/.test(web?.navigator.userAgent ?? "");
