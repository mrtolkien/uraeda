/** A mention that is being written: from its brackets to where its words end. */
export interface Open {
  from: number;
  to: number;
  query: string;
}

/**
 * The mention at the cursor, or null. Brackets with a space after them are a shell's test, and a
 * line's end closes them.
 */
export function openMention(text: string, cursor: number): Open | null {
  const from = text.lastIndexOf("[[", cursor - 1);
  if (from < 0 || from + 2 > cursor) return null;
  const query = text.slice(from + 2, cursor);
  if (/^\s|[\n[\]]/.test(query)) return null;
  // One that was closed, and is written again, is replaced whole.
  const rest = /^[^\n[\]]*\]\]/.exec(text.slice(cursor))?.[0] ?? "";
  return { from, to: cursor + rest.length, query };
}

/** The names between brackets in a message. */
export const namesIn = (text: string): Set<string> =>
  new Set([...text.matchAll(/\[\[([^[\]\n]+)\]\]/g)].map(([, name = ""]) => name));

/** What is written in place of an open mention: a space follows, unless one is there. */
export const written = (label: string, after: string) =>
  `[[${label}]]${/^\s/.test(after) ? "" : " "}`;

/** The text with the mention written, and the place of the cursor after it. */
export function withMention(text: string, { from, to }: Open, label: string) {
  const after = text.slice(to);
  const words = written(label, after);
  const cursor = from + words.length + (words.endsWith(" ") ? 0 : 1);
  return { text: text.slice(0, from) + words + after, cursor };
}

/** The text once a mention is taken out, with one space where it stood. */
export const withoutMention = (text: string, label: string) =>
  text
    .split(`[[${label}]]`)
    .reduce((all, part) =>
      /(^|\s)$/.test(all) && part.startsWith(" ") ? all + part.slice(1) : all + part,
    );

/** Where the cursor is after a change, for an app that does not say it: at the end of what changed. */
export function cursorAfter(before: string, now: string): number {
  const most = Math.min(before.length, now.length);
  let first = 0;
  while (first < most && before[first] === now[first]) first++;
  // A letter typed twice is the same as the one before it: what was there is not counted again.
  let same = 0;
  while (same < most - first && before.at(-1 - same) === now.at(-1 - same)) same++;
  return now.length - same;
}
