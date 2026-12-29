import { partsShown } from "./comments.ts";
import { AT_END, ROOM } from "./open-at.ts";
import { isMoved, isPushed, isRead } from "./place.ts";
import {
  COMPOSER,
  isGoing,
  type PageEvent,
  type PageNode,
  page,
  scrollerOf,
  scrollUp,
  type TextBox,
} from "./web.ts";

/** What two drawings of one card share: its paragraphs, its options, and the field of its answer. */
const PARAGRAPH = '[data-testid="uraeda-part"]';
const MARKS = `${PARAGRAPH}, [role="radio"], [data-testid="uraeda-field"]`;
/** A card that left passes its place on to the next one within this time. */
const PASSES = 1000;
/** The user sent a message this short a time ago: the turn that starts is theirs. */
const SENDS = 3000;

/** Where the user is in a card. */
export interface Spot {
  /** Which of its marks, or -1 for the card itself. */
  mark: number;
  /** How far that is under the top of the chat. */
  top: number;
  /** The field that has the keys, if it is one of the card's. */
  field: TextBox | null;
}
interface Held {
  spot: Spot | null;
  /** When its card left the screen. */
  left: number | null;
  /** It took the place of another, and stays there until the user scrolls or writes. */
  put: boolean;
}

/** A card stands where the agent wrote it, or under the last reply, or in both for a while. */
type Where = "chat" | "end";
const held = new Map<string, Held>();
/** The cards of the end, for the ones in the chat that are still there. */
const takers = new Map<string, (spot: Spot) => void>();
const nameOf = (where: Where, agentId: string, id: string) => JSON.stringify([where, agentId, id]);

/** The field of a comment is no mark: the other drawing does not have it yet. */
const marksIn = (node: PageNode) =>
  Array.from(node.querySelectorAll(MARKS)).filter((one) => !one.parentElement?.closest(PARAGRAPH));
const isField = (node: PageNode) => node.tagName === "TEXTAREA";
const active = () => page?.document.activeElement ?? null;

/** True during a scroll of this file, which says so to the chat at once: nothing answers it. */
let moves = false;
type Page = NonNullable<typeof page>;
function moveUp(scroller: PageNode, by: number, from: Page) {
  moves = true;
  scrollUp(scroller, by, from);
  moves = false;
}

function spotIn(node: PageNode, scroller: PageNode): Spot | null {
  const [pane, box] = [scroller.getBoundingClientRect(), node.getBoundingClientRect()];
  const focused = active();
  const own = focused && node.contains(focused) ? focused : null;
  if (!own && !isRead({ top: box.top - pane.top, height: box.height }, pane.height)) return null;
  const marks = marksIn(node);
  const tops = marks.map((one) => one.getBoundingClientRect().top - pane.top);
  const withKeys = own ? marks.findLastIndex((one) => one.contains(own)) : -1;
  const mark = withKeys < 0 ? tops.findIndex((top) => top >= 0 && top < pane.height) : withKeys;
  return {
    mark,
    top: tops[mark] ?? box.top - pane.top,
    field: own && isField(own) ? (own as TextBox) : null,
  };
}

/**
 * Keeps a view where it is on screen while the user is at it, whatever comes or goes around it: the
 * chat follows its own end, and a reply that arrives over the view would push it away.
 */
function hold(node: PageNode, scroller: PageNode, from: Page, end?: { room(): PageNode | null }) {
  const own: Held = { spot: null, left: null, put: false };
  const look = () => {
    const [pane, box] = [scroller.getBoundingClientRect(), node.getBoundingClientRect()];
    const top = box.top - pane.top;
    const { scrollTop, scrollHeight: whole } = scroller;
    return { top, height: box.height, pane: pane.height, from: top + scrollTop, whole };
  };
  let last = look();
  const note = () => {
    if (own.left !== null) return;
    last = look();
    own.spot = spotIn(node, scroller);
  };
  const isHere = () => node.contains(active()) || (end !== undefined && isRead(last, last.pane));
  // A scroll is not always the user's: the chat follows its end, and a fold can cut it short.
  const settle = () => {
    if (own.left !== null) return;
    if (moves) return note();
    const now = look();
    const byHand = isByHand() || justSent() || isGoing();
    if (byHand) own.put = false;
    const room = end?.room() ?? null;
    // The card folds once it is answered, and the room that kept it in place folds with it.
    const focused = active();
    const isWriting = focused !== null && node.contains(focused) && isField(focused);
    const folded = isWriting ? 0 : Math.max(0, last.height - now.height);
    if (room) setRoom(room, justSent() ? 0 : roomOf(room) - folded);
    const pushed = own.put ? isMoved(last, now) : !byHand && isPushed(last, now) && isHere();
    const moved = now.top - last.top;
    note();
    if (pushed) moveDown(scroller, moved, from, room);
  };
  // It runs once the chat has moved, and before anything is drawn.
  const sizes = new from.ResizeObserver(settle);
  sizes.observe(node);
  for (const child of Array.from(scroller.children)) sizes.observe(child);
  // The field can lose the keys because its card goes away, which is no act of the user.
  const later = () => void setTimeout(note);
  // What the user does in the card can move it, and the page itself scrolls to what is written.
  const write = () => void (own.put = false);
  scroller.addEventListener("scroll", settle, { passive: true });
  node.addEventListener("keydown", write);
  node.addEventListener("click", write);
  node.addEventListener("focusin", note);
  node.addEventListener("focusout", later);
  note();
  const leave = () => {
    own.left = Date.now();
    sizes.disconnect();
    scroller.removeEventListener("scroll", settle);
    node.removeEventListener("keydown", write);
    node.removeEventListener("click", write);
    node.removeEventListener("focusin", note);
    node.removeEventListener("focusout", later);
  };
  return { own, leave, topOf: () => last.top };
}

