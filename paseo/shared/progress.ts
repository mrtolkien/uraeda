import { z } from "zod";
import { listOf, type Metadata, readFields } from "./stored.ts";

/** What an agent says of its session, kept on the agent, so every device reads the same. */
export const PROGRESS = "uraeda.progress";
export const TOOL = "set_title_and_progress";

export const KINDS = [
  "feature",
  "change",
  "fix",
  "feedback",
  "release",
  "build",
  "question",
  "job",
] as const;
export type Kind = (typeof KINDS)[number];

/** A line of a view. Every device reads all of it at each change. */
export const SHORT = 300;
/** A word or two. */
export const NAME = 60;
/** How many a session keeps, the latest ones. */
const PARTS = 60;
const MADE = 100;

/** One of several things that go on side by side: a platform of a release, a job of a night. */
export const partInput = z.object({
  name: z.string().min(1).max(NAME).describe("A word or two: iPhone, Windows, Dependencies"),
  state: z.enum(["waiting", "working", "done", "failed", "skipped"]),
  now: z
    .string()
    .max(SHORT)
    .optional()
    .describe("Its step now, its result, or the error that stopped it, about 40 characters"),
  link: z
    .string()
    .max(2000)
    .optional()
    .describe("The address of its result: a store page, a pull request"),
});

const artifactInput = z.object({
  target: z.string().max(2000).describe("Its path in the project, or its address"),
  title: z
    .string()
    .max(SHORT)
    .optional()
    .describe("Two to four words, when its file name says little"),
});

const noteInput = z.object({
  title: z.string().max(NAME).describe("A word or two: Cause, Fix, Proof, Answer"),
  text: z.string().max(5000).describe("One to three sentences, with Markdown code and bold"),
});

export const progressInput = z.object({
  kind: z
    .enum(KINDS)
    .optional()
    .describe(
      "Sets how the session looks. feature: planned work with stages. change: something small that the user asked for. fix: a fault that the user met. feedback: a report from someone else. release, build: several platforms side by side. question: the answer is the result. job: work to run, such as a night run, an alert, a clean-up",
    ),
  title: z
    .string()
    .max(SHORT)
    .optional()
    .describe(
      "What the session is for, in 5 words at most: the sidebar cuts a longer one. No path. It starts with a verb, or for a fix or a feedback it says the fault: Badge stays after a read",
    ),
  now: z
    .string()
    .max(SHORT)
    .optional()
    .describe("What you do now, or what is ready, about 40 characters"),
  where: z
    .string()
    .max(NAME)
    .optional()
    .describe("For a fix or a feedback: the platform it was met on, in a word: iPhone, Mac, Web"),
  severity: z
    .enum(["serious", "ordinary", "minor"])
    .optional()
    .describe(
      "For a fix or a feedback. serious: something is lost, wrong, or cannot be used. ordinary: one can go on. minor: a detail, or no fault",
    ),
  report: z
    .string()
    .max(2000)
    .optional()
    .describe(
      "For a feedback: the path of the report's folder. The user reads its text, pictures, and last minute in the overview",
    ),
  parts: z
    .array(partInput)
    .max(PARTS)
    .optional()
    .describe(
      "What goes on side by side, such as the platforms of a release. All of them first, then only those that changed",
    ),
  artifacts: z
    .array(artifactInput)
    .max(MADE)
    .optional()
    .describe(
      "What this stage made that the user can look at, as soon as it is there: a picture, a page, a document, a pull request. Only the new ones",
    ),
  notes: z
    .array(noteInput)
    .max(10)
    .optional()
    .describe(
      "What the user comes back to read. For a fix or a feedback: Cause, Fix, Proof. For a question: Answer. It replaces the last notes",
    ),
  stages: z
    .array(z.string().max(NAME))
    .max(30)
    .optional()
    .describe("The stages from start to end, a word or two each. Only when they change"),
  stage: z
    .string()
    .max(NAME)
    .optional()
    .describe("The stage you are in, as it is written in stages"),
  tasks: z
    .array(z.string().max(SHORT))
    .max(200)
    .optional()
    .describe("The titles of the tasks of this stage, in order. Only when they change"),
  done: z.number().int().optional().describe("How many of the tasks are finished"),
  waits: z
    .boolean()
    .optional()
    .describe(
      "true when your turn ends only to wait for a job of yours that wakes you again: a build, tests, a CI run, a subagent. The user then sees you as working, and is not called. Never for a server or a preview that stays up for them, and never when they have something to read, try, or decide. A call without it says that you no longer wait",
    ),
  wait_for: z
    .array(z.string().trim().min(1).max(SHORT))
    .min(1)
    .max(10)
    .optional()
    .describe(
      "What this session counts on once your turn ends: other sessions by their id, or a few words for something else that ends by itself, such as CI of #345. Set it whenever your reply says that something goes on elsewhere, or that you go on by yourself after it. The user reads your reply first, and Moyo Code then keeps the session under Working. Never for something that waits for the user. A call without it says that you no longer count on it",
    ),
});

