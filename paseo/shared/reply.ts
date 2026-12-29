import { IS_PICTURE } from "./pictures.ts";
import { bare, type Chart, chartIn, type Measure, measuresIn } from "./numbers.ts";

/**
 * What a message of an agent draws besides words. Each is a block of its text, from a line `:::name`
 * to a line `:::`. Moyo Code reads the same texts: `tests/replies/` has what both read in them. A
 * reader is tolerant and guesses nothing: what cannot be drawn is shown as the words that it has.
 */
export type Part =
  | { is: "ask"; of: Ask }
  /** `says` is there when words stand over what is shown, or over the numbers. */
  | { is: "show"; of: Shown[]; says?: string }
  | { is: "run"; of: { says: string; command: string } }
  | { is: "measure"; of: Measure[]; says?: string }
  | { is: "chart"; of: Chart }
  | { is: "changed"; of: Changed }
  | { is: "missing"; of: string[] }
  | { is: "words"; of: string };

/** A picture, a live story, or another file that a message shows where it stands. */
export interface Shown {
  path: string;
  /** The state of a story. */
  state: string | null;
  title: string;
}
export interface Answer {
  words: string;
  /** What then happens. */
  then: string;
  shown: Shown | null;
}
export interface Ask {
  question: string;
  /** What it takes to decide. */
  fact: string;
  answers: Answer[];
  /** The place of the answer that the agent would pick, or null when it named none that is there. */
  pick: number | null;
  why: string;
}
export interface Changed {
  place: string;
  before: string;
  after: string;
}

const OPENS = /^ {0,3}:::[ \t]*([A-Za-z]+)(?:[ \t]+(.*))?$/;
const opens = (line: string) => {
  const [, name, words = ""] = OPENS.exec(line.trimEnd()) ?? [];
  return name ? { name, words: words.trim() } : null;
};
const closes = (line: string) => line.trim() === ":::";

const FENCE = /^\s*(`{3,}|~{3,})(.*)$/;
/**
 * The marks of the code block that is open after `line`, or nothing outside of one. Only the same
 * marks close it, at least as many and alone on their line, so an example can have a fence in it.
 */
export function fenceAfter(line: string, open: string): string {
  const [, marks = "", rest = ""] = FENCE.exec(line) ?? [];
  if (open) return marks.startsWith(open) && !rest.trim() ? "" : open;
  // “```one line```” is code among words.
  return marks.startsWith("`") && rest.includes("`") ? "" : marks;
}

/** The line that closes the code block that opens at `at`, or null when none opens or closes. */
function fenceEnd(lines: readonly string[], at: number): number | null {
  const open = fenceAfter(lines[at] ?? "", "");
  if (!open) return null;
  const end = lines.findIndex((line, place) => place > at && !fenceAfter(line, open));
  return end < 0 ? null : end;
}

/**
 * Where the block that opens on line `at` ends, or null when none opens there. One that nothing
 * closes ends before the first empty line or the next block. What stands in a code block closes
 * nothing: a changed text can show half of one, so there it is code around all of it. `isWhole` is false for a text that is still written: its last block has all that follows.
 */
export function endOf(lines: readonly string[], at: number, isWhole = true): number | null {
  const head = opens(lines[at] ?? "");
  if (!head) return null;
  const first = lines.findIndex((line, place) => place > at && line.trim());
  const find = (is: (line: string) => boolean) => {
    for (let place = at + 1; place < lines.length; place++) {
      if (is(lines[place]!)) return place;
      if (head.name === "changed" && place !== first) continue;
      const code = fenceEnd(lines, place);
      if (code !== null) place = code;
      else if (!isWhole && fenceAfter(lines[place]!, "")) break;
    }
    return lines.length;
  };
  const end = find((line) => closes(line) || opens(line) !== null);
  if (end < lines.length && closes(lines[end]!)) return end + 1;
  if (end === lines.length && !isWhole) return end;
  return Math.min(
    end,
    find((line) => !line.trim()),
  );
}

/** The fields of a line, `one | two`. A `|` in code or after a `\` is a sign of the text. */
function fields(line: string): string[] {
  const out = [""];
  let [code, escaped] = [false, false];
  for (let at = 0; at < line.length; at++) {
    const one = line[at]!;
    // One with no partner is a sign too.
    if (one === "`") code = !code && line.includes("`", at + 1);
    const last = out.length - 1;
    if (one === "|" && !code && !escaped) out.push("");
    else if (one === "|" && escaped) out[last] = `${out[last]!.slice(0, -1)}|`;
    else out[last] += one;
    escaped = one === "\\" && !escaped;
  }
  return out.map((field) => field.trim());
}

/** What stands after the mark of an item of a list, or null. */
const item = (line: string) => /^\s*(?:[-*+]|\d+[.)]) (.*)$/.exec(line)?.[1]?.trim() ?? null;

/** A picture as Markdown writes it, and what stands around it. */
function pictureIn(text: string) {
  const [, before = "", words = "", path = "", after = ""] =
    /^([\s\S]*?)!\[([\s\S]*?)\]\(([^)]*)\)([\s\S]*)$/.exec(text) ?? [];
  if (!path) return null;
  const around = `${before.trim()} ${after.trim()}`.trim().replace(/^[,;:.|] */, "");
  return { words: words.trim(), path: path.trim(), around };
}

const STORY = ".story.";
export const isStory = ({ path }: Shown) => path.includes(STORY);

/** `path`, or `path#State` for a story. */
function shownAt(place: string, title: string): Shown {
  const drawn = pictureIn(place);
  const plain = (drawn?.path ?? place).trim().replace(/^`+|`+$/g, "");
  const at = plain.indexOf("#");
  const hasState = at >= 0 && plain.slice(0, at).includes(STORY);
  return {
    path: hasState ? plain.slice(0, at) : plain,
    state: (hasState && plain.slice(at + 1)) || null,
    title: [title || drawn?.words, drawn?.around]
      .filter(Boolean)
      .join(", ")
      .trim()
      .replace(/:$/, ""),
  };
}

const PICTURES = /!\[[^\]]*\]\([^)]*\)/g;
/** An arrow or a word between two pictures, which says nothing of either. */
const BETWEEN = /^(?:[^\p{L}\p{N}]*|\s*(?:and|or|vs\.?)\s*)$/iu;
/**
 * Several pictures of Markdown on one line are one each. What stands after one is said of it, and
 * “Now:” of the next one. A row of a table stays one.
 */
