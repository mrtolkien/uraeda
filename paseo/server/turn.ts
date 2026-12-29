import type { PluginServerContext } from "@getpaseo/plugin/server";
import { nameOf } from "../shared/comment.ts";
import { isOvertaken, readReplies, type Said } from "../shared/final.ts";
import { readProgress } from "../shared/progress.ts";
import {
  lastReply,
  readTurn,
  saidIn,
  withAsk,
  withEnd,
  withStart,
  type Work,
} from "../shared/turn.ts";
import { sessionOf } from "./session.ts";
import { changeTurn, endReply, type Paseo } from "./store.ts";

/** The rows of the last turns, or null when they cannot be read. */
const rowsOf = (paseo: Paseo, agentId: string, turns = 1) =>
  paseo.agents
    .ref(agentId)
    .timeline.refetch({ direction: "tail", limit: turns, wholeTurns: true })
    .then(
      ({ entries }) => entries,
      () => null,
    );
type Rows = Awaited<ReturnType<typeof rowsOf>>;

/** The last thing that the agent said in them. */
function lastSaid(rows: Rows): Said | null {
  const item = rows?.findLast(({ item }) => item.type === "assistant_message")?.item;
  return item?.type === "assistant_message"
    ? { name: nameOf(item.messageId, item.text), text: item.text }
    : null;
}

/** That of the turn before, or nothing when it cannot be read. */
async function saidBefore(paseo: Paseo, agentId: string, from: string) {
  const rows = await rowsOf(paseo, agentId, 2);
  const earlier = rows?.filter(({ timestamp }) => Date.parse(timestamp) < Date.parse(from));
  return earlier ? { before: lastSaid(earlier) } : {};
}

async function workOf(paseo: Paseo, agentId: string, rows: Rows): Promise<Work> {
  const { metadata, running } = await sessionOf(paseo, agentId);
  const { waits: said } = readProgress(metadata);
  if (!said || saidIn(readTurn(metadata)?.from ?? "", said))
    return { running, ...(said ? { said } : {}) };
  // A job that ends starts a turn without a message. One that cannot be read shows the session.
  const asked = rows?.some(({ item }) => item.type === "user_message") ?? true;
  return { running, said, asked };
}

/** Says on each session when its last turn started and ended, and what it asks for, with or without an app open. */
export function recordTurns(server: PluginServerContext) {
  server.addHook("agent.turn.before", async ({ agent }, { paseo }) => {
    if (agent.background) return;
    const from = new Date().toISOString();
    await changeTurn(paseo, agent.id, (last) => withStart(last, from));
  });
  server.addHook("agent.turn.after", async ({ agent }, { paseo }) => {
    if (agent.background) return;
    const at = new Date().toISOString();
    // Read first: a message that waited can start the next turn meanwhile.
    const { metadata } = await sessionOf(paseo, agent.id);
    const { from } = readTurn(metadata) ?? {};
    const rows = await rowsOf(paseo, agent.id);
    const work = await workOf(paseo, agent.id, rows);
    const reply = lastReply(rows ?? []);
    const earlier =
      from && isOvertaken(readReplies(metadata), from)
        ? await saidBefore(paseo, agent.id, from)
        : {};
    await endReply(paseo, agent.id, { from, to: at, last: lastSaid(rows), ...earlier });
    await changeTurn(paseo, agent.id, (last) => withEnd(last, at, work, reply));
  });
  server.addHook("agent.permission.before", async ({ agent, request }, { paseo }) => {
    if (agent.background) return;
    const at = new Date().toISOString();
    await changeTurn(paseo, agent.id, (last) => withAsk(last, request.id, true, at));
  });
  server.addHook("agent.permission.after", async ({ agent, requestId }, { paseo }) => {
    if (agent.background) return;
    const at = new Date().toISOString();
    await changeTurn(paseo, agent.id, (last) => withAsk(last, requestId, false, at));
  });
}
