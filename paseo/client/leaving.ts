/** What the message box looks like when the chips of some comments are gone from it. */
interface Look {
  /** Chips that are still there. */
  others: number;
  /** Words that are still there. */
  typed: boolean;
  /** The cross of one was pressed. */
  crossed: boolean;
  /** On a phone, no plugin is told of a press on a cross. */
  touch: boolean;
  gone: number;
  /** A message arrived meanwhile. */
  arrived: boolean;
}

/** One chip that went alone from an empty box, on a phone: a message that arrives says it was a send. */
export const isUnsure = ({ others, typed, touch, gone, arrived }: Look) =>
  touch && gone === 1 && others === 0 && !typed && !arrived;

/** A send takes every chip and the words. A cross takes one chip, and leaves the words. */
export const isSend = (look: Look) =>
  look.others === 0 && !look.typed && !look.crossed && !isUnsure(look);

interface Left {
  /** Their row of the chat, once it is there. */
  row: string | null;
  /** Their message waits behind a turn: Paseo sends it later, and shows it without them. */
  queued?: boolean;
  stop(): void;
}
/** The comments this device sent: one that comes back waits again. */
const sent = new Map<string, Left>();

/**
 * The row that shows some comments in the chat. It goes under their message, so it waits until Paseo
 * has that one, which the caller says with what this returns. A message that is queued behind a turn
 * comes much later: the plugin's server waits for it.
 */
export function leave(ids: readonly string[], show: (row: string) => void, most: number) {
  const row = `sent-${ids[0]}`;
  let over = false;
  const left: Left = {
    row: null,
    stop() {
      clearTimeout(late);
      over = true;
    },
  };
  const add = () => {
    if (over) return;
    left.stop();
    left.row = row;
    show(row);
  };
  const late = setTimeout(add, most);
  for (const id of ids) sent.set(id, left);
  return add;
}

/** They left in a message with no words. The reply before it shows them, so they have no row. */
export function leaveAlone(ids: readonly string[]) {
  for (const id of ids) sent.set(id, { row: null, stop() {} });
}

export const leftHere = (id: string) => sent.has(id);

export function wasQueued(ids: readonly string[]) {
  for (const id of ids) {
    const left = sent.get(id);
    if (left) left.queued = true;
  }
}

/** Until the app starts again, Paseo itself shows what a message of this device had attached. */
export const paseoShows = (id: string) => sent.has(id) && !sent.get(id)?.queued;

/** Their message failed: the row is taken out, or never comes. */
export function comeBack(ids: readonly string[], hide: (row: string) => void) {
  const rows = new Set<string>();
  for (const id of ids) {
    const left = sent.get(id);
    left?.stop();
    if (left?.row) rows.add(left.row);
    sent.delete(id);
  }
  rows.forEach(hide);
}