function eachIn(line: string): string[] {
  const all = [...line.matchAll(PICTURES)];
  if (all.length < 2 || line.trimStart().startsWith("|")) return [line];
  let before = line.slice(0, all[0]!.index);
  return all.map(({ 0: picture, index }, at) => {
    const words = line.slice(index + picture.length, all[at + 1]?.index);
    const isNext = at + 1 < all.length && words.trimEnd().endsWith(":");
    const own = `${before}${picture}${isNext || BETWEEN.test(words) ? "" : words}`;
    before = isNext ? words : "";
    return own;
  });
}

/** A path or an address, and not a fact that has a dot in it. */
const FILE = /^`?\S*\/\S*\.[a-z]\w*(?:#\S*)?`?$/i;
const isShown = (text: string) =>
  pictureIn(text) !== null ||
  IS_PICTURE.test(text.replace(/`$/, "")) ||
  /\.story\.\w+(?:#.*)?`?$/.test(text) ||
  /^`?https?:\/\/\S+$/i.test(text) ||
  FILE.test(text);

function showIn(words: string, body: readonly string[]): Shown[] {
  const read = (line: string) => {
    const [path = "", title = ""] = fields(item(line) ?? line);
    return shownAt(path, title);
  };
  const all = body
    .filter((line) => line.trim())
    .flatMap(eachIn)
    .map(read);
  const shown = all.filter(({ path }) => path);
  // `:::show path | title`, with nothing under it.
  return shown.length || !words ? shown : [read(words)];
}

/** Letters and digits alone, in small ones: how an answer is named again. */
const same = (text: string) =>
  (text.match(/[\p{Alphabetic}\p{N}]+/gu) ?? []).join(" ").toLowerCase();
const LETTER = /[\p{Alphabetic}\p{N}]/u;

/** What stands after `name` at the start of `words`, or null. “No preference” is not the answer “No”. */
function after(words: string, name: string): string | null {
  const whole = same(words);
  if (!name || !(whole === name || whole.startsWith(`${name} `))) return null;
  let letters = name.replaceAll(" ", "").length;
  let rest = "";
  for (const [at, one] of [...words].entries()) {
    if (letters <= 0) {
      rest = [...words].slice(at).join("").trim();
      break;
    }
    if (LETTER.test(one)) letters -= one.toLowerCase().length;
  }
  const isReason = /^(?:because|since|as)(?: |$)/.test(whole.slice(name.length + 1));
  return isReason || !LETTER.test([...rest][0] ?? "") ? rest : null;
}

/** The answer that `words` begin with, and the rest of them. The longest name wins. */
function picked(words: string, answers: readonly Answer[]) {
  let best: { at: number; long: number; rest: string } | null = null;
  for (const [at, answer] of answers.entries()) {
    const name = same(answer.words);
    const rest = after(words, name);
    if (rest !== null && name.length >= (best?.long ?? 0)) best = { at, long: name.length, rest };
  }
  return (
    best && { at: best.at, why: best.rest.replace(/^[^\p{Alphabetic}\p{N}"`“(]+/u, "").trim() }
  );
}

