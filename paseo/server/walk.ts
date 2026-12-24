import { open, opendir } from "node:fs/promises";
import { join } from "node:path";

/** An agent names the folder, so it can be a home folder by mistake: Paseo's process never walks it all. */
const MOST = 500;
const DEEP = 4;
const SKIPPED = new Set([".git", "node_modules"]);

const LONGEST = 1_000_000;

/** The text of a file, or its first or its last part when it is long. */
export async function textOf(path: string, part: "start" | "end" = "start"): Promise<string> {
  const file = await open(path);
  try {
    const { size } = await file.stat();
    const length = Math.min(size, LONGEST);
    const { buffer, bytesRead } = await file.read({
      buffer: Buffer.alloc(length),
      position: part === "end" ? size - length : 0,
    });
    return buffer.toString("utf8", 0, bytesRead);
  } finally {
    await file.close();
  }
}

/** The files of a folder, the nearest first, within the bounds. A link is not followed. */
export async function filesIn(folder: string): Promise<string[]> {
  const files: string[] = [];
  let left = MOST;
  let level = [folder];
  for (let deep = 0; deep < DEEP; deep++) {
    const next: string[] = [];
    for (const at of level) {
      // The folder itself must be there. One inside it that cannot be read is left out.
      const inside = await opendir(at).catch((error) => {
        if (deep) return [];
        throw error;
      });
      for await (const entry of inside) {
        if (!left--) return files;
        const path = join(at, entry.name);
        if (entry.isFile()) files.push(path);
        else if (entry.isDirectory() && !SKIPPED.has(entry.name)) next.push(path);
      }
    }
    level = next;
  }
  return files;
}
