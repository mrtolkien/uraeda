import type { PluginServerContext } from "@getpaseo/plugin/server";
import { open, readFile, stat } from "node:fs/promises";
import {
  type Run,
  readSubagents,
  type Subagent,
  type SubagentNews,
  withNews,
} from "../shared/flow.ts";
import { followJournal, journalOf, runOfRecord } from "./runs.ts";
import { changeSubagents, heldPaseo, holdPaseo, type Paseo } from "./store.ts";

interface Call {
  type: string;
  name?: string;
  callId?: string;
  status?: string;
  detail?: {
    type: string;
    description?: string;
    subAgentType?: string;
    input?: unknown;
    output?: unknown;
  };
}

/** Claude's own answer to a call that starts a subagent in the background, with the log it writes to. */
const LAUNCHED = /Async agent launched|Workflow launched in/;
const LOG = /output_file: (\/[^\s"\\]+\.output)/;
/** A workflow runs many agents, and is one subagent here. Its record is written once it is over. */
const RUN = /Transcript dir: (\/[^\n"\\]+)\/subagents\/workflows\/(wf_[\w-]+)/;
const RECORD = /\/workflows\/wf_[\w-]+\.json$/;
const SUMMARY = /^Summary: (.+)$/m;
const CLAUDE = new Set(["Agent", "Task", "Workflow"]);

/** The words that a tool answered, which Paseo can give in an object. */
function wordsOf(output: unknown): string {
  const words = (output as { output?: unknown } | null | undefined)?.output ?? output ?? "";
  return typeof words === "string" ? words : JSON.stringify(words);
}

function logOf(answer: string): string | undefined {
  const [, session, run] = RUN.exec(answer) ?? [];
  return run ? `${session}/workflows/${run}.json` : LOG.exec(answer)?.[1];
}

/** What an event of the chat says of a subagent, or null when it says nothing of one. */
function newsOf({ type, name, callId: id, status, detail }: Call): SubagentNews | null {
  if (type !== "tool_call" || !detail || !id) return null;
  const card = detail.type === "sub_agent";
  if (!card && !(detail.type === "unknown" && name && CLAUDE.has(name))) return null;
  const { description } = (detail.input ?? detail) as { description?: unknown };
  const answer = card ? "" : wordsOf(detail.output);
  const about = name === "Workflow" ? (SUMMARY.exec(answer)?.[1] ?? name) : detail.subAgentType;
  const task = typeof description === "string" ? description : about;
  const news = { id, ...(task ? { task } : {}) };
  if (status === "failed" || status === "canceled") return { ...news, state: "failed" };
  if (status !== "completed") return card ? { ...news, state: "working" } : null;
  if (!LAUNCHED.test(answer)) return { ...news, state: "done" };
  const log = logOf(answer);
  return { ...news, ...(log ? { state: "working", log } : { state: "apart" }) };
}

const TAIL = 256_000;
const ENDS = new Set(["end_turn", "stop_sequence", "max_tokens", "refusal"]);
const GOES_ON = new Set(["pending", "running", "paused"]);

/** How a subagent ended, and when, with how its agents did when it is a workflow. */
type End = Required<Pick<Subagent, "state" | "to">> & Pick<Subagent, "run">;

/** The end of a workflow, from its record. One that is resumed still has the record of its last run. */
async function endOfRun(
  record: string,
  since: string,
  failed: ReadonlySet<string>,
): Promise<End | null> {
  const { status, timestamp: to, workflowProgress } = JSON.parse(await readFile(record, "utf8"));
  if (!to || Date.parse(to) < Date.parse(since) || GOES_ON.has(status)) return null;
  const run = runOfRecord(workflowProgress, failed);
  return { state: status === "completed" ? "done" : "failed", to, ...(run ? { run } : {}) };
}

/** When a subagent gave its answer, from the end of its log. Nothing else of the log is used. */
async function endOf(log: string): Promise<End | null> {
  const file = await open(log);
  try {
    const { size } = await file.stat();
    const { buffer, bytesRead } = await file.read({
      buffer: Buffer.alloc(Math.min(size, TAIL)),
      position: Math.max(0, size - TAIL),
    });
    const lines = buffer.toString("utf8", 0, bytesRead).split("\n");
    for (const line of lines.reverse()) {
      try {
        const { type, timestamp, message } = JSON.parse(line);
        if (type === "user") return null;
        if (type === "assistant")
          return ENDS.has(message?.stop_reason) ? { state: "done", to: timestamp } : null;
      } catch {
        // The first line is cut, and the last one can still be written.
      }
    }
    return null;
  } finally {
    await file.close();
  }
}

const EVERY = 4000;

const report = (error: unknown) => console.error("A subagent was not recorded", error);

/** A session, as what follows its subagents needs it. */
interface Owner {
  id: string;
  workspaceId?: string | null | undefined;
}

/** Whether nothing runs in its workspace. Paseo counts the subagents and the workflows there alone. */
async function isStill(paseo: Paseo, { workspaceId }: Owner): Promise<boolean> {
  if (!workspaceId) return false;
  const status = (await paseo.workspaces.ref(workspaceId).refresh())?.status;
  return status !== "running" && status !== "waiting";
}

/** Follows the logs of the subagents that run in the background, and records the end of each. */
function followLogs() {
  interface Watched {
    paseo: Paseo;
    owner: Owner;
    id: string;
    /** When it was started. */
    since: string;
    /** The last change of its log. */
    changed: number;
    /** Of a workflow, and what was last written of it. */
    journal?: ReturnType<typeof followJournal> | undefined;
    run?: string;
  }
  const logs = new Map<string, Watched>();
  /** `again` reads it even when it did not change since the last look. */
  const endIn = async (log: string, watched: Watched, again = false): Promise<End | null> => {
    const changed = await stat(log).then(
      // Only a file: anything else could keep the read waiting.
      (found) => (found.isFile() ? found.mtimeMs : 0),
      () => 0,
    );
    if (changed === watched.changed && !again) return null;
    watched.changed = changed;
    if (!changed) return null;
    const { journal, since } = watched;
    const end = journal ? endOfRun(log, since, journal.failed) : endOf(log);
    return end.catch(() => null);
  };
  /** How far a workflow is, when that changed. */
  const newsOfRun = async (watched: Watched): Promise<Run | null> => {
    const run = await watched.journal?.run();
    const written = run && JSON.stringify(run);
    if (!run || written === watched.run) return null;
    watched.run = written!;
    return run;
  };
  const write = (log: string, { paseo, owner, id }: Watched, news: Partial<Subagent>) =>
    changeSubagents(paseo, owner.id, (before) =>
      before.map((one) => (one.id === id && one.state === "working" ? { ...one, ...news } : one)),
    );
  /** Records what is new of one, and stops following it once it is over. */
  const lookAt = async (log: string, watched: Watched, over: boolean) => {
    const { paseo, owner } = watched;
    const run = await newsOfRun(watched);
    let end = await endIn(log, watched, over);
    // A workflow that is stopped may leave no record, and no turn comes to say that it is over.
    if (!end && watched.journal && (over || (await isStill(paseo, owner).catch(() => false))))
      end = { state: "done", to: new Date().toISOString() };
    if (logs.get(log) !== watched || (!end && !run)) return;
    if (end) logs.delete(log);
    await write(log, watched, { ...(run ? { run } : {}), ...end });
  };
  const look = async () => {
    for (const [log, watched] of logs) await lookAt(log, watched, false);
  };
  const timer = setInterval(() => void look().catch(report), EVERY);
  return {
    add(paseo: Paseo, owner: Owner, id: string, log: string, since: string) {
      const journal = RECORD.test(log) ? followJournal(journalOf(log)) : undefined;
      logs.set(log, { paseo, owner, id, since, changed: 0, journal });
    },
    /** A last look at the workflows of a session where nothing runs any more, before it forgets them. */
    async finish(agentId: string) {
      for (const [log, watched] of logs) {
        if (watched.owner.id !== agentId) continue;
        if (watched.journal) await lookAt(log, watched, true).catch(report);
        if (logs.get(log) === watched) logs.delete(log);
      }
    },
    forget(agentId: string) {
      for (const [log, { owner }] of logs) if (owner.id === agentId) logs.delete(log);
    },
    stop: () => clearInterval(timer),
  };
}

/** Records each subagent of a session with the stage that it was started in. */
export function recordSubagents(server: PluginServerContext) {
  const followed = new Map<string, () => void>();
  const logs = followLogs();
  let stopped = false;
  const follow = (paseo: Paseo, owner: Owner) => {
    const agentId = owner.id;
    if (stopped || followed.has(agentId)) return;
    const stop = paseo.agents.ref(agentId).timeline.subscribe(({ event }) => {
      const news = event.type === "timeline" ? newsOf(event.item as Call) : null;
      if (!news) return;
      const at = new Date().toISOString();
      if (news.log) logs.add(paseo, owner, news.id, news.log, at);
      changeSubagents(paseo, agentId, (before, stage) => withNews(before, news, at, stage)).catch(
        report,
      );
    });
    followed.set(agentId, () => void stop());
  };
  const leave = (agentId: string) => {
    followed.get(agentId)?.();
    followed.delete(agentId);
    logs.forget(agentId);
  };
  /** Paseo's own agents say each of their turns. */
  const child = (
    paseo: Paseo,
    agent: { id: string; title: string | null; parentAgentId: string | null },
    state: Subagent["state"],
  ) => {
    if (!agent.parentAgentId) return Promise.resolve();
    const at = new Date().toISOString();
    return changeSubagents(paseo, agent.parentAgentId, (before, stage) => {
      const last = before.find(({ id }) => id === agent.id);
      const task = agent.title ?? last?.task ?? "Subagent";
      const next = {
        id: agent.id,
        task,
        state,
        own: true,
        ...(state === "working" ? {} : { to: at }),
      };
      if (!last) return [...before, { ...next, ...(stage ? { stage } : {}), at }];
      const { to: _, ...rest } = last;
      return before.map((one) => (one === last ? { ...rest, ...next } : one));
    });
  };

  server.addHook("agent.turn.before", async ({ agent }, { paseo }) => {
    holdPaseo(paseo);
    if (agent.background) return;
    follow(paseo, agent);
    await child(paseo, agent, "working");
  });
  server.addHook("agent.turn.after", async ({ agent, outcome }, { paseo }) => {
    if (agent.background) return;
    await child(paseo, agent, outcome.kind === "failed" ? "failed" : "done");
    if (!(await isStill(paseo, agent))) return;
    // Nothing runs in the workspace any more: the subagents that did not say so are over too.
    await logs.finish(agent.id);
    const to = new Date().toISOString();
    const open = ({ state, own }: Subagent) => !own && (state === "apart" || state === "working");
    await changeSubagents(paseo, agent.id, (before) =>
      before.some(open)
        ? before.map((one) => (open(one) ? { ...one, state: "done", to } : one))
        : before,
    );
  });
  server.addHook("agent.close.after", async ({ agent }) => leave(agent.id));

  // A reload of the plugin does not lose the sessions that run.
  void heldPaseo
    .then(async (paseo) => {
      const { entries } = await paseo.agents.list();
      if (stopped) return;
      for (const { agent } of entries) {
        if (agent.status === "running") follow(paseo, agent);
        for (const { id, state, log, at } of readSubagents(agent.metadata ?? {}))
          if (log && state === "working") logs.add(paseo, agent, id, log, at);
      }
    })
    .catch(report);
  return () => {
    stopped = true;
    logs.stop();
    for (const agentId of [...followed.keys()]) leave(agentId);
  };
}