function answerIn(line: string): Answer {
  let [words = "", ...rest] = fields(line);
  // What is no file is a fact, wherever it stands.
  const at = rest.findIndex((one, index) => index > 0 && isShown(one));
  let place = rest[at] ?? "";
  let then = rest.filter((one, index) => one && index !== at).join(" | ");
  // A picture in what happens then, or in the words, is the picture of the answer too.
  const taken = (text: string) => {
    const drawn = place ? null : pictureIn(text);
    if (!drawn) return text;
    place = drawn.path;
    return drawn.around || drawn.words;
  };
  then = taken(then);
  words = bare(taken(words));
  return { words, then, shown: place ? shownAt(place, words) : null };
}

const PICK = /^\s*[*_]*pick[*_]*:[*_]*(.*)$/i;

function askIn(words: string, body: readonly string[]): Ask {
  let question = words;
  let pick: string | null = null;
  const [facts, lines]: [string[], string[]] = [[], []];
  let goesOn = false;
  for (const line of body) {
    const chosen = PICK.exec(line)?.[1];
    const answer = item(line);
    if (chosen !== undefined) pick = chosen.trim();
    else if (pick !== null) pick = `${pick} ${line.trim()}`.trim();
    else if (answer !== null) {
      lines.push(answer);
      const end = fields(answer).slice(1).at(-1) ?? "";
      goesOn = !isShown(end) || Boolean(pictureIn(end)?.around);
    } else if (!question) question = line.trim();
    else if (goesOn && line.trim()) lines[lines.length - 1] += ` ${line.trim()}`;
    else {
      // What stands apart from the answers is about all of them.
      goesOn = false;
      facts.push(line);
    }
  }
  const answers = lines.map(answerIn);
  const found = pick === null ? null : picked(pick, answers);
  // One that names no answer marks none, and stands there as it was written.
  const left = pick !== null && !found ? `\n\nPick: ${pick}` : "";
  return {
    question: bare(question),
    fact: `${facts.join("\n").trim()}${left}`.trim(),
    answers,
    pick: found?.at ?? null,
    why: found?.why ?? "",
  };
}

/** Without the marks of code around all of it. Others are a part of the text. */
function unfenced(body: readonly string[]): readonly string[] {
  if (!fenceAfter(body.find((line) => line.trim()) ?? "", "")) return body;
  let open = "";
  return body.filter((line) => {
    const last = open;
    open = fenceAfter(line, last);
    return open === last;
  });
}

