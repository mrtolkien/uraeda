import {
  choice,
  choose,
  chosenPart,
  choosePart,
  commentOn,
  commentOnChoice,
  openField,
} from "./choice.ts";
import { keyOf, type Part, partsShown } from "./comments.ts";
import {
  COMPOSER,
  holdTop,
  type PageEvent,
  type PageNode,
  page,
  scrollerOf,
  scrollUp,
  type TextBox,
} from "./web.ts";
import { boxIn, focusBox } from "./web-box.ts";
import { addStyle, boxOf } from "./web-dock.ts";

/** What stays free above and under a part that the keys bring on screen: pills cover the chat's end. */
const FREE = 56;
/** And under a field: Paseo's arrow to the chat's end is over the pills. */
const UNDER = 104;
/** Room for the button over the words. */
const OVER = 44;

const nodeOf = ({ view }: Part) => view as PageNode;
const boxOfPart = (part: Part) => nodeOf(part).getBoundingClientRect();

/** The words that are selected, and the part that they end in. They can start in one before it. */
function selected(): {
  part: Part;
  words: string;
  at: { left: number; top: number; under: boolean };
} | null {
  const selection = page?.getSelection();
  if (!page || !selection || selection.isCollapsed || !selection.rangeCount) return null;
  const range = selection.getRangeAt(0);
  const words = selection.toString().trim();
  const parts = partsShown()
    .filter((part) => range.intersectsNode(nodeOf(part)))
    .sort((a, b) => boxOfPart(a).top - boxOfPart(b).top);
  // Three clicks on a part take the very start of the next one too.
  const last = parts.at(-1);
  if (
    parts.length > 1 &&
    last &&
    range.endOffset === 0 &&
    nodeOf(last).contains(range.endContainer)
  )
    parts.pop();
  const part = parts.at(-1);
  if (!part || !words) return null;
  const lines = Array.from(range.getClientRects()).filter(({ width }) => width > 0);
  const [from, first, end] = [boxOfPart(part), lines[0], lines.at(-1)];
  if (!first || !end) return null;
  const pane = scrollerOf(nodeOf(part), page)?.getBoundingClientRect();
  const under = first.top - (pane?.top ?? 0) < OVER;
  const line = under ? end : first;
  return {
    part,
    words,
    at: {
      left: line.left + line.width / 2 - from.left,
      top: (under ? end.bottom : first.top) - from.top,
      under,
    },
  };
}

/** The field takes the page's own selection away: the words stay marked while it is open. */
const MARK = "uraeda-words";
let marked = "";
function mark(words: string) {
  const range = page?.getSelection()?.getRangeAt(0);
  if (!page || !range) return;
  marked = words;
  addStyle(`::highlight(${MARK}) { background-color: rgba(137, 180, 250, 0.32); }`);
  if (page.Highlight) page.CSS.highlights?.set(MARK, new page.Highlight(range));
}
export function unmark() {
  marked = "";
  page?.CSS.highlights?.delete(MARK);
}

/** Who selects words may want to copy them, and nothing more. */
function copy(event: PageEvent) {
  const active = page?.document.activeElement as (PageNode & Partial<TextBox>) | null | undefined;
  const field = openField();
  if (!marked || !active || !(field?.view as PageNode | undefined)?.contains(active)) return;
  if (active.selectionStart !== active.selectionEnd) return;
  event.clipboardData?.setData("text/plain", marked);
  event.preventDefault();
}

/** Opens the field about the words that are selected. A narrow window has a button for it first. */
function takeWords(): boolean {
  const found = selected();
  if (!found) return false;
  const { part, words, at } = found;
  if (part.compact) choose({ key: keyOf(part), words, at });
  else {
    mark(words);
    openUnder(part, words);
  }
  return true;
}

/** A part with its comments and its field. */
export const PART = "uraeda-part";
/** The chat follows its own end: a part stays where it is while its field opens or closes under it. */
export const holdPart = (view: unknown, whole: number | null = null) =>
  holdTop((view as PageNode | null)?.closest(`[data-testid="${PART}"]`), whole);

/** The end of a field stays on screen while its words grow. */
export function followEnd(view: unknown): () => void {
  const scroller = page && view ? scrollerOf(view as PageNode, page) : null;
  if (!page || !scroller) return () => {};
  const [from, node] = [page, view as PageNode];
  let last = 0;
  const sizes = new from.ResizeObserver(() => {
    const { height, bottom } = node.getBoundingClientRect();
    const late = bottom - scroller.getBoundingClientRect().bottom + UNDER;
    if (height > last && late > 1) scrollUp(scroller, -late, from);
    last = height;
  });
  sizes.observe(node);
  return () => sizes.disconnect();
}

