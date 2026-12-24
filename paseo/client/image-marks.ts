/** Names a picture of a message by its place among them, for the user and the agent alike. */
export const imageMark = (place: number) => `[Image ${place}]`;

/** What a paste writes at the cursor: `had` pictures are above the words already. */
export function marksFor(had: number, many: number, before: string): string {
  const marks = Array.from({ length: many }, (_, index) => imageMark(had + index + 1)).join(" ");
  return `${before && !/\s$/.test(before) ? " " : ""}${marks} `;
}

/** The words once a picture is taken out: its mark goes, and those after it count one less. */
export const withoutImage = (words: string, place: number) =>
  words.replace(/\[Image (\d+)\] ?/g, (mark, digits: string) => {
    const own = Number(digits);
    if (own === place) return "";
    return own > place ? mark.replace(digits, String(own - 1)) : mark;
  });
