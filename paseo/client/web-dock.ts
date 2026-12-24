import { COMPOSER, type PageNode, page } from "./web.ts";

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
  changes.observe(box, { childList: true, subtree: true });
  put();
  return () => {
    changes.disconnect();
    if (node.parentElement !== from) from.prepend(node);
  };
}
