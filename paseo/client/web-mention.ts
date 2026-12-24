import { CHIP, type PageNode, page } from "./web.ts";
import {
  type Box,
  boxAt,
  boxIn,
  CHANGES,
  focusBox,
  select,
  selectionOf,
  wordsOf,
  write,
} from "./web-box.ts";
import { boxOf } from "./web-dock.ts";
import { type Open, openMention, withMention, written } from "./mention-words.ts";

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

const fieldOf = (view: unknown) => boxIn(boxOf(view));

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
  const look = (box: Box) => say(openMention(wordsOf(box), selectionOf(box).start));
  const own = (target: PageNode) => {
    const box = boxAt(target);
    return box && box === fieldOf(view) ? box : null;
  };
  const typed = ({ target }: { target: PageNode }) => {
    const box = own(target);
    if (box) look(box);
  };
  // The cursor alone closes a mention, or follows it. It never opens one.
  const moved = () => {
    const box = open ? fieldOf(view) : null;
    if (box) look(box);
  };
  const left = ({ target }: { target: PageNode }) => {
    if (open && own(target)) say(null);
  };
  for (const name of CHANGES) document.addEventListener(name, typed);
  document.addEventListener("selectionchange", moved);
  document.addEventListener("focusout", left);
  return () => {
    for (const name of CHANGES) document.removeEventListener(name, typed);
    document.removeEventListener("selectionchange", moved);
    document.removeEventListener("focusout", left);
  };
}

/** Takes the keys of the list while it is open: `press` says whether the key was one of them. */
export function takeKeys(view: unknown, press: (key: string) => boolean) {
  const down = (event: Key) => {
    const { key, target, isComposing, metaKey, ctrlKey, altKey, shiftKey } = event;
    if (isComposing || metaKey || ctrlKey || altKey || shiftKey) return;
    const box = boxAt(target);
    if (!box || box !== fieldOf(view) || !press(key)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  top.addEventListener("keydown", down, true);
  return () => top.removeEventListener("keydown", down, true);
}

/** Writes a mention as if it were typed: Paseo sees it, and the user can undo it. */
export function writeMention(view: unknown, open: Open, label: string) {
  const box = fieldOf(view);
  if (!box) return;
  const words = wordsOf(box);
  const { cursor } = withMention(words, open, label);
  focusBox(box);
  select(box, open.from, open.to);
  write(box, written(label, words.slice(open.to)));
  select(box, cursor);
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
