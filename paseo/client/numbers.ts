/** The keys that open a row of the sidebar by its place from the top: ⌘1 to ⌘9 on a Mac. */
export const NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

/** The action that takes any of them, on a keyboard where the nine combos do not match. */
export const ANY_NUMBER = "open.typed";

/** The digit of a key, by its place on the keyboard, or 0 for a key with none of the nine. */
export const digitOf = (code: string) => Number(/^(?:Digit|Numpad)([1-9])$/.exec(code)?.[1] ?? 0);

export type NumberKeys = "Cmd" | "Ctrl" | "Alt";

/** What `KeyboardEvent.key` names each of them. */
export const HELD = { Cmd: "Meta", Ctrl: "Control", Alt: "Alt" } as const;

/**
 * The modifier that Paseo itself jumps with, which the plugin takes while its sidebar is there: ⌘
 * in the app of a Mac, Ctrl on the other desktops, and Alt in a browser, which keeps the two others.
 */
export const numberKeysOf = ({ browser, mac }: { browser: boolean; mac: boolean }): NumberKeys =>
  browser ? "Alt" : mac ? "Cmd" : "Ctrl";

/** The number of a row among all of them, from the top: 0 for one that no key opens. */
export function numberOf(rows: readonly string[], key: string): number {
  const at = rows.indexOf(key);
  return at < NUMBERS.length ? at + 1 : 0;
}

/**
 * Whether the modifier is held once a key went down or up, or null when that key says nothing of
 * it. Shift makes another shortcut of it, as ⇧⌘S is: no number is asked for.
 */
export function heldAfter(
  keys: NumberKeys,
  { type, key, shiftKey }: { type: string; key: string; shiftKey: boolean },
): boolean | null {
  const own = key === HELD[keys];
  if (type === "keyup") return own ? false : null;
  if (key === "Shift") return false;
  return own && !shiftKey ? true : null;
}

/** The numbers of the rows, which show only while the modifier is held. */
export function createRowNumbers(rows: () => readonly string[]) {
  let held = false;
  const views = new Set<() => void>();
  const changed = () => views.forEach((draw) => draw());
  return {
    subscribe(draw: () => void) {
      views.add(draw);
      return () => void views.delete(draw);
    },
    /** The rows are not the same, or not in the same order. */
    changed,
    hold(now: boolean) {
      if (held === now) return;
      held = now;
      changed();
    },
    of: (key: string) => (held ? numberOf(rows(), key) : 0),
  };
}

export type RowNumbers = ReturnType<typeof createRowNumbers>;
