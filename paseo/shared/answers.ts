import type { Draft, Question } from "./inbox.ts";

/** An agent's short line, where Markdown is not drawn. */
export const unmarked = (line: string) => line.replace(/`|\*\*/g, "");

export const NOTHING: Draft = { option: null, words: "" };

export const letter = (index: number) => String.fromCharCode(65 + index);
type Options = readonly Pick<Question["options"][number], "answer">[];
const lineOf = (options: Options, index: number) => {
  const option = options[index];
  return option ? `${letter(index)}. ${unmarked(option.answer)}` : "";
};

/** What is said to the agent: the answer that is picked, then the words about it. */
export const textOf = (options: Options, { option, words }: Draft) =>
  [option === null ? "" : lineOf(options, option), words.trim()].filter(Boolean).join("\n\n");

/** The same in one line, where the words would run into the answer. */
export const inOneLine = (text: string) => text.trim().replace(/\s*\n\s*/g, " · ");

/** The reverse of `textOf`: an answer can also be changed in the message box, where it is a text. */
export function draftOf(options: Options, text: string): Draft {
  const option = options.findIndex((_, index) => {
    const line = lineOf(options, index);
    return text === line || text.startsWith(`${line}\n`);
  });
  if (option < 0) return { option: null, words: text };
  return { option, words: text.slice(lineOf(options, option).length).trim() };
}

/** What stays of an answer when another one is pressed: not a line of one that was changed by hand. */
export const wordsBeside = (options: Options, words: string) =>
  options.some((_, index) => words.startsWith(lineOf(options, index))) ? "" : words;

interface Asked {
  item: { id: string };
  waits: boolean;
  placed: string | null;
}
/** The question to answer after this one, in the order of the view: the first ones come last. */
export function nextToAnswer(list: readonly Asked[], id: string): string | null {
  const at = list.findIndex(({ item }) => item.id === id);
  const next = [...list.slice(at + 1), ...list.slice(0, Math.max(at, 0))];
  return next.find(({ waits, placed }) => waits && placed === null)?.item.id ?? null;
}
