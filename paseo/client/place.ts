/** Where a card is on screen, from the top of the chat. */
interface Card {
  top: number;
  height: number;
}

/** A card that fills the middle of the chat is the one that is read. */
export const isRead = (card: Card, pane: number) =>
  card.top < pane / 2 && card.top + card.height > pane / 2;

export interface Look extends Card {
  /** The height of the chat's pane. */
  pane: number;
  /** How far the card is under the start of the chat, and how long the chat is. */
  from: number;
  whole: number;
}
export const isMoved = (last: Look, now: Look) =>
  now.pane === last.pane && Math.abs(now.top - last.top) > 1;
/**
 * Whether a card moved on screen because something changed around it. One that only grows at the end
 * of the chat goes up by itself, so that its own end stays. Nor is it held in a pane that is resized.
 */
export function isPushed(last: Look, now: Look) {
  if (!isMoved(last, now)) return false;
  if (Math.abs(now.from - last.from) > 1) return true;
  return now.whole !== last.whole && now.height === last.height;
}
