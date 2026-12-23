import { z } from "zod";
import { listOf, type Metadata, readFields } from "./stored.ts";

/** What the agent put in the session's inbox. Only the server side writes it. */
export const INBOX = "uraeda.inbox";
/** What the user read and answered. Only the app writes it, so the two never overwrite each other. */
export const READ = "uraeda.read";

export const MESSAGE_TOOL = "send_user_message";
export const ASK_TOOL = "ask_user_question";
export const CLOSE_TOOL = "close_user_question";

export const messageInput = z.object({
  about: z.string().describe("The question it answers, or its subject, in about 40 characters"),
  message: z.string().describe("The whole answer or finding, in Markdown"),
});

const optionSchema = z.object({
  answer: z.string().describe("The answer, as a short sentence that is clear on its own"),
  effect: z.string().describe("What then happens to the user, on the example of the context"),
  pros: z.array(z.string()).describe("What speaks for it, one fact each"),
  cons: z.array(z.string()).describe("What it costs, one fact each"),
  recommended: z
    .string()
    .optional()
    .describe("On the one answer you would pick, which goes first: why you would pick it"),
});

export const askInput = z.object({
  question: z.string().describe("One question, as a full sentence the user can decide on"),
  why: z.string().describe("What the choice decides, and what changing it later costs"),
  context: z
    .string()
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
  answers: z.record(z.string(), z.object({ answer: z.string(), at: z.string() })),
  /** When the session was last opened: what came before it no longer glows. */
  checked: z.string().optional(),
  /** Put away by the user, and kept where they can find it again. */
  archived: z.array(z.string()).optional(),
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
