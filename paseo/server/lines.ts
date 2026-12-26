import { open } from "node:fs/promises";

/** A file is read by pieces of this size: a transcript can be long. */
const PIECE = 1_000_000;

/**
 * The lines of what comes in pieces, each given once its end is in. A line longer than `longest` is
 * left out, and never held in memory.
 */
export function lineSplitter(take: (line: string) => void, longest = Infinity) {
  let cut: Buffer[] = [];
  let held = 0;
  return (piece: Buffer) => {
    let from = 0;
    for (let end = piece.indexOf(10); end >= 0; end = piece.indexOf(10, from)) {
      if (held + end - from <= longest)
        take(Buffer.concat([...cut, piece.subarray(from, end)]).toString("utf8"));
      cut = [];
      held = 0;
      from = end + 1;
    }
    held += piece.length - from;
    if (held > longest) cut = [];
    else if (from < piece.length) cut.push(piece.subarray(from));
  };
}

/** Gives the bytes of a file from `from` to `to`, a piece at a time, and how far it got. */
export async function readPieces(
  path: string,
  from: number,
  to: number,
  take: (piece: Buffer) => void,
): Promise<number> {
  const file = await open(path);
  let read = from;
  try {
    while (read < to) {
      const length = Math.min(PIECE, to - read);
      const { buffer, bytesRead } = await file.read(Buffer.alloc(length), 0, length, read);
      if (!bytesRead) break;
      read += bytesRead;
      take(buffer.subarray(0, bytesRead));
    }
  } finally {
    await file.close();
  }
  return read;
}