const partSchema = partInput.extend({
  /** When it started, and when it ended, written by the plugin. */
  from: z.string().optional(),
  to: z.string().optional(),
  /** The last lines of what it wrote, when it failed. */
  log: z.string().optional(),
});
export type Part = z.output<typeof partSchema>;

const artifactSchema = artifactInput.extend({
  /** The stage that made it, written by the plugin. */
  stage: z.string().optional(),
});
export type Artifact = z.output<typeof artifactSchema>;

const progressSchema = progressInput.extend({
  /** When it said that it waits for its own job, written by the plugin. */
  waits: z.string().optional(),
  /** What it counts on elsewhere, and when it said so, written by the plugin. Moyo Code reads it. */
  waitFor: z.object({ at: z.string(), of: z.array(z.string()) }).optional(),
  parts: listOf(partSchema).optional(),
  artifacts: listOf(artifactSchema).optional(),
  notes: listOf(noteInput).optional(),
  /** The last `now` of each stage: what came out of it, once it is over. */
  said: z.record(z.string(), z.string()).optional(),
  /** When each stage started, written by the plugin. */
  since: z.record(z.string(), z.string()).optional(),
  /** What the user wrote to start the session, and their pictures, written by the plugin. */
  ask: z.object({ words: z.string(), pictures: z.array(z.string()) }).optional(),
});
export type Progress = z.output<typeof progressSchema>;

export const readProgress = (metadata: Metadata): Progress =>
  readFields(progressSchema, metadata[PROGRESS]);

type Input = z.output<typeof progressInput>;

/** The current stage is always one of the list, whatever the agent wrote: the overview goes by it. */
function withStage(
  before: Progress,
  input: Omit<Input, "parts" | "artifacts" | "waits" | "wait_for">,
) {
  const { stage } = input;
  const stages = input.stages ?? before.stages ?? [];
  if (!stage || !stages.length || stages.includes(stage)) return { input };
  const same = stages.find((name) => name.toLowerCase() === stage.toLowerCase());
  if (same) return { input: { ...input, stage: same } };
  const after = before.stage ? stages.indexOf(before.stage) + 1 : stages.length;
  return { input: { ...input, stages: stages.toSpliced(after, 0, stage) }, added: stage };
}

/** The progress with what the agent just said, and the stage that its list lacked. */
export function withSaid(
  before: Progress,
  { parts, artifacts, waits, wait_for, ...said }: Input,
  at: string,
): { progress: Progress; added?: string } {
  const { input, added } = withStage(before, said);
  const stage = input.stage ?? before.stage;
  const since = { ...before.since };
  if (stage && !since[stage]) since[stage] = at;
  // A new stage has its own tasks: the last one's would be wrong there.
  const moved = stage !== before.stage;
  const made = artifacts?.map((one) => ({ ...one, ...(stage ? { stage } : {}) })) ?? [];
  const again = new Set(made.map(({ target }) => target));
  const others = (before.artifacts ?? []).filter(({ target }) => !again.has(target));
  // Neither outlives the next word: a session that is ready would be hidden.
  const { waits: _, waitFor: __, ...kept } = before;
  const progress = {
    ...kept,
    ...(waits ? { waits: at } : {}),
    ...(wait_for ? { waitFor: { at, of: wait_for } } : {}),
    ...(moved ? { tasks: [], done: 0 } : {}),
    ...input,
    ...(parts ? { parts: mergeParts(before.parts ?? [], parts, at) } : {}),
    ...(made.length ? { artifacts: [...others, ...made].slice(-MADE) } : {}),
    ...(stage && input.now ? { said: { ...before.said, [stage]: input.now } } : {}),
    since,
  };
  return added ? { progress, added } : { progress };
}

/** The parts with their news: each keeps its place, and the time that it started and ended. */
export function mergeParts(
  before: readonly Part[],
  news: readonly (z.output<typeof partInput> & Pick<Part, "log">)[],
  at: string,
): Part[] {
  const merged = new Map(before.map((part) => [part.name, part]));
  for (const part of news) {
    const last = merged.get(part.name);
    const ended = part.state === "done" || part.state === "failed";
    // One that starts again after it failed counts its time from then.
    const again = part.state === "working" && last?.state !== "working";
    merged.set(part.name, {
      ...(last?.link ? { link: last.link } : {}),
      ...part,
      ...(part.state === "waiting" || part.state === "skipped"
        ? {}
        : {
            from: again ? at : (last?.from ?? at),
            ...(ended ? { to: last?.state === part.state && last.to ? last.to : at } : {}),
          }),
    });
  }
  return [...merged.values()].slice(-PARTS);
}
