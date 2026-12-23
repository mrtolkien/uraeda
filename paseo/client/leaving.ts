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

/** The comments this device sent, with their row in the chat: one that comes back waits again. */
const sent = new Map<string, { row: string; stop(): void }>();

/**
 * The row that shows some comments in the chat. It goes under their message, so it waits until Paseo
 * has that one, which the caller says with what this returns. A message that is queued behind a turn
 * comes much later: its row does not wait for it.
 */
export function leave(ids: readonly string[], show: (row: string) => void, most: number) {
  const row = `sent-${ids[0]}`;
  let over = false;
  const add = () => {
    clearTimeout(late);
    if (!over) show(row);
    over = true;
  };
  const late = setTimeout(add, most);
  const stop = () => {
    clearTimeout(late);
    over = true;
  };
  for (const id of ids) sent.set(id, { row, stop });
  return add;
}

export const leftHere = (id: string) => sent.has(id);

/** Their message failed: the row is taken out, or never comes. */
export function comeBack(ids: readonly string[], hide: (row: string) => void) {
  const rows = new Set<string>();
  for (const id of ids) {
    const one = sent.get(id);
    one?.stop();
    if (one) rows.add(one.row);
    sent.delete(id);
  }
  rows.forEach(hide);
}
