/** A number of a reply as the agent wrote it, with what it is when that is sure: “12–18 ms” is two, and stays words. */
export interface Value {
  said: string;
  number: number | null;
  unit: string;
}
export interface Measure {
  name: string;
  before: Value;
  after: Value;
}
export interface Chart {
  title: string;
  unit: string;
  /** What each number of a row is, when there are several. */
  series: string[];
  /** `marked` is the one that matters. */
  rows: { name: string; values: (Value | null)[]; marked: boolean }[];
}

/** Without the `**` around all of it. */
export function bare(words: string): string {
  const inside = /^\*\*([\s\S]*)\*\*$/.exec(words)?.[1];
  return inside === undefined || inside.includes("**") ? words : inside;
}

export function valueOf(text: string): Value {
  const said = text.trim();
  const [, number = "", rest = ""] =
    /^([-+]?[\d.,]*)([\s\S]*)$/.exec(said.replaceAll("−", "-")) ?? [];
  const unit = rest.trim();
  const isOne = /^[-+]?\d*(?:,\d{3})*(?:\.\d*)?$/.test(number) && /\d/.test(number);
  // “2 min 10 s” and “5 of 7” are more than one number.
  if (!isOne || /\p{N}/u.test(unit)) return { said, number: null, unit: "" };
  return { said, number: Number(number.replaceAll(",", "")), unit };
}

/** What a number counts is known, or nothing says that it is something else. “980” is no “1.2k”. */
const unitsOf = (values: readonly Value[]) =>
  new Set(values.filter(({ number, unit }) => unit || number !== 0).map(({ unit }) => unit));

/** Both numbers, when they can be compared. */
function bothOf({ before, after }: Measure): { before: number; after: number } | null {
  const isAlike = unitsOf([before, after]).size < 2;
  if (!isAlike || before.number === null || after.number === null) return null;
  return { before: before.number, after: after.number };
}

/** Both as parts of the larger one, or null when bars would not say the truth. */
export function barsOf(measure: Measure): { before: number; after: number } | null {
  const both = bothOf(measure);
  if (!both || both.before < 0 || both.after < 0) return null;
  const most = Math.max(both.before, both.after);
  return most > 0 ? { before: both.before / most, after: both.after / most } : null;
}

/** How much more or less it is now: “−81%”. Null when that is less than a half. */
export function changeOf(measure: Measure): string | null {
  const both = bothOf(measure);
  if (!both || both.before <= 0) return null;
  const { before, after } = both;
  const part = (after / before - 1) * 100;
  if (part >= 900) return `${Math.round(after / before)} times`;
  // Something is left of it: that is not −100%.
  const isAlmostAll = after !== 0 && part <= -99.5;
  const size = isAlmostAll
    ? Math.min(Math.floor(-part * 10) / 10, 99.9).toFixed(1)
    : `${Math.round(Math.abs(part))}`;
  return size === "0" ? null : `${part > 0 ? "+" : "−"}${size}%`;
}

/** The rows of a block, as fields. A table when one is no `name | before | after`, or null without any. */
export function measuresIn(rows: readonly string[][]): Measure[] | string | null {
  const [head = [], ...rest] = rows;
  // “Name | Before | After” over them is what they are anyway. Another head says more: see the table.
  const said = head.slice(1).map((one) => bare(one).toLowerCase());
  const isHead = rest.length > 0 && /^before \| (?:after|now)$/.test(said.join(" | "));
  const own = isHead ? rest : rows;
  if (!own.length) return null;
  const isOther = !isHead && rest.length > 0 && said.every((one) => !/\d/.test(one));
  if (isOther || own.some((row) => row.length !== 3)) return tableOf("", rows);
  return own.map(([name = "", before = "", after = ""]) => ({
    name: bare(name),
    before: valueOf(bare(before)),
    after: valueOf(bare(after)),
  }));
}

/** The rows as a table of Markdown: what numbers are when they cannot be drawn. */
export function tableOf(title: string, rows: readonly string[][]): string {
  const wide = Math.max(...rows.map((row) => row.length));
  const columns = Array.from({ length: wide }, (_, at) => at);
  const lines = rows.map(
    (row) => `| ${columns.map((at) => (row[at] ?? "").replaceAll("|", "\\|")).join(" | ")} |`,
  );
  lines.splice(1, 0, `|${" --- |".repeat(wide)}`);
  return `${title ? `**${title}**\n\n` : ""}${lines.join("\n")}`;
}

/** A chart, or the table that stands in its place, or null when there are no rows. */
export function chartIn(title: string, all: readonly string[][]): Chart | string | null {
  if (!all.length) return null;
  const read = (text: string) => {
    const said = bare(text);
    return ["", "-", "–", "—"].includes(said) ? null : valueOf(said);
  };
  const [head = [], ...rest] = all;
  const hasHead =
    rest.length > 0 &&
    head.slice(1).some(read) &&
    head.slice(1).every((one) => (read(one)?.number ?? null) === null);
  const rows = hasHead ? rest : all;
  const wide = Math.max(...rows.map((row) => row.length));
  const table = () => tableOf(title, all);
  if (rows.length < 2 || wide < 2) return table();
  const drawn = rows.map((row) => ({
    name: bare(row[0] ?? ""),
    values: Array.from({ length: wide - 1 }, (_, at) => read(row[at + 1] ?? "")),
    marked: row.some((one) => bare(one) !== one),
  }));
  const values = drawn.flatMap((row) => row.values).filter((one) => one !== null);
  const units = unitsOf(values);
  if (values.some(({ number }) => number === null) || units.size > 1) return table();
  return {
    title: bare(title),
    unit: [...units][0] ?? "",
    series: hasHead ? head.slice(1).map(bare) : [],
    rows: drawn,
  };
}
