import type { PluginServerContext } from "@getpaseo/plugin/server";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { readSubagents } from "../shared/flow.ts";
import {
  type AgentRow,
  type AgentState,
  type Phase,
  readRun,
  readRunAgent,
  readRunStep,
  runFiles,
} from "../shared/run.ts";
import { lineSplitter, readPieces } from "./lines.ts";
import { sessionOf } from "./session.ts";
import type { Paseo } from "./store.ts";
import { fileAt, plainError, readTranscript, type Summary, summaryOf } from "./transcript.ts";

/**
 * The agents of a workflow, read when the user opens one, from the files that Claude Code writes.
 * Nothing of them is stored: not on the session, and not on the disk.
 */

/** A run is named by the subagent that the session recorded: never by a path of the caller. */
async function runOf(paseo: Paseo, agentId: string, run: string) {
  const { metadata } = await sessionOf(paseo, agentId);
  const one = readSubagents(metadata).find(({ id }) => id === run);
  const files = runFiles(one?.log);
  return one && files ? { one, ...files } : null;
}
type Found = NonNullable<Awaited<ReturnType<typeof runOf>>>;

/** One agent as the run lists it, before anything of its transcript. */
interface Listed {
  id: string;
  label: string;
  phase?: string | undefined;
  state: AgentState;
  from?: string | undefined;
  to?: string | undefined;
  why?: string | undefined;
}

const text = (value: unknown) => (typeof value === "string" && value ? value : undefined);
/** An agent's id is part of the name of its file. */
const isId = (id: unknown): id is string => typeof id === "string" && /^[\w-]{1,80}$/.test(id);

const RECORD_AT_MOST = 32_000_000;
const GOES_ON = new Set(["pending", "running", "paused"]);

type Progress = Record<string, unknown>[];

/** The record of a run that is over. One that is resumed still has the record of its last run. */
async function recordOf({ record, one }: Found): Promise<Progress | null> {
  const found = await fileAt(record);
  if (!found || found.size > RECORD_AT_MOST) return null;
  try {
    const { status, timestamp, workflowProgress } = JSON.parse(await readFile(record, "utf8"));
    if (!timestamp || Date.parse(timestamp) < Date.parse(one.at) || GOES_ON.has(status))
      return null;
    return Array.isArray(workflowProgress) ? workflowProgress : null;
  } catch {
    return null;
  }
}

/** The agents as the journal has them, in the order that their calls started. Null without one. */
async function journalOf({ folder }: Found) {
  const path = join(folder, "journal.jsonl");
  const found = await fileAt(path);
  if (!found) return null;
  /** By the call of the script that started it, so that one that is run again keeps its place. */
  const agents = new Map<string, Listed>();
  const failed = new Set<string>();
  const take = (line: string) => {
    let entry: Record<string, unknown>;
    try {
      entry = JSON.parse(line);
    } catch {
      return;
    }
    const { type, key, agentId: id, label, phase } = entry ?? {};
    if (!isId(id)) return;
    const call = typeof key === "string" ? key : id;
    if (type === "started") {
      const name = text(label) ?? `Agent ${agents.size + 1}`;
      agents.set(call, { id, label: name, phase: text(phase), state: "working" });
      return;
    }
    if (type !== "result" && type !== "failed") return;
    if (type === "failed") failed.add(id);
    const agent = agents.get(call);
    if (agent?.id === id) agent.state = type === "result" ? "done" : "failed";
  };
  await readPieces(path, 0, found.size, lineSplitter(take));
  return { agents: [...agents.values()], failed };
}

const isoOf = (ms: unknown) => (typeof ms === "number" ? new Date(ms).toISOString() : undefined);

function ofRecord(progress: Progress, failed: ReadonlySet<string>): Listed[] {
  return progress.flatMap((entry, index) => {
    const { type, agentId: id, label, phaseTitle, state, startedAt, durationMs, error } = entry;
    if (type !== "workflow_agent" || !isId(id)) return [];
    // An answer that does not fit is failed in the journal, and done in the record.
    const broke = state === "error" || failed.has(id);
    const ended = typeof startedAt === "number" && typeof durationMs === "number";
    return [
      {
        id,
        label: text(label) ?? `Agent ${index + 1}`,
        phase: text(phaseTitle),
        state: broke ? "failed" : state === "done" ? "done" : "stopped",
        from: isoOf(startedAt),
        to: ended ? isoOf(startedAt + durationMs) : undefined,
        why: typeof error === "string" ? plainError(error) : undefined,
      },
    ];
  });
}

/**
 * The agents of a run: from its record once it is over, and from its journal while it runs. Null
 * when both are gone.
 */
