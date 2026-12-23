export interface Block {
  text: string;
  /** Space above, so the parts sit as they did in one text. */
  gap: number;
}

const FENCE = /^\s*(```|~~~)/;
const ITEM = /^\s*(?:\d+[.)]|[-*+]) /;

/** A reply cut in the parts a comment can be about: a paragraph, a list's item, a table, code. */
export function blocks(text: string): Block[] {
  const out: Block[] = [];
  let lines: string[] = [];
  let fence = false;
  let loose = true;
  const push = (next: boolean) => {
    const block = lines.join("\n");
    lines = [];
    if (block.trim()) {
      const item = ITEM.test(block);
      const before = out.at(-1);
      const tight = item && before !== undefined && ITEM.test(before.text) && !loose;
      out.push({ text: block, gap: before === undefined ? 0 : tight ? 4 : 12 });
    }
    loose = next;
  };
  for (const line of text.split("\n")) {
    if (FENCE.test(line)) fence = !fence;
    else if (!fence && line.trim() === "") {
      push(true);
      continue;
    } else if (!fence && ITEM.test(line) && lines.length) push(false);
    lines.push(line);
  }
  push(true);
  return out;
}

const MERMAID = /^\s*(?:```|~~~)\s*mermaid\s*\n([\s\S]*?)\n\s*(?:```|~~~)\s*$/;
/** The source of a Mermaid block, or null for any other text. */
export const mermaidIn = (text: string) => MERMAID.exec(text)?.[1] ?? null;

/** An agent's short line, where Markdown is not drawn. */
export const unmarked = (line: string) => line.replace(/`|\*\*/g, "");

/** The first words of a passage, without its marks, to name it in one line. */
export function plain(passage: string): string {
  const first = passage.split("\n").find((line) => line.trim() && !FENCE.test(line)) ?? "";
  return first
    .replace(/^\s*(?:#+|>|\d+[.)]|[-*+])\s+/, "")
    .replace(/!?\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[`|]|\*\*/g, "")
    .trim();
}

/** A passage without its marks, nor the line under a table's head. */
export const plainLines = (passage: string) =>
  passage
    .split("\n")
    .map(plain)
    .filter((line) => /[^\s:-]/.test(line))
    .join("\n");
