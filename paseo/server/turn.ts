import type { PluginServerContext } from "@getpaseo/plugin/server";
import { type End, endsOf } from "../shared/asked.ts";
import { openQuestions } from "../shared/inbox.ts";
import { readProgress } from "../shared/progress.ts";
import {
  lastSaid,
  readTurn,
  saidIn,
  withAsk,
  withEnd,
  withStart,
  type Work,
} from "../shared/turn.ts";
import { sessionOf } from "./session.ts";
import { changeTurn, endTurn, type Paseo } from "./store.ts";

/** Enough to reach the end of a turn that the next one overtook. */
const LAST = 40;

/** The last rows, from the start of the turn that the first is of, or null when they cannot be read. */
const rowsOf = (paseo: Paseo, agentId: string, limit: number) =>
  paseo.agents
    .ref(agentId)
    .timeline.refetch({ direction: "tail", limit, wholeTurns: true })
    .then(
      ({ entries }) => entries,
      () => null,
    );
type Rows = Awaited<ReturnType<typeof rowsOf>>;

/** How this turn ended. Paseo says of each row which turn it is of, but not for every agent. */
function endsIn(rows: NonNullable<Rows>, turnId: string | null | undefined, isCut: boolean): End[] {
  const own = turnId ? rows.filter((row) => row.turnId === turnId) : [];
  const ends = own.length ? endsOf(own).slice(-1) : endsOf(rows).slice(-2);
  const last = ends.length - 1;
  return ends.map((end, at) => (isCut || at < last ? { ...end, isCut: true } : end));
}

/** The rows up to the end of this turn: the next one can have spoken already. */
function upTo(rows: NonNullable<Rows>, turnId: string | null | undefined) {
  const end = turnId ? rows.findLastIndex((row) => row.turnId === turnId) : -1;
  return end < 0 ? rows : rows.slice(0, end + 1);
}

const startIn = (rows: NonNullable<Rows>, turnId: string) =>
  rows.find((row) => row.turnId === turnId)?.timestamp;

async function workOf(paseo: Paseo, agentId: string, rows: Rows | undefined): Promise<Work> {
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
  server.addHook("agent.turn.after", async ({ agent, turnId, outcome }, { paseo }) => {
    if (agent.background) return;
    const at = new Date().toISOString();
    // A message that waited can start the next turn meanwhile, and that one is then the last.
    const [rows, more] = await Promise.all(
      [1, LAST].map((limit) => rowsOf(paseo, agent.id, limit)),
    );
    const work = await workOf(paseo, agent.id, rows);
    const ends = endsIn(more ?? [], turnId, outcome.kind !== "completed");
    await endTurn(paseo, agent.id, ends, (last, metadata) => {
      // The next turn can have started already, and the noted start is then its own.
      const starts = [last?.from ?? at, turnId ? startIn(more ?? [], turnId) : undefined];
      const isNew = ({ at: when }: { at: string }) =>
        starts.some((from) => from !== undefined && saidIn(from, when));
      const said = lastSaid(upTo(more ?? [], turnId), last, openQuestions(metadata).some(isNew));
      return withEnd(last, at, work, said);
    });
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
