import type { AgentToolContext } from "@getpaseo/plugin/server";
import { actOf, type Name } from "../shared/acts.ts";
import { keptComments, withPlaced } from "../shared/comment.ts";
import { readFeature } from "../shared/feature.ts";
import {
  askedAgain,
  type Ended,
  type FinalReply,
  isIn,
  readReplies,
  REPLIES,
  withEnded,
  withReply,
} from "../shared/final.ts";
import { readSubagents, type Subagent, SUBAGENTS } from "../shared/flow.ts";
import {
  type Decision,
  DECISIONS,
  INBOX,
  type Item,
  kept,
  openQuestions,
  type Question,
  readDecisions,
  readItems,
} from "../shared/inbox.ts";
import { type Progress, PROGRESS, readProgress } from "../shared/progress.ts";
import type { Metadata } from "../shared/stored.ts";
import { readTurn, type Turn, TURN } from "../shared/turn.ts";
import { sessionOf } from "./session.ts";

export type Paseo = AgentToolContext["paseo"];

let hold: (paseo: Paseo) => void = () => {};
/** Paseo gives its client to a hook or a handler: work that starts elsewhere waits for the first one. */
export const heldPaseo = new Promise<Paseo>((resolve) => {
  hold = resolve;
});
export const holdPaseo = (paseo: Paseo) => hold(paseo);

/** How many subagents a session keeps. */
const KEPT = 200;

const queues = new Map<string, Promise<unknown>>();

/** One change at a time for each session: its tools, a script, and its subagents write side by side. */
function inTurn<T>(agentId: string, act: () => Promise<T>): Promise<T> {
  const next = (queues.get(agentId) ?? Promise.resolve()).then(act, act);
  const settled = next.catch(() => {});
  queues.set(agentId, settled);
  void settled.then(() => {
    if (queues.get(agentId) === settled) queues.delete(agentId);
  });
  return next;
}

const lastTurn = (metadata: Metadata | undefined) => readTurn(metadata ?? {})?.from ?? "";

/** A feature goes on in a new session: its first call takes over what the last one had. */
async function inherited(paseo: Paseo, agentId: string, metadata: Metadata): Promise<Metadata> {
  const folder = readFeature(metadata)?.folder;
  if (metadata[PROGRESS] || !folder) return metadata;
  const { entries } = await paseo.agents.list();
  // Two projects can each have a feature of that name.
  const project = entries.find(({ agent }) => agent.id === agentId)?.project?.projectKey;
  const last = entries
    .filter((entry) => project && entry.project?.projectKey === project)
    .map(({ agent }) => agent)
    .filter(
      (agent) =>
        agent.id !== agentId &&
        agent.metadata?.[PROGRESS] &&
        readFeature(agent.metadata)?.folder === folder,
    )
    .sort((a, b) => lastTurn(b.metadata).localeCompare(lastTurn(a.metadata)))[0]?.metadata;
  if (!last) return metadata;
  const { ask: _, waits: __, ...progress } = readProgress(last);
  const subagents = [...readSubagents(last), ...readSubagents(metadata)].slice(-KEPT);
  return { ...metadata, [PROGRESS]: progress, [SUBAGENTS]: subagents };
}

export const changeProgress = (
  paseo: Paseo,
  agentId: string,
  next: (before: Progress) => Progress | Promise<Progress>,
) =>
  inTurn(agentId, async () => {
    const ref = paseo.agents.ref(agentId);
    const { metadata: own } = await sessionOf(paseo, agentId);
    const metadata = await inherited(paseo, agentId, own);
    await ref.setMetadata({
      [PROGRESS]: await next(readProgress(metadata)),
      ...(metadata === own ? {} : { [SUBAGENTS]: metadata[SUBAGENTS] as Subagent[] }),
    });
  });

export const changeInbox = (
  paseo: Paseo,
  agentId: string,
  /** With the ids of the questions that wait. */
  next: (before: Item[], waiting: ReadonlySet<string>) => Item[],
) =>
  inTurn(agentId, async () => {
    const ref = paseo.agents.ref(agentId);
    const { metadata } = await sessionOf(paseo, agentId);
    const waiting = new Set(openQuestions(metadata).map(({ id }) => id));
    await ref.setMetadata({ [INBOX]: kept(next(readItems(metadata), waiting), waiting) });
  });

