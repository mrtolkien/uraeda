import type { AgentToolContext } from "@getpaseo/plugin/server";
import { actOf, type Name } from "../shared/acts.ts";
import { type End, toNow, withEnds } from "../shared/asked.ts";
import { keptComments, withPlaced } from "../shared/comment.ts";
import { readFeature } from "../shared/feature.ts";
import { readSubagents, type Subagent, SUBAGENTS } from "../shared/flow.ts";
import {
  type Decision,
  DECISIONS,
  INBOX,
  type Item,
  kept,
  openQuestions,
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
  const { ask: _, waits: __, waitFor: ___, ...progress } = readProgress(last);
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

/** A turn is over: its end, and what its reply asks, are there in one write. */
export const endTurn = (
  paseo: Paseo,
  agentId: string,
  ends: readonly End[],
  next: (last: Turn | null, metadata: Metadata) => Turn,
) =>
  inTurn(agentId, async () => {
    const ref = paseo.agents.ref(agentId);
    const { metadata } = await sessionOf(paseo, agentId);
    const noted = { ...withEnds(metadata, ends), [TURN]: next(readTurn(metadata), metadata) };
    await ref.setMetadata(noted as never);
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
    const value = rule(key.read(metadata), ...toNow(metadata, name, args));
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
