import type { PageNode } from "./web.ts";

/**
 * Paseo's message box has two shapes: a text area up to 0.22.4, and after it an editor, where a
 * file, a skill or a command stands in the words as a pill. All that this plugin reads and writes
 * of a message box goes through here. Places are counted in the words as Paseo sends them.
 */
export const BOX = "textarea[data-composer-input], [data-prompt-editor]";

/**
 * What says that words came or went. The editor makes a paste and a cut itself, with no `input`
 * event: it has made it once the event is at the top of the page.
 */
export const CHANGES = ["input", "paste", "cut"] as const;

const TEXT = 3;
const ELEMENT = 1;
/** A pill shows a short name, and keeps the words it stands for. */
const PILL = "data-token-source";

/** The parts of the page's nodes that are read here. */
interface Part {
  readonly nodeType: number;
  readonly textContent: string | null;
  readonly childNodes: ArrayLike<Part>;
  getAttribute(name: string): string | null;
  contains(other: unknown): boolean;
}
interface Point {
  node: Part;
  offset: number;
}
interface Window {
  Event: new (name: string) => object;
  ClipboardEvent: new (name: string, options: object) => object;
  DataTransfer: new () => { setData(type: string, words: string): void };
}
export type Box = PageNode &
  Part & {
    readonly value: string;
    readonly selectionStart: number;
    readonly selectionEnd: number;
    setSelectionRange(start: number, end: number): void;
    readonly ownerDocument: {
      readonly defaultView: Window;
      execCommand(name: string, ui: boolean, words: string): boolean;
      dispatchEvent(event: object): void;
      getSelection(): {
        readonly anchorNode: Part | null;
        readonly anchorOffset: number;
        readonly focusNode: Part | null;
        readonly focusOffset: number;
        setBaseAndExtent(from: Part, fromOffset: number, to: Part, toOffset: number): void;
      } | null;
    };
  };

/** The field of a message box, given the whole of it. */
export const boxIn = (composer: PageNode | null | undefined) =>
  (composer?.querySelectorAll(BOX)[0] as Box | undefined) ?? null;
/** The field that an event is in. */
export const boxAt = (target: PageNode) => (target.closest?.(BOX) as Box | null) ?? null;

const isArea = (box: Box) => box.tagName === "TEXTAREA";

/** What a part of the editor reads as, up to a place in it when one is given. */
function read(root: Part, until: Point | null, lines: boolean): string {
  let words = "";
  let there = false;
  const walk = (part: Part) => {
    if (part.nodeType === TEXT) {
      const text = part.textContent ?? "";
      there = until?.node === part;
      words += there ? text.slice(0, until!.offset) : text;
      return;
    }
    if (part.nodeType !== ELEMENT) return;
    const pill = part.getAttribute(PILL);
    if (pill !== null) {
      there = Boolean(until && part.contains(until.node));
      words += pill;
      return;
    }
    const inside = Array.from(part.childNodes);
    for (let at = 0; at < inside.length && !there; at++) {
      there = until?.node === part && until.offset === at;
      if (there) return;
      // Each line of the editor is a paragraph of its own.
      if (lines && part === root && at > 0) words += "\n";
      walk(inside[at]!);
    }
    there ||= until?.node === part;
  };
  walk(root);
  return words;
}

export const wordsOf = (box: Box): string => (isArea(box) ? box.value : read(box, null, true));

/** Where a place of the words is in a line of the editor. */
function within(line: Part, left: number): Point {
  const inside = Array.from(line.childNodes);
  // After the last words or pill: the editor ends a line with marks of its own.
  let end = 0;
  for (const [at, part] of inside.entries()) {
    const text = part.nodeType === TEXT;
    const pill = text ? null : part.getAttribute(PILL);
    const { length } = text || pill === null ? read(part, null, false) : pill;
    if (!length) continue;
    if (text && left <= length) return { node: part, offset: left };
    if (pill !== null && left < length) return { node: line, offset: left ? at + 1 : at };
    if (!text && pill === null && left <= length) return within(part, left);
    left -= length;
    end = at + 1;
  }
  return { node: line, offset: end };
}

function pointAt(box: Box, place: number): Point {
  const lines = Array.from(box.childNodes);
  let left = place;
  for (const [at, line] of lines.entries()) {
    const { length } = read(line, null, false);
    if (left <= length || at === lines.length - 1) return within(line, Math.min(left, length));
    left -= length + 1;
  }
  return { node: box, offset: 0 };
}

/** What is selected. With the cursor elsewhere, the editor says nothing: the end of the words. */
export function selectionOf(box: Box): { start: number; end: number } {
  if (isArea(box)) return { start: box.selectionStart, end: box.selectionEnd };
  const selection = box.ownerDocument.getSelection();
  const { anchorNode, focusNode, anchorOffset = 0, focusOffset = 0 } = selection ?? {};
  if (!anchorNode || !focusNode || !box.contains(anchorNode) || !box.contains(focusNode)) {
    const { length } = wordsOf(box);
    return { start: length, end: length };
  }
  const [one, other] = [
    { node: anchorNode, offset: anchorOffset },
    { node: focusNode, offset: focusOffset },
  ].map((point) => read(box, point, true).length) as [number, number];
  return { start: Math.min(one, other), end: Math.max(one, other) };
}

/**
 * The editor follows the page's selection a moment later. Told of it, it takes it at once, and
 * what is written next goes there.
 */
const tellSelection = ({ ownerDocument }: Box) =>
  ownerDocument.dispatchEvent(new ownerDocument.defaultView.Event("selectionchange"));

export function select(box: Box, start: number, end = start): void {
  if (isArea(box)) return box.setSelectionRange(start, end);
  const [from, to] = [pointAt(box, start), pointAt(box, end)];
  box.ownerDocument.getSelection()?.setBaseAndExtent(from.node, from.offset, to.node, to.offset);
  tellSelection(box);
}

/** Gives a box the keys. Its cursor stays where it was. */
export function focusBox(box: Box, options?: { preventScroll: boolean }): void {
  box.focus(options);
  // The browser puts it at the start of an editor, which then puts its own back once it hears.
  if (!isArea(box)) tellSelection(box);
}

/**
 * Writes over the selection of a box that has the keys, as the user's own hand does: Paseo sees
 * it, and the user can undo it. The editor gets it as a paste or a cut, which keeps lines whole.
 */
export function write(box: Box, words: string): void {
  const { ownerDocument } = box;
  if (isArea(box))
    return void ownerDocument.execCommand(words ? "insertText" : "delete", false, words);
  const { DataTransfer } = ownerDocument.defaultView;
  const data = new DataTransfer();
  if (words) data.setData("text/plain", words);
  box.dispatchEvent(pasteOf(ownerDocument.defaultView, words ? "paste" : "cut", data));
}

/**
 * A paste or a cut, as the box's own handlers take it. Its data is put on by hand: Firefox takes
 * none from the constructor.
 */
export function pasteOf(
  { ClipboardEvent }: Pick<Window, "ClipboardEvent">,
  name: "paste" | "cut",
  data: object,
): object {
  const event = new ClipboardEvent(name, { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", { value: data });
  return event;
}
