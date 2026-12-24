/** Names a picture of a message by its place among them, for the user and the agent alike. */
export const imageMark = (place: number) => `[Image ${place}]`;

/** How many pictures a folded line has. Paseo names them first: "4 attachments, 3 images, Comment". */
export const picturesFolded = (name: string) =>
  Number(/\d+/.exec(name.split(", ")[1] ?? "")?.[0] ?? 0);

/** What a paste writes at the cursor: `had` pictures are above the words already. */
export function marksFor(had: number, many: number, before: string): string {
  const marks = Array.from({ length: many }, (_, index) => imageMark(had + index + 1)).join(" ");
  return `${before && !/\s$/.test(before) ? " " : ""}${marks} `;
}

/** What says that the notes of a picture follow, one on each line. */
export const notesHead = (place: number, { width, height }: { width: number; height: number }) =>
  `${imageMark(place)} (${width}×${height}), my notes at x, y:`;
export const notesOf = (place: number) =>
  new RegExp(`\\s*\\[Image ${place}\\] \\(\\d+×\\d+\\), my notes at x, y:(?:\\n\\d+\\. .*)*\\s*`);

/** The words once a picture is taken out: its name and notes go, and those after it count one less. */
export const withoutImage = (words: string, place: number) =>
  words
    .replace(notesOf(place), (notes: string, at: number) =>
      at > 0 && at + notes.length < words.length ? "\n\n" : "",
    )
    .replace(/\[Image (\d+)\] ?/g, (mark, digits: string) => {
      const own = Number(digits);
      if (own === place) return "";
      return own > place ? mark.replace(digits, String(own - 1)) : mark;
    });
