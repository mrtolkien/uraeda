import { page } from "./web.ts";

/** Paseo's editor of a file. One that only shows a file has nothing to save. */
const EDITOR = '.cm-content[contenteditable="true"]';

/**
 * Keeps a shortcut while the user is not writing in a file, where the same keys save it. Paseo hears
 * a shortcut before its editor does, and an action cannot give the keys back: the shortcut itself
 * goes away meanwhile. An editor that closes says nothing, so each key looks too, and ⌘ is the first.
 */
export function outsideFiles(add: () => () => void): () => void {
  let remove: (() => void) | null = add();
  if (!page) return remove;
  const from = page;
  const look = () => {
    const writing = Boolean(from.document.activeElement?.closest(EDITOR));
    if (writing && remove) {
      remove();
      remove = null;
    } else if (!writing) remove ??= add();
  };
  from.addEventListener("focusin", look);
  from.addEventListener("keydown", look, { capture: true });
  return () => {
    from.removeEventListener("focusin", look);
    from.removeEventListener("keydown", look, { capture: true });
    remove?.();
  };
}