/** All of the field has to be on screen, so the part moves up when it is near the message box. */
function openUnder(part: Part, words: string | null) {
  holdPart(part.view, UNDER);
  commentOn(keyOf(part), words);
}

const isWriting = (node: PageNode | null) =>
  Boolean(node && (/^(INPUT|TEXTAREA|SELECT)$/.test(node.tagName) || node.isContentEditable));

/** Something is chosen only while no field has the keys: ↵ is about it, and never sends a message. */
function takeKeys() {
  const active = page?.document.activeElement ?? null;
  if (choice() && isWriting(active)) active?.blur();
}

/** The parts of the same text, or of the same chat, from top to bottom. */
function beside(part: Part, from: NonNullable<typeof page>): Part[] {
  const scroller = scrollerOf(nodeOf(part), from);
  return partsShown()
    .filter((one) => scrollerOf(nodeOf(one), from) === scroller)
    .sort((a, b) => boxOfPart(a).top - boxOfPart(b).top);
}

/** How long the chat takes to follow the keys. */
const FOLLOWS = 140;
let slide = 0;
/** The chat holds on to its own end for a moment, and stops a scroll of the page's own. */
function slideBy(scroller: PageNode, by: number, from: NonNullable<typeof page>) {
  const own = ++slide;
  const [start, began] = [scroller.scrollTop, Date.now()];
  scrollUp(scroller, 0, from);
  const step = () => {
    if (own !== slide) return;
    const part = Math.min(1, (Date.now() - began) / FOLLOWS);
    scroller.scrollTop = start + by * (1 - (1 - part) ** 3);
    if (part < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Brings a part on screen, and the start of one that is taller than the chat. */
function show(part: Part, from: NonNullable<typeof page>) {
  const scroller = scrollerOf(nodeOf(part), from);
  if (!scroller) return;
  const [pane, box] = [scroller.getBoundingClientRect(), boxOfPart(part)];
  const over = box.top - pane.top - FREE;
  const under = box.bottom - pane.bottom + FREE;
  const by = over < 0 ? over : under > 0 ? Math.min(under, over) : 0;
  if (by) slideBy(scroller, by, from);
}

/** The chat draws the parts around the screen only: further ones come once it has moved. */
const TRIES = 4;
function move(by: 1 | -1, tries = TRIES) {
  const part = chosenPart();
  if (!page || !part) return;
  const from = page;
  const list = beside(part, from);
  const next = list[list.indexOf(part) + by];
  if (next) {
    choosePart(keyOf(next));
    return show(next, from);
  }
  const scroller = scrollerOf(nodeOf(part), from);
  if (!scroller || !tries) return;
  const { height } = scroller.getBoundingClientRect();
  scrollUp(scroller, by < 0 ? height / 2 : -height / 2, from);
  setTimeout(() => move(by, tries - 1), 60);
}

/** How many frames a part takes at most to have its place, and how many it then rests. */
const LOOKS = 40;
const STILL = 3;
/** Shows a part that is chosen, once what opens or closes over it has its height. */
function showSettled(part: Part, from: NonNullable<typeof page>) {
  let [top, frames, left] = [NaN, 0, LOOKS];
  const look = () => {
    if (chosenPart() !== part) return;
    const now = boxOfPart(part).top;
    frames = now === top ? frames + 1 : 0;
    top = now;
    if (frames < STILL && left-- > 0) requestAnimationFrame(look);
    else show(part, from);
  };
  requestAnimationFrame(look);
}

/** A comment is written: the part under it is chosen, and after the last one comes the message box. */
export function goOn(view: unknown) {
  const part = partsShown().find((one) => one.view === view);
  if (!page || !part) return toBox(view);
  const list = beside(part, page);
  const next = list[list.indexOf(part) + 1];
  if (!next) return toBox(view);
  choosePart(keyOf(next));
  takeKeys();
  showSettled(next, page);
}

/** How much of the pane is free on the right of a part. */
export function marginOf(view: unknown): number {
  const pane = page && view ? scrollerOf(view as PageNode, page) : null;
  if (!pane) return 0;
  const [around, own] = [pane.getBoundingClientRect(), (view as PageNode).getBoundingClientRect()];
  return around.left + around.width - own.left - own.width;
}

/** The lowest part that is whole on screen, in the pane where the user is. */
function lowest(): Part | undefined {
  if (!page) return undefined;
  const from = page;
  const own = from.document.activeElement?.closest(COMPOSER);
  const seen = partsShown().filter((part) => {
    const pane = scrollerOf(nodeOf(part), from)?.getBoundingClientRect();
    const box = boxOfPart(part);
    return pane && box.height > 0 && box.bottom > pane.top && box.top < pane.bottom - FREE;
  });
  const near = own ? seen.filter((part) => boxOf(part.view) === own) : [];
  const list = (near.length ? near : seen).sort((a, b) => boxOfPart(a).top - boxOfPart(b).top);
  return (
    list.findLast((part) => {
      const pane = scrollerOf(nodeOf(part), from)?.getBoundingClientRect();
      return pane && boxOfPart(part).bottom <= pane.bottom;
    }) ?? list.at(-1)
  );
}

/** The shortcut: it comments on what is chosen, or else chooses a part, for the arrows to go on from. */
export function chooseOrComment() {
  if (choice()) return void commentOnChoice(true);
  if (takeWords()) return;
  const part = lowest();
  if (!page || !part) return;
  choosePart(keyOf(part));
  takeKeys();
  show(part, page);
}

/** Back to the message box of the chat that a part is in. */
export function toBox(view: unknown) {
  const box = boxIn(boxOf(view));
  if (box) focusBox(box, { preventScroll: true });
}

function leave() {
  const part = chosenPart();
  choose(null);
  if (part) toBox(part.view);
}

const KEYS: Record<string, () => void> = {
  ArrowUp: () => move(-1),
  ArrowDown: () => move(1),
  Enter: () => void commentOnChoice(true),
  Escape: leave,
};

function press(event: PageEvent) {
  // A letter starts the comment.
  const typed = event.key.length === 1 && event.key !== " " ? event.key : null;
  const act = KEYS[event.key] ?? (typed && (() => void commentOnChoice(true, typed)));
  if (!act || !page || event.uraedaTook || !chosenPart() || event.isComposing) return;
  if (event.metaKey || event.ctrlKey || event.altKey || (event.shiftKey && !typed)) return;
  if (isWriting(page.document.activeElement)) return;
  event.uraedaTook = true;
  event.preventDefault();
  event.stopPropagation();
  act();
}

export const BUBBLE = "uraeda-comment";
const inBubble = ({ target }: PageEvent) => Boolean(target.closest?.(`[data-testid="${BUBBLE}"]`));
/** What does something of its own when it is pressed. */
const OWN = 'a, button, input, textarea, [role="button"], [role="link"]';

/**
 * A press on a part opens its field, and so do words that are selected. A press elsewhere closes it,
 * and does nothing more when it was empty: the user only wanted the text, or came there by mistake.
 */
function click(event: PageEvent) {
  const { target } = event;
  if (!page || !target.isConnected || inBubble(event)) return;
  const field = openField();
  if ((field?.view as PageNode | undefined)?.contains(target)) return;
  const wasEmpty = field ? !field.leave() : false;
  const old = choice();
  choose(null);
  if (takeWords() || wasEmpty) return;
  const part = partsShown().find((one) => nodeOf(one).contains(target));
  // A file's name is no link of the page, and still opens: only its pointer says so.
  if (!part || target.closest(OWN) || page.getComputedStyle(target).cursor === "pointer") return;
  const key = keyOf(part);
  if (!part.compact) openUnder(part, null);
  else if (old?.key !== key || old.words) choosePart(key);
  takeKeys();
}

/** Follows what the user presses and selects in the replies. */
export function watchChoice(): () => void {
  if (!page) return () => {};
  const from = page;
  const { document } = from;
  const focused = ({ target }: PageEvent) => void (isWriting(target) && choose(null));
  document.addEventListener("click", click);
  document.addEventListener("focusin", focused);
  document.addEventListener("copy", copy);
  // Before Paseo's own keys: its Esc stops the agent.
  from.addEventListener("keydown", press, { capture: true });
  return () => {
    document.removeEventListener("click", click);
    document.removeEventListener("focusin", focused);
    document.removeEventListener("copy", copy);
    from.removeEventListener("keydown", press, { capture: true });
    choose(null);
    unmark();
  };
}
