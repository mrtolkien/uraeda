import type { PluginServerContext } from "@getpaseo/plugin/server";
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

/** The rows of the turn that just ended, or null when they cannot be read. */
const rowsOf = (paseo: Paseo, agentId: string) =>
  paseo.agents
    .ref(agentId)
    .timeline.refetch({ direction: "tail", limit: 1, wholeTurns: true })
    .then(
      ({ entries }) => entries,
      () => null,
    );
type Rows = Awaited<ReturnType<typeof rowsOf>>;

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
    const rows = await rowsOf(paseo, agent.id);
    const work = await workOf(paseo, agent.id, rows);
    const reply = lastReply(rows ?? []);
    const said = rows?.findLast(({ item }) => item.type === "assistant_message")?.item;
    if (said?.type === "assistant_message") await endReply(paseo, agent.id, said.text);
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
