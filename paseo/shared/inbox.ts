import { z } from "zod";
import { listOf, type Metadata, readFields, recordOf } from "./stored.ts";

/** What the agent put in the session's inbox. Only the server side writes it. */
export const INBOX = "uraeda.inbox";
/** What the user read and answered. Only the acts of the human change it: see `acts.ts`. */
export const READ = "uraeda.read";

export const MESSAGE_TOOL = "send_user_message";
export const ASK_TOOL = "ask_user_question";
export const CLOSE_TOOL = "close_user_question";

/** Every device reads the whole inbox at each change of it. */
const LONGEST = 30_000;

export const messageInput = z.object({
  about: z
    .string()
    .min(1)
    .max(200)
    .describe("The question it answers, or its subject, in about 40 characters"),
  message: z
    .string()
    .min(1)
    .max(LONGEST)
    .describe("The whole answer, finding, or checkpoint, in Markdown"),
});

const optionSchema = z.object({
  answer: z.string().max(500).describe("The answer, as a short sentence that is clear on its own"),
  effect: z
    .string()
    .max(2000)
    .describe("What then happens to the user, on the example of the context"),
  pros: z.array(z.string().max(1000)).max(10).describe("What speaks for it, one fact each"),
  cons: z.array(z.string().max(1000)).max(10).describe("What it costs, one fact each"),
  recommended: z
    .string()
    .max(1000)
    .optional()
    .describe("On the one answer you would pick, which goes first: why you would pick it"),
});

export const askInput = z.object({
  question: z
    .string()
    .min(1)
    .max(500)
    .describe("One question, as a full sentence the user can decide on"),
  why: z.string().max(2000).describe("What the choice decides, and what changing it later costs"),
  context: z
    .string()
    .max(LONGEST)
    .describe(
      "All that deciding needs, in Markdown, for a user who comes back after days: what exists, what you found and tried, and one concrete example with real names and values. A comparison gets a table, and a flow or a structure gets a Mermaid diagram.",
    ),
  options: z.array(optionSchema).min(2).max(5),
});

export const closeInput = z.object({
  question: z.string().describe("The question, word for word as you asked it"),
});

const base = { id: z.string(), at: z.string() };
const itemSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("message"), ...base, ...messageInput.shape }),
  z.object({
    kind: z.literal("question"),
    ...base,
    ...askInput.shape,
    closed: z.boolean().optional(),
  }),
]);
export type Item = z.output<typeof itemSchema>;
export type Message = Extract<Item, { kind: "message" }>;
export type Question = Extract<Item, { kind: "question" }>;

const readSchema = z.object({
  /** The ids of what was opened. */
  seen: z.array(z.string()),
  answers: recordOf(z.object({ answer: z.string(), at: z.string() })),
  /** When the session was last opened: what came before it no longer glows. */
  checked: z.string().optional(),
  /** Put away by the user, and kept where they can find it again. */
  archived: z.array(z.string()).optional(),
  /** What is picked or written, and not sent yet, by question. */
  drafts: recordOf(z.object({ option: z.number().nullable(), words: z.string() })).optional(),
  /** When the user was done with the session, and its last turn at that time. */
  settled: z.object({ at: z.string(), turn: z.string() }).optional(),
});
export type Read = z.output<typeof readSchema>;

const items = listOf(itemSchema);
export const readItems = (metadata: Metadata): Item[] =>
  items.safeParse(metadata[INBOX]).data ?? [];
export const readRead = (metadata: Metadata): Read => ({
  seen: [],
  answers: {},
  ...readFields(readSchema, metadata[READ]),
});

export type Draft = NonNullable<Read["drafts"]>[string];

const union = (list: readonly string[], more: readonly string[]) => [
  ...new Set([...list, ...more]),
];

export const withSeen = (read: Read, ids: readonly string[]): Read => ({
  ...read,
  seen: union(read.seen, ids),
});

/** The session was opened at that time, on any device. */
export const withChecked = (read: Read, at: string): Read => ({ ...read, checked: at });

/** Puts items away, read, or takes them back. */
export const withArchived = (read: Read, ids: readonly string[], away: boolean): Read => ({
  ...withSeen(read, ids),
  archived: [...(read.archived ?? []).filter((id) => !ids.includes(id)), ...(away ? ids : [])],
});

/** An answer that is not sent yet, or nothing once there is none. */
export function withDraft(read: Read, id: string, draft: Draft | null): Read {
  const { [id]: _, ...others } = read.drafts ?? {};
  return { ...read, drafts: draft ? { ...others, [id]: draft } : others };
}

/** The answer left with a message, or came back with one that failed: the question then waits again. */
export function withAnswer(read: Read, id: string, answer: string | null, at: string): Read {
  const { [id]: _, ...others } = read.answers;
  if (answer === null) return { ...read, answers: others };
  return {
    ...withDraft(withSeen(read, [id]), id, null),
    answers: { ...others, [id]: { answer, at } },
  };
}

export const keptRead = {
  name: READ,
  read: readRead,
  /** Nothing is kept of an item that left the inbox, nor the draft of a question that is closed. */
  tidy(read: Read, metadata: Metadata): Read {
    const ids = new Set(readItems(metadata).map(({ id }) => id));
    const open = new Set(openQuestions({ ...metadata, [READ]: read }).map(({ id }) => id));
    const drafts = Object.entries(read.drafts ?? {}).filter(([id]) => open.has(id));
    const { archived: _, drafts: __, ...rest } = read;
    const archived = (read.archived ?? []).filter((id) => ids.has(id));
    return {
      ...rest,
      seen: read.seen.filter((id) => ids.has(id)),
      answers: Object.fromEntries(Object.entries(read.answers).filter(([id]) => ids.has(id))),
      ...(archived.length ? { archived } : {}),
      ...(drafts.length ? { drafts: Object.fromEntries(drafts) } : {}),
    };
  },
};

const KEPT = 100;

/** What the inbox keeps: the last hundred, and every question that waits, however old. */
export function kept(list: readonly Item[], waiting: ReadonlySet<string>): Item[] {
  const recent = new Set(list.slice(-KEPT).map(({ id }) => id));
  return list.filter(({ id }) => recent.has(id) || waiting.has(id));
}

/** The agent takes a question back, in its own words of when it asked. */
export const withClosed = (list: readonly Item[], question: string): Item[] =>
  list.map((item) =>
    item.kind === "question" && item.question === question ? { ...item, closed: true } : item,
  );

/** The questions that still wait for an answer, oldest first. */
export function openQuestions(metadata: Metadata): Question[] {
  const { answers } = readRead(metadata);
  return readItems(metadata).filter(
    (item): item is Question => item.kind === "question" && !item.closed && !answers[item.id],
  );
}

/** What the agent said that was not read yet, newest first. */
export function newMessages(metadata: Metadata): Message[] {
  const { seen } = readRead(metadata);
  return readItems(metadata)
    .filter((item): item is Message => item.kind === "message" && !seen.includes(item.id))
    .toReversed();
}
