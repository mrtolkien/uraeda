import { CHIP, COMPOSER, FOLDED, LINE, type PageEvent, type PageNode, page, TRAY } from "./web.ts";

/** The message box of the chat that a view belongs to: the closest one on the page. */
export function boxOf(view: unknown): PageNode | null {
  let around = (view as PageNode | null)?.parentElement ?? null;
  while (around) {
    const box = around.querySelectorAll(COMPOSER)[0];
    if (box) return box;
    around = around.parentElement;
  }
  return null;
}

/**
 * Paseo has no place for a plugin inside its message box. The view is drawn where Paseo has one, and
 * its node is then put where `place` says, first in it. React still owns it: `home` keeps its place,
 * so nothing that React removes has moved. What Paseo draws again takes the node back.
 */
export function dock(home: unknown, body: unknown, place: (box: PageNode) => PageNode | null) {
  const box = page && boxOf(home);
  if (!page || !box || !body) return () => {};
  const [from, node] = [home as PageNode, body as PageNode];
  const put = () => {
    const into = place(box) ?? from;
    if (node.parentElement !== into) into.prepend(node);
  };
  const changes = new page.MutationObserver(put);
  changes.observe(box, { childList: true, characterData: true, subtree: true });
  put();
  return () => {
    changes.disconnect();
    if (node.parentElement !== from) from.prepend(node);
  };
}

/** How long Paseo takes at most to draw what was just attached, and between two looks. */
const DRAWN = 2000;
const LOOK = 30;
/**
 * Sends the message box that has the keys, with its last button. While the agent works, that button
 * stops it as long as the box is empty: it is pressed only once the box shows what is attached.
 */
export function pressSend(until = Date.now() + DRAWN) {
  const box = page?.document.activeElement?.closest(COMPOSER);
  if (!box) return;
  if (box.querySelectorAll(`${TRAY} ${LINE}`)[0])
    return Array.from(box.querySelectorAll("button")).at(-1)?.click();
  if (Date.now() < until) setTimeout(() => pressSend(until), LOOK);
}

/** Is in the words of a comment's chip, and in its name. Nobody sees it, and it tells it from any other. */
export const OURS = "\u2063";
/** All the chips of a page have it: Paseo then names it once when it folds them, "9 attachments, Comment". */
export const NAME = `Comment${OURS}`;
const ONLY_OURS = new RegExp(`^[^,]+, ${NAME}$`);
const REDUNDANT = "data-uraeda-comments";
/** Folded chips that are not all comments, or that nothing has looked at yet. */
const MIXED = `${FOLDED}:not([${REDUNDANT}])`;
const OWN = `button[aria-label*="${OURS}"]:not(${MIXED})`;
/** What Paseo draws unseen, to measure it, has no name. */
const OTHER = `button[aria-label]:not([aria-label*="${OURS}"])`;
/** What Paseo still loads into its message box has no button yet. */
const LOADS = '[data-testid^="composer-pending"]';
const MESSAGE = '[data-testid="user-message"]';
/** A sent message to which only comments were attached. */
const ONLY = `${MESSAGE}:has(${LINE} ${OWN}):not(:has(${LINE} ${OTHER}, ${LINE} ${MIXED}, ${LINE} img))`;
const SEEN = "uraeda-folded";

/**
 * A comment stays an attachment, so the normal send takes it along, but it is drawn whole: above the
 * line of attachments of the message box, and in the chat once it is sent. Its chip only repeats it.
 * The line keeps its width, which Paseo measures. A message with nothing else has no place at all.
 * What holds the line of a sent message holds its words too: only the line goes.
 * No `:has()` stands before a space or a `>`, as in `skin.ts`: a chat would stutter at every word.
 */
const CHIPS = `
  ${CHIP}:has(${OWN}), ${MESSAGE} ${LINE} div:has(> ${OWN}) { display: none !important; }
  ${TRAY} ${LINE}:not(:has(${OTHER}, ${MIXED}, ${LOADS})) { height: 0 !important; overflow: hidden !important; }
  @keyframes ${SEEN} { from { outline-color: transparent; } }
  ${MESSAGE} ${FOLDED} { animation: ${SEEN} 1ms; }
  ${ONLY} { --uraeda-only: 1; }
  ${ONLY}:has(div:only-child > div:only-child > ${LINE}) { display: none !important; }
  @container style(--uraeda-only: 1) {
    ${MESSAGE} div:has(> ${LINE}) { display: none !important; }
  }`;

const styles = new Set<string>();
/** Some rules of a page have no other way in. Each is added once. */
export function addStyle(rules: string) {
  if (!page || styles.has(rules)) return;
  styles.add(rules);
  const style = page.document.createElement("style");
  style.textContent = rules;
  page.document.head.append(style);
}

/** Tells a folded line of comments from one with something else in it, by its name. */
export const onlyComments = (folded: PageNode) =>
  ONLY_OURS.test(folded.getAttribute("aria-label") ?? "");

/** Chips that Paseo folds are hidden when they are all comments: their names say so, and no style can. */
function markFolded(folded: PageNode | undefined) {
  if (!folded) return;
  if (onlyComments(folded)) folded.setAttribute(REDUNDANT, "");
  else folded.removeAttribute(REDUNDANT);
}

/** Before the line of attachments of the message box. */
export function inTray(box: PageNode): PageNode | null {
  const tray = box.querySelectorAll(TRAY)[0] ?? null;
  markFolded(tray?.querySelectorAll(FOLDED)[0]);
  return tray;
}

/** Hides the chips of comments. An animation starts when a folded line comes on the page, at no cost. */
export function hideChips(): () => void {
  if (!page) return () => {};
  const { document } = page;
  addStyle(CHIPS);
  const came = ({ animationName, target }: PageEvent) =>
    void (animationName === SEEN && markFolded(target));
  document.addEventListener("animationstart", came);
  return () => document.removeEventListener("animationstart", came);
}
