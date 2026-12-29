type Piece = { text: string; kind: "same" | "gone" | "new" };
const WORDS = /\s+|[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]/gu;
/** Two texts of more words than this are shown one after the other: comparing them takes too long. */
const LONGEST = 900;

/** The words of a text that changed: what is gone, what is new, and what stayed around them. */
export function wordsChanged(before: string, after: string): Piece[] {
  const [a, b] = [before.match(WORDS) ?? [], after.match(WORDS) ?? []];
  const both = joined([
    { text: before, kind: "gone" },
    { text: after, kind: "new" },
  ]);
  if (!a.length || !b.length || a.length > LONGEST || b.length > LONGEST) return both;
  const long = a.map(() => new Uint16Array(b.length + 1));
  long.push(new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      long[i]![j] =
        a[i] === b[j] ? long[i + 1]![j + 1]! + 1 : Math.max(long[i + 1]![j]!, long[i]![j + 1]!);
  const pieces: Piece[] = [];
  let [i, j] = [0, 0];
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      pieces.push({ text: a[i++]!, kind: "same" });
      j++;
    } else if (j >= b.length || (i < a.length && long[i + 1]![j]! >= long[i]![j + 1]!))
      pieces.push({ text: a[i++]!, kind: "gone" });
    else pieces.push({ text: b[j++]!, kind: "new" });
  }
  const runs = joined(pieces);
  // Only spaces changed, which no word shows: both texts are.
  return before === after || runs.some(({ kind }) => kind !== "same") ? runs : both;
}

/** The space that two texts start with. */
function sharedSpace(one: string, other: string): string {
  let at = 0;
  while (at < one.length && one[at] === other[at] && /\s/.test(one[at]!)) at++;
  return one.slice(0, at);
}
const turned = (text: string) => [...text].reverse().join("");

/** A space that stayed between two changed words belongs to both, so that a phrase reads whole. */
function joined(pieces: readonly Piece[]): Piece[] {
  const runs: Piece[] = [];
  let [gone, fresh] = ["", ""];
  const flush = () => {
    // The space around a changed phrase is not a part of what changed, as far as both have it.
    const before = sharedSpace(gone || fresh, fresh || gone);
    if (before) runs.push({ text: before, kind: "same" });
    gone = gone.slice(before.length);
    fresh = fresh.slice(before.length);
    const after = turned(sharedSpace(turned(gone || fresh), turned(fresh || gone)));
    const [was, is] = [gone, fresh].map((text) => text.slice(0, text.length - after.length));
    if (was?.trim()) runs.push({ text: was, kind: "gone" });
    if (is) runs.push({ text: is, kind: is.trim() ? "new" : "same" });
    if (after) runs.push({ text: after, kind: "same" });
    [gone, fresh] = ["", ""];
  };
  pieces.forEach(({ text, kind }, index) => {
    const next = pieces[index + 1];
    if (kind === "gone") gone += text;
    else if (kind === "new") fresh += text;
    else if ((gone || fresh) && /^\s+$/.test(text) && next && next.kind !== "same") {
      gone += text;
      fresh += text;
    } else {
      flush();
      const last = runs.at(-1);
      if (last?.kind === "same") last.text += text;
      else runs.push({ text, kind });
    }
  });
  flush();
  return runs.filter(({ text }) => text);
}