/**
 * Holds a card: at the end of the chat while it is read, and in the chat once it has the keys. Its
 * place is known when it leaves, for the card that comes after it: see `takePlace`.
 */
export function holdCard(
  view: unknown,
  where: Where,
  agentId: string,
  id: string,
  /** An empty view under the cards of the end: see `moveDown`. */
  room?: () => unknown,
): () => void {
  const scroller = page && view ? scrollerOf(view as PageNode, page) : null;
  if (!page || !scroller) return () => {};
  const { own, leave } = hold(
    view as PageNode,
    scroller,
    page,
    room && { room: () => room() as PageNode | null },
  );
  const name = nameOf(where, agentId, id);
  held.set(name, own);
  return () => {
    leave();
    // Both can leave at once, as when the chat is closed: nobody takes the place then.
    queueMicrotask(() => {
      if (own.spot) takers.get(name)?.(own.spot);
    });
  };
}

/**
 * Keeps what the user reads in its place while a view above it changes its height: one that starts
 * over the pane, or at its top, where a chat opens. A chat at its end follows that by itself.
 */
export function holdUnder(view: unknown): () => void {
  const node = page && view ? (view as PageNode) : null;
  const chat = page && node ? scrollerOf(node, page) : null;
  if (!page || !node || !chat) return () => {};
  const from = page;
  const look = () => {
    const box = node.getBoundingClientRect();
    const end = box.bottom - chat.getBoundingClientRect().top;
    return { height: box.height, end, under: underOf(chat), isSeen: chat.clientHeight > 0 };
  };
  let last = look();
  // A chat can scroll once the view has its new height, and before that is made up for here. What
  // this file moves makes up for it already.
  const scrolls = () => {
    const now = look();
    const grown = now.height - last.height;
    // A chat at its end stays there when it gets shorter: that is no scroll away from it.
    const under = Math.min(now.under, now.under - grown);
    if (!moves) last = { ...last, end: now.end - grown, under };
  };
  const settle = () => {
    const now = look();
    const isBack = now.isSeen && !last.isSeen;
    const moved = now.end - last.end;
    const isOver = last.end - last.height <= ROOM + AT_END && last.under > AT_END;
    // A chat that comes back on screen had no size: it is not the view that grew.
    const grew = now.isSeen && last.isSeen && now.height !== last.height;
    if (grew && moved && isOver && !isGoing()) moveUp(chat, -moved, from);
    last = look();
    if (isBack) watch();
  };
  let sizes = new from.ResizeObserver(settle);
  /**
   * It has to run once the chat has moved, and before anything is drawn. Observers run in the order
   * that they were made in, and Paseo makes its own anew each time that the chat comes back.
   */
  const watch = () => {
    sizes.disconnect();
    sizes = new from.ResizeObserver(settle);
    sizes.observe(node);
    for (const child of Array.from(chat.children)) sizes.observe(child);
  };
  watch();
  chat.addEventListener("scroll", scrolls, { passive: true });
  return () => {
    sizes.disconnect();
    chat.removeEventListener("scroll", scrolls);
  };
}

const FOLD = '[data-testid="turn-summary"]';
const lastFold = (scroller: PageNode) => Array.from(scroller.querySelectorAll(FOLD)).at(-1);

/**
 * Holds a paragraph while a comment on it is written. When the turn ends, Paseo folds away all but
 * the last reply, with the field in it: the fold is opened again, and the user goes on.
 */
export function holdWriting(view: unknown): () => void {
  const node = page && view ? (view as PageNode).closest(PARAGRAPH) : null;
  const scroller = page && node ? scrollerOf(node, page) : null;
  if (!page || !node || !scroller) return () => {};
  const { own, leave, topOf } = hold(node, scroller, page);
  return () => {
    const spot = own.spot ?? { mark: -1, top: topOf(), field: null };
    const [before, tall] = [lastFold(scroller), scroller.getBoundingClientRect().height];
    leave();
    // The paragraph is still there now, and gone right after, unless the field alone has closed.
    queueMicrotask(() => {
      const fold = lastFold(scroller);
      if (node.isConnected || !fold || fold === before || spot.top > tall) return;
      fold.querySelectorAll("button, [role=button]")[0]?.click();
      // Its field takes the keys as it comes, before anything is drawn.
      requestAnimationFrame(() => {
        const next = active()?.closest(PARAGRAPH);
        if (next && scroller.contains(next)) putAt(next, spot, null);
      });
    });
  };
}

