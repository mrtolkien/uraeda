import { CHIP, COMPOSER, LINE, type PageNode, page, TRAY } from "./web.ts";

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

/** Sends the message box that has the keys. Its last button is the one that sends, once it holds something. */
export function pressSend() {
  const box = page?.document.activeElement?.closest(COMPOSER);
  const buttons = Array.from(box?.querySelectorAll("button") ?? []);
  buttons.at(-1)?.click();
}

/** Is in the words of a comment's chip, and in its name. Nobody sees it, and it tells it from any other. */
export const OURS = "\u2063";
const OWN = `button[aria-label*="${OURS}"]`;
const OTHER = `button:not([aria-label*="${OURS}"])`;
/** What Paseo still loads into its message box has no button yet. */
const LOADS = '[data-testid^="composer-pending"]';
const MESSAGE = '[data-testid="user-message"]';
/** A sent message to which only comments were attached. */
const ONLY = `${MESSAGE}:has(${LINE} ${OWN}):not(:has(${LINE} ${OTHER}, ${LINE} img))`;

/**
 * A comment stays an attachment, so the normal send takes it along, but it is drawn whole: above the
 * line of attachments of the message box, and in the chat once it is sent. Its chip only repeats it.
 * The line keeps its width, which Paseo measures. A message with nothing else has no place at all.
 */
const CHIPS = `
  ${CHIP}:has(${OWN}), ${MESSAGE} ${LINE} div:has(> ${OWN}) { display: none !important; }
  ${TRAY} ${LINE}:not(:has(${OTHER}, ${LOADS})) { height: 0 !important; overflow: hidden !important; }
  ${ONLY} div:has(> div > ${LINE}), ${ONLY}:has(div:only-child > div:only-child > ${LINE}) {
    display: none !important;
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

/** Before the line of attachments of the message box. */
export function inTray(box: PageNode): PageNode | null {
  addStyle(CHIPS);
  return box.querySelectorAll(TRAY)[0] ?? null;
}
