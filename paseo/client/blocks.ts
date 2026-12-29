import { endOf } from "../shared/reply.ts";

export interface Block {
  text: string;
  /** Space above, so the parts sit as they did in one text. */
  gap: number;
}

const FENCE = /^\s*(```|~~~)/;
const ITEM = /^\s*(?:\d+[.)]|[-*+]) /;

/** The space around what is drawn, which stands apart from the words. */
const APART = 20;
const DRAWN = /^\s*:::/;

/**
 * A reply cut in the parts a comment can be about: a paragraph, a list's item, a table, code, and
 * what is drawn from a block (see `shared/reply.ts`). `isWhole` is false while it is still written:
 * its last block then has no line that is not finished.
 */
export function blocks(text: string, isWhole = true): Block[] {
  const all = text.split("\n");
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
      const isApart = before && (DRAWN.test(block) || DRAWN.test(before.text));
      out.push({ text: block, gap: before === undefined ? 0 : isApart ? APART : tight ? 4 : 12 });
    }
    loose = next;
  };
  let at = 0;
  while (at < all.length) {
    const line = all[at]!;
    const end = fence ? null : endOf(all, at, isWhole);
    if (end !== null) {
      push(true);
      lines = all.slice(at, end);
      if (!isWhole && end === all.length && lines.at(-1)?.trim() !== ":::") lines.pop();
      at = end;
      push(true);
      continue;
    }
    at += 1;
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

const RULE = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
export function isTable(text: string): boolean {
  const [head = "", rule = ""] = text.split("\n");
  return head.includes("|") && rule.includes("|") && RULE.test(rule);
}

/** The letters of the longest cell of each column of a table. */
export function longestCells(table: string): number[] {
  const longest: number[] = [];
  for (const [at, line] of table.split("\n").entries()) {
    if (at === 1) continue;
    const cells = line
      .trim()
      .replace(/^\||(?<!\\)\|$/g, "")
      .split(/(?<!\\)\|/);
    for (const [column, cell] of cells.entries())
      longest[column] = Math.max(longest[column] ?? 0, plain(cell).length);
  }
  return longest;
}

/** The longest cell of a column that stays on one line, and the space at both sides of a cell. */
const SHORT = 28;
const SIDES = 3;
/** What each other column keeps: a long word, or two short ones. */
const WORDS = 16;
/**
 * The columns that stay on one line, counted from 1: a name, a size, a date. The narrowest go
 * first, while the others keep enough of the `room`, which is in letters like the cells.
 */
export function shortColumns(longest: readonly number[], room: number): number[] {
  const short: number[] = [];
  let left = room;
  const columns = longest.map((letters, at) => ({ letters, column: at + 1 }));
  for (const { letters, column } of columns.sort((a, b) => a.letters - b.letters)) {
    left -= letters + SIDES;
    const others = longest.length - short.length - 1;
    if (letters > SHORT || left < others * WORDS) break;
    short.push(column);
  }
  return short.sort((a, b) => a - b);
}

/** An agent's short line, where Markdown is not drawn. */
export const unmarked = (line: string) => line.replace(/`|\*\*/g, "");

const ROW = /^\s*\|(.*)\|\s*$/;
/** The cells of a table's row, apart from each other where no line stands between them. */
const cellsApart = (line: string) =>
  ROW.exec(line)?.[1]
    ?.split(/(?<!\\)\|/)
    .map((cell) => cell.trim())
    .filter(Boolean)
    .join(" · ") ?? line;

/** The first words of a passage, without its marks, to name it in one line. */
export function plain(passage: string): string {
  const first = passage.split("\n").find((line) => line.trim() && !FENCE.test(line)) ?? "";
  return cellsApart(first)
    .replace(/^\s*(?::::\s*[a-z]*|(?:#+|>|\d+[.)]|[-*+])\s)\s*/i, "")
    .replace(/!?\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[`|]|\*\*/g, "")
    .trim();
}

/** A passage without its marks, nor the line under a table's head. */
export const plainLines = (passage: string) =>
  passage
    .split("\n")
    .map(plain)
    .filter((line) => /[^\s:·-]/.test(line))
    .join("\n");