let sentAt = 0;
/** The chat then shows what they sent, and what comes of it. */
const justSent = () => Date.now() - sentAt < SENDS;
/** ↵ in a message box, or a press on its buttons, may send a message. */
function sends({ target, key }: PageEvent) {
  if (key !== undefined && key !== "Enter") return;
  if (target.closest?.(COMPOSER)) sentAt = Date.now();
}

/** What the user does to scroll moves the chat for this long. */
const SCROLLS = 150;
const KEYS = new Set(["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "]);
let scrolledAt = 0;
/** Whether a scroll that happens now is the user's own. */
export const isByHand = () => Date.now() - scrolledAt < SCROLLS;
function scrolls({ isTrusted, type, key, buttons, target }: PageEvent) {
  if (!isTrusted || (type === "pointermove" && !buttons)) return;
  if (type === "keydown" && (!KEYS.has(key) || isField(target) || target.isContentEditable)) return;
  scrolledAt = Date.now();
}

/** Follows what the user sends and scrolls, to tell it from what the chat does by itself. */
export function watchHands() {
  if (!page) return () => {};
  const { document } = page;
  const options = { capture: true, passive: true };
  const all = [
    ...["keydown", "click"].map((name) => [name, sends] as const),
    ...["wheel", "touchmove", "pointermove", "keydown"].map((name) => [name, scrolls] as const),
  ];
  for (const [name, act] of all) document.addEventListener(name, act, options);
  return () => {
    for (const [name, act] of all) document.removeEventListener(name, act, options);
  };
}

/** Whether the user is at a card of the end, and did not just send a message. */
export function isAt(agentId: string, id: string) {
  const one = held.get(nameOf("end", agentId, id));
  return Boolean(one?.spot) && one?.left === null && !justSent();
}

/**
 * Gives the card of the end the place that the one in the chat had, once that one leaves: it has just
 * left, or Paseo folds it away a moment later.
 */
export function takePlace(agentId: string, id: string, take: (spot: Spot) => void): () => void {
  const name = nameOf("chat", agentId, id);
  const put = (spot: Spot) => {
    const own = held.get(nameOf("end", agentId, id));
    if (own) own.put = true;
    take(spot);
  };
  const one = held.get(name);
  if (one?.spot && one.left !== null && Date.now() - one.left < PASSES) {
    put(one.spot);
    one.spot = null;
  }
  takers.set(name, put);
  return () => {
    if (takers.get(name) === put) takers.delete(name);
  };
}

/**
 * Puts a card where the one before it was, with the keys and the cursor in the same field. At the
 * end of the chat there can be too little under it: `room` is an empty view that makes up for it,
 * and goes as soon as the user scrolls up from it.
 */
export function putAt(view: unknown, { mark, top, field }: Spot, room: unknown) {
  const scroller = page && view ? scrollerOf(view as PageNode, page) : null;
  if (!page || !scroller) return;
  const node = view as PageNode;
  const at = marksIn(node)[mark] ?? node;
  const moved = at.getBoundingClientRect().top - scroller.getBoundingClientRect().top - top;
  moveDown(scroller, moved, page, room as PageNode | null);
  if (!field) return;
  const { selectionStart: start, selectionEnd: end } = field;
  const enter = () => {
    const next = at.querySelectorAll("textarea")[0] as TextBox | undefined;
    next?.focus({ preventScroll: true });
    next?.setSelectionRange(start, end);
    return next;
  };
  if (enter()) return;
  // It was a comment on a paragraph: its field opens in this card, once its paragraphs are known.
  requestAnimationFrame(() => {
    partsShown()
      .find((part) => at.contains(part.view))
      ?.comment(null, "");
    requestAnimationFrame(enter);
  });
}

const underOf = (scroller: PageNode) =>
  scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop;

const roomOf = (room: PageNode) => Number.parseFloat(room.style.height ?? "") || 0;
function setRoom(room: PageNode, height: number) {
  if (roomOf(room) !== height) room.style.height = `${Math.max(0, height)}px`;
}

/**
 * Moves the chat down by so much, also past its end: `room`, an empty view under the cards, makes up
 * for what is missing, and goes as soon as the user scrolls up from it.
 */
function moveDown(scroller: PageNode, by: number, from: Page, room: PageNode | null) {
  const missing = by - underOf(scroller);
  if (room && missing > 0) {
    const trim = () => {
      setRoom(room, roomOf(room) - Math.max(0, underOf(scroller)));
      if (!roomOf(room) || !room.isConnected) scroller.removeEventListener("scroll", trim);
    };
    setRoom(room, Math.ceil(roomOf(room) + missing));
    scroller.addEventListener("scroll", trim, { passive: true });
  }
  moveUp(scroller, -by, from);
}