/** The questions of a final reply go to the inbox with it, in one write. */
export const addReply = (paseo: Paseo, agentId: string, reply: FinalReply, asked: Question[]) =>
  inTurn(agentId, async () => {
    const ref = paseo.agents.ref(agentId);
    const { metadata } = await sessionOf(paseo, agentId);
    const from = readTurn(metadata)?.from;
    const waiting = new Set(openQuestions(metadata).map(({ id }) => id));
    // One that this takes the place of takes its questions along.
    const gone = new Set(
      readReplies(metadata).flatMap(({ id, at }) => (isIn(from, at) ? [id] : [])),
    );
    const items = readItems(metadata);
    const ofGone = (item: Item) => item.kind === "question" && gone.has(item.reply ?? "");
    const again = askedAgain(
      asked,
      items.flatMap((item) => (item.kind === "question" && ofGone(item) ? [item] : [])),
    );
    const others = items
      .filter(({ id }) => !again.some((one) => one.id === id))
      .map((item) => (ofGone(item) ? { ...item, closed: true } : item));
    await ref.setMetadata({
      [INBOX]: kept([...others, ...again], waiting),
      [REPLIES]: withReply(readReplies(metadata), { ...reply, from }, from),
    });
  });

/** Says once a turn is over where the chat shows the reply that the tool gave. */
export const endReply = (paseo: Paseo, agentId: string, turn: Ended) =>
  inTurn(agentId, async () => {
    const ref = paseo.agents.ref(agentId);
    const { metadata } = await sessionOf(paseo, agentId);
    const replies = readReplies(metadata);
    const next = withEnded(replies, turn);
    if (next !== replies) await ref.setMetadata({ [REPLIES]: [...next] });
  });

export const changeDecisions = (
  paseo: Paseo,
  agentId: string,
  next: (before: Decision[]) => Decision[],
) =>
  inTurn(agentId, async () => {
    const ref = paseo.agents.ref(agentId);
    const { metadata } = await sessionOf(paseo, agentId);
    await ref.setMetadata({ [DECISIONS]: next(readDecisions(metadata)) });
  });

/** What the human did on one of their devices. */
export const changeKept = (paseo: Paseo, agentId: string, name: Name, args: readonly unknown[]) =>
  inTurn(agentId, async () => {
    const ref = paseo.agents.ref(agentId);
    const { metadata } = await sessionOf(paseo, agentId);
    const { key, rule } = actOf(name);
    const value = rule(key.read(metadata), ...args);
    await ref.setMetadata({ [key.name]: (key.tidy?.(value, metadata) ?? value) as never });
  });

export const placeComments = (paseo: Paseo, agentId: string, reply: string) =>
  inTurn(agentId, async () => {
    const ref = paseo.agents.ref(agentId);
    const { metadata } = await sessionOf(paseo, agentId);
    const placed = withPlaced(keptComments.read(metadata), reply);
    await ref.setMetadata({ [keptComments.name]: [...placed] });
  });

export const changeTurn = (paseo: Paseo, agentId: string, next: (last: Turn | null) => Turn) =>
  inTurn(agentId, async () => {
    const ref = paseo.agents.ref(agentId);
    const { metadata } = await sessionOf(paseo, agentId);
    await ref.setMetadata({ [TURN]: next(readTurn(metadata)) });
  });

export const changeSubagents = (
  paseo: Paseo,
  agentId: string,
  next: (before: Subagent[], stage: string | undefined) => Subagent[],
) =>
  inTurn(agentId, async () => {
    const ref = paseo.agents.ref(agentId);
    const { metadata } = await sessionOf(paseo, agentId);
    const before = readSubagents(metadata);
    const after = next(before, readProgress(metadata).stage);
    if (after !== before) await ref.setMetadata({ [SUBAGENTS]: after.slice(-KEPT) });
  });
