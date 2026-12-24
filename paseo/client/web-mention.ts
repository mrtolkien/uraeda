import { BOX, CHIP, type PageNode, page } from "./web.ts";
import { boxOf } from "./web-dock.ts";
import { type Open, openMention, withMention, written } from "./mention-words.ts";

interface Words extends PageNode {
  readonly value: string;
  readonly selectionStart: number;
  focus(): void;
  setSelectionRange(start: number, end: number): void;
}
interface Key {
  key: string;
  target: PageNode;
  isComposing: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  preventDefault(): void;
  stopImmediatePropagation(): void;
}
type Listen = (name: string, listener: (event: Key) => void, capture: boolean) => void;
/** The window hears a key before all that Paseo has on the page. */
const top = globalThis as unknown as { addEventListener: Listen; removeEventListener: Listen };

const wordsOf = (view: unknown) => boxOf(view)?.querySelectorAll(BOX)[0] as Words | undefined;

const PLACE = "workspace-deck-entry-";

/** The workspace that a view is drawn in: Paseo does not say it to the message box of a draft. */
export function workspaceAround(view: unknown): string | null {
  const place = (view as PageNode | null)?.closest?.(`[data-testid^="${PLACE}"]`);
  return place?.getAttribute("data-testid")?.split(":").at(-1) ?? null;
}

/** Says which mention is being written in the message box of a view, at each change of its words. */
export function watchMention(view: unknown, tell: (open: Open | null) => void) {
  if (!page) return () => {};
  const { document } = page;
  let open = false;
  const say = (next: Open | null) => {
    open = next !== null;
    tell(next);
  };
  const look = (words: Words) => say(openMention(words.value, words.selectionStart));
  const typed = ({ target }: { target: PageNode }) => {
    if (target === wordsOf(view)) look(target as Words);
  };
  // The cursor alone closes a mention, or follows it. It never opens one.
  const moved = () => {
    const words = open ? wordsOf(view) : undefined;
    if (words) look(words);
  };
  const left = ({ target }: { target: PageNode }) => {
    if (open && target === wordsOf(view)) say(null);
  };
  document.addEventListener("input", typed);
  document.addEventListener("selectionchange", moved);
  document.addEventListener("focusout", left);
  return () => {
    document.removeEventListener("input", typed);
    document.removeEventListener("selectionchange", moved);
    document.removeEventListener("focusout", left);
  };
}

/** Takes the keys of the list while it is open: `press` says whether the key was one of them. */
export function takeKeys(view: unknown, press: (key: string) => boolean) {
  const down = (event: Key) => {
    const { key, target, isComposing, metaKey, ctrlKey, altKey, shiftKey } = event;
    if (isComposing || metaKey || ctrlKey || altKey || shiftKey) return;
    if (target !== wordsOf(view) || !press(key)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  top.addEventListener("keydown", down, true);
  return () => top.removeEventListener("keydown", down, true);
}

/** Writes a mention as if it were typed: Paseo sees it, and the user can undo it. */
export function writeMention(view: unknown, open: Open, label: string) {
  const words = wordsOf(view);
  if (!page || !words) return;
  const { cursor } = withMention(words.value, open, label);
  words.focus();
  words.setSelectionRange(open.from, open.to);
  page.document.execCommand("insertText", false, written(label, words.value.slice(open.to)));
  words.setSelectionRange(cursor, cursor);
}

/** A press on the chip of a mention, told by its words: `open` says whether it is one. */
export function watchMentionChips(open: (words: string) => boolean) {
  if (!page) return () => {};
  const { document } = page;
  const press = (event: Parameters<Parameters<PageNode["addEventListener"]>[1]>[0]) => {
    const chip = event.target.closest?.(CHIP);
    if (!chip || chip.querySelectorAll('[role="button"]')[1]?.contains(event.target)) return;
    if (!open((chip.textContent ?? "").trim())) return;
    event.preventDefault();
    event.stopPropagation();
  };
  document.addEventListener("click", press, { capture: true });
  return () => document.removeEventListener("click", press, { capture: true });
}