async function agentsOf(found: Found): Promise<Listed[] | null> {
  const over = found.one.state !== "working";
  const [journal, progress] = await Promise.all([journalOf(found), over ? recordOf(found) : null]);
  if (progress) return ofRecord(progress, journal?.failed ?? new Set());
  // One that was just started has no journal yet.
  if (!journal) return over ? null : [];
  if (!over) return journal.agents;
  return journal.agents.map((agent) =>
    agent.state === "working" ? { ...agent, state: "stopped" } : agent,
  );
}

const transcriptOf = ({ folder }: Found, id: string) => join(folder, `agent-${id}.jsonl`);

/** What a row says, with what only the transcript knows: the record has no last step of it. */
function rowOf(agent: Listed, seen: Summary): AgentRow {
  const { id, label, state } = agent;
  const from = agent.from ?? seen.from;
  const to = state === "working" || state === "stopped" ? undefined : (agent.to ?? seen.to);
  const why = state === "failed" ? (agent.why ?? seen.why) : undefined;
  const doing = state === "working" ? seen.doing : undefined;
  return {
    id,
    label,
    state,
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    ...(why ? { why } : {}),
    ...(doing ? { doing } : {}),
  };
}

/** Whether the list needs the transcript of an agent: its record has what is over. */
const needs = ({ state, from, to, why }: Listed) =>
  state === "working" || (state !== "stopped" && (!from || !to)) || (state === "failed" && !why);

const AT_ONCE = 16;

async function rowsOf(found: Found, agents: Listed[]) {
  const rows: (AgentRow & { phase?: string | undefined })[] = [];
  for (let start = 0; start < agents.length; start += AT_ONCE)
    rows.push(
      ...(await Promise.all(
        agents.slice(start, start + AT_ONCE).map(async (agent) => {
          const seen = needs(agent) ? await summaryOf(transcriptOf(found, agent.id)) : {};
          return { ...rowOf(agent, seen), phase: agent.phase };
        }),
      )),
    );
  return rows;
}

/** The agents of each phase, the phases in the order that each was first reached. */
function byPhase(rows: Awaited<ReturnType<typeof rowsOf>>): Phase[] {
  const phases = new Map<string | undefined, AgentRow[]>();
  for (const { phase, ...row } of rows) {
    const known = phases.get(phase);
    if (known) known.push(row);
    else phases.set(phase, [row]);
  }
  return [...phases].map(([title, agents]) => ({ ...(title ? { title } : {}), agents }));
}

/** One agent of a run that the session started, or null. */
async function agentOf(paseo: Paseo, agentId: string, run: string, id: string) {
  const found = await runOf(paseo, agentId, run);
  const agent = found && (await agentsOf(found))?.find((one) => one.id === id);
  return found && agent ? { found, agent, path: transcriptOf(found, agent.id) } : null;
}

export function answerRuns(server: PluginServerContext) {
  server.handle(readRun, async ({ agentId, run }, { paseo }) => {
    const found = await runOf(paseo, agentId, run);
    const agents = found && (await agentsOf(found));
    return found && agents ? { phases: byPhase(await rowsOf(found, agents)) } : null;
  });

  server.handle(readRunAgent, async ({ agentId, run, agent: id, stamp }, { paseo }) => {
    const one = await agentOf(paseo, agentId, run, id);
    if (!one) return null;
    const { agent, path } = one;
    const file = await fileAt(path);
    const now = `${file?.size}:${file?.mtimeMs}:${agent.state}:${agent.to}`;
    if (now === stamp) return { stamp: now, page: null };
    // An agent that was just started, or one that a resumed run answered for, has no file.
    const seen = await readTranscript(path);
    const row = rowOf(agent, seen ?? {});
    const steps = (seen?.steps ?? []).map(({ id: step, kind, words, failed }) => ({
      id: step,
      kind,
      words,
      ...(failed ? { failed } : {}),
    }));
    return {
      stamp: now,
      page: {
        ...row,
        ...(agent.phase ? { phase: agent.phase } : {}),
        prompt: seen?.prompt ?? "",
        earlier: seen?.earlier ?? 0,
        ...(seen?.partly ? { partly: true } : {}),
        steps,
        ...(seen?.answer && agent.state !== "working" ? { answer: seen.answer } : {}),
      },
    };
  });

  server.handle(readRunStep, async ({ agentId, run, agent, step }, { paseo }) => {
    const one = await agentOf(paseo, agentId, run, agent);
    const seen = one && (await readTranscript(one.path));
    const found = seen?.steps.find(({ id }) => id === step);
    if (found?.input === undefined) return null;
    const { input, result } = found;
    return { input, ...(result === undefined ? {} : { result }) };
  });
}