/** The command, without a fence around it. A copy of a terminal begins with `$ `: what its commands printed is left out. */
function commandIn(body: readonly string[]): string {
  let lines = unfenced(body).map((line) => line.trimEnd());
  const first = lines.find((line) => line && !line.startsWith("#")) ?? "";
  if (/^\s*\$ /.test(first)) {
    let goesOn = false;
    lines = lines.flatMap((line) => {
      const typed = goesOn ? line : /^\s*\$ (.*)$/.exec(line)?.[1];
      goesOn = typed?.endsWith("\\") ?? false;
      return typed === undefined ? [] : [typed];
    });
  }
  const all = lines.join("\n").trim();
  return /^`([^`\n]*)`$/.exec(all)?.[1] ?? all;
}

/** The rows of a table: without empty ones, and without what a table of Markdown has around them. */
const rowsIn = (body: readonly string[]) =>
  body
    .map((line) => (item(line) ?? line.trim()).replace(/^\||\|$/g, ""))
    .filter((line) => !/^[ :|-]*$/.test(line))
    .map(fields);

function changedIn(place: string, body: readonly string[]): Changed | null {
  const lines = unfenced(body);
  if (!lines.every((line) => /^(?:[-+ ]|$)/.test(line))) return null;
  // An empty line is one of both, as one with a space.
  const of = (mark: string) =>
    lines
      .filter((line) => !line || line[0] === mark || line[0] === " ")
      .map((line) => line.slice(1))
      .join("\n")
      .trim();
  const [before, now] = [of("-"), of("+")];
  return before === now ? null : { place: place.replace(/^`+|`+$/g, ""), before, after: now };
}

/** The items of a list, each a fact. Lines that go on with one belong to it. */
function factsIn(body: readonly string[]): string[] {
  const out: string[] = [];
  let goesOn = false;
  for (const line of body) {
    const words = item(line);
    if (!line.trim()) goesOn = false;
    else if (words === null && goesOn) out[out.length - 1] += ` ${line.trim()}`;
    else {
      out.push(words ?? line.trim());
      goesOn = true;
    }
  }
  return out;
}

/** `text` read as a block, or null for one that opens none. */
export function partOf(text: string): Part | null {
  const lines = text.split("\n");
  const head = opens(lines[0] ?? "");
  if (!head) return null;
  const isClosed = lines.length > 1 && closes(lines.at(-1)!);
  const body = lines.slice(1, isClosed ? -1 : undefined);
  const { name, words } = head;
  const over = words ? { says: words } : {};
  const plain = (of = [words, ...body].join("\n").trim()): Part => ({ is: "words", of });
  if (name === "ask") {
    const of = askIn(words, body);
    return of.question && of.answers.length ? { is: "ask", of } : plain();
  }
  if (name === "show") {
    const of = showIn(words, body);
    // Words with nothing under them are what is shown.
    const own = body.some((line) => line.trim()) ? over : {};
    return of.length ? { is: "show", of, ...own } : plain();
  }
  if (name === "run") {
    const command = commandIn(body);
    return command ? { is: "run", of: { says: words, command } } : plain();
  }
  if (name === "measure") {
    const of = measuresIn(rowsIn(body));
    if (of && typeof of !== "string") return { is: "measure", of, ...over };
    return plain(of ? [words, of].filter(Boolean).join("\n\n") : undefined);
  }
  if (name === "chart") {
    const of = chartIn(words, rowsIn(body));
    return of && typeof of !== "string" ? { is: "chart", of } : plain(of ?? undefined);
  }
  if (name === "changed") {
    const of = changedIn(words, body);
    return of ? { is: "changed", of } : plain();
  }
  if (name === "missing") {
    const of = [...(words ? [words] : []), ...factsIn(body)];
    return of.length ? { is: "missing", of } : plain();
  }
  return plain();
}

/** The blocks of a message, each with the line that it starts on. */
export function partsIn(text: string): { line: number; part: Part }[] {
  const lines = text.split("\n");
  const out: { line: number; part: Part }[] = [];
  let [at, fence] = [0, ""];
  while (at < lines.length) {
    fence = fenceAfter(lines[at]!, fence);
    const end = fence ? null : endOf(lines, at);
    const part = end === null ? null : partOf(lines.slice(at, end).join("\n"));
    if (part) out.push({ line: at, part });
    at = end ?? at + 1;
  }
  return out;
}

/** The headline of a message: its first line, when it is a heading. */
export const headlineOf = (text: string): string | null =>
  /^#+ +(.+)$/.exec((text.split("\n").find((line) => line.trim()) ?? "").trim())?.[1]?.trim() ??
  null;

/** All that a message shows by its path. */
export const shownIn = (text: string): Shown[] =>
  partsIn(text).flatMap(({ part }) => {
    if (part.is === "show") return part.of;
    if (part.is === "ask") return part.of.answers.flatMap(({ shown }) => (shown ? [shown] : []));
    return [];
  });
