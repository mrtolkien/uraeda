import { z } from "zod";
import { listOf, type Metadata, readFields, recordOf } from "./stored.ts";

/** What the agent put in the session's inbox. Only the server side writes it. */
export const INBOX = "uraeda.inbox";
/** What the user read and answered. Only the acts of the human change it: see `acts.ts`. */
export const READ = "uraeda.read";

export const MESSAGE_TOOL = "send_user_message";
export const ASK_TOOL = "ask_user_question";
export const CLOSE_TOOL = "close_user_question";
export const DECIDE_TOOL = "record_decision";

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

export const decisionInput = z.object({
  decision: z
    .string()
    .min(1)
    .max(200)
    .describe(
      "What you chose, as one short sentence: “Kept one adapter for both message boxes, not two copies.”",
    ),
  why: z.string().min(1).max(600).describe("Why, in one or two sentences, in plain words"),
  instead: z
    .array(z.string().min(1).max(200))
    .min(1)
    .max(4)
    .describe("What else was possible, a few words each"),
  replaces: z
    .string()
    .optional()
    .describe(
      "When you change a recorded one: its sentence, word for word. This one takes its place",
    ),
});

const base = { id: z.string(), at: z.string() };
/** What is stored has no limits: a question of a reply is text, which no tool checked. */
const storedQuestion = z.object({
  question: z.string(),
  why: z.string(),
  context: z.string(),
  options: z.array(
    z.object({
      answer: z.string(),
      effect: z.string(),
      pros: z.array(z.string()),
      cons: z.array(z.string()),
      /** On the one that the agent would pick: why, or nothing when it did not say. */
      recommended: z.string().optional(),
      /** What it looks like, by its path. */
      picture: z.string().optional(),
    }),
  ),
});
const itemSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("message"), ...base, ...messageInput.shape }),
  z.object({
    kind: z.literal("question"),
    ...base,
    ...storedQuestion.shape,
    closed: z.boolean().optional(),
    /** It was asked again in the same words: the newer one waits in its place. */
    again: z.boolean().optional(),
  }),
]);
export type Item = z.output<typeof itemSchema>;
export type Message = Extract<Item, { kind: "message" }>;
export type Question = Extract<Item, { kind: "question" }>;

/** How many of the inbox, and of the decisions, a session keeps. */
const KEPT = 100;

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
  const { [id]: last, ...others } = read.answers;
  if (answer === null) {
    // It was the answer to the same question of a later reply too: see `withEnds`.
    const left = Object.entries(others).filter(
      ([, one]) => one.at !== last?.at || one.answer !== last.answer,
    );
    return { ...read, answers: Object.fromEntries(left) };
  }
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

/** What the inbox keeps: the last hundred, and every question that waits, however old. */
export function kept(list: readonly Item[], waiting: ReadonlySet<string>): Item[] {
  const recent = new Set(list.slice(-KEPT).map(({ id }) => id));
  return list.filter(({ id }) => recent.has(id) || waiting.has(id));
}

/**
 * What the agent decided without asking. It asks nothing of the human, so nothing of it is read or
 * unread: they comment on one as on a paragraph of a reply.
 */
export const DECISIONS = "uraeda.decisions";

const { replaces: _, ...said } = decisionInput.shape;
const decisions = listOf(
  z.object({
    ...base,
    ...said,
    /** The reply that its turn ended with, which shows it. */
    reply: z.string().optional(),
  }),
);
export type Decision = z.output<typeof decisions>[number];
export const readDecisions = (metadata: Metadata): Decision[] =>
  decisions.safeParse(metadata[DECISIONS]).data ?? [];

/**
 * The newest comes last. One that takes the place of another, or says the same again, keeps its name:
 * the words of the human about it stay with it.
 */
export function withDecision(
  list: readonly Decision[],
  { replaces, ...input }: z.output<typeof decisionInput>,
  stamp: { id: string; at: string },
): { list: Decision[]; replaced: boolean } {
  const old = list.find(({ decision }) => decision === (replaces ?? input.decision));
  const rest = list.filter((one) => one !== old);
  const next = { ...input, ...stamp, ...(old ? { id: old.id } : {}) };
  return { list: [...rest, next].slice(-KEPT), replaced: old !== undefined };
}

/** What a comment on one calls it, where a comment on a reply has the reply's name. */
export const replyOfDecision = ({ id }: { id: string }) => `decision:${id}`;
export const isDecisionReply = (reply: string) => reply.startsWith("decision:");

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
