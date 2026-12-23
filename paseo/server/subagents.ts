import type { PluginServerContext } from "@getpaseo/plugin/server";
import { open, stat } from "node:fs/promises";
import { readSubagents, type Subagent } from "../shared/flow.ts";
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
const LAUNCHED = /Async agent launched/;
const LOG = /output_file: (\/[^\s"\\]+\.output)/;
const CLAUDE = new Set(["Agent", "Task"]);

/** What an event of the chat says of a subagent, or null when it says nothing of one. */
function newsOf({
  type,
  name,
  callId: id,
  status,
  detail,
}: Call): (Partial<Subagent> & { id: string }) | null {
  if (type !== "tool_call" || !detail || !id) return null;
  const card = detail.type === "sub_agent";
  if (!card && !(detail.type === "unknown" && name && CLAUDE.has(name))) return null;
  const { description } = (detail.input ?? detail) as { description?: unknown };
  const task = typeof description === "string" ? description : detail.subAgentType;
  const news = { id, ...(task ? { task } : {}) };
  if (status === "failed" || status === "canceled") return { ...news, state: "failed" };
  if (status !== "completed") return card ? { ...news, state: "working" } : null;
  const answer = card ? "" : JSON.stringify(detail.output ?? "");
  if (!LAUNCHED.test(answer)) return { ...news, state: "done" };
  const log = LOG.exec(answer)?.[1];
  return { ...news, ...(log ? { state: "working", log } : { state: "apart" }) };
}

function withNews(
  before: Subagent[],
  { id, ...news }: Partial<Subagent> & { id: string },
  at: string,
  stage?: string,
): Subagent[] {
  const last = before.find((one) => one.id === id);
  const over = news.state === "done" || news.state === "failed";
  if (!last) {
    const started = {
      id,
      task: "Subagent",
      state: "working" as const,
      ...(stage ? { stage } : {}),
      at,
    };
    return [...before, { ...started, ...news, ...(over ? { to: at } : {}) }];
  }
  if (last.state !== "working") return before;
  // The card of one that was started in the background is completed as soon as it is started.
  if (last.log) return before;
  const same = (Object.keys(news) as (keyof typeof news)[]).every((key) => news[key] === last[key]);
  if (same) return before;
  return before.map((one) =>
    one === last ? { ...one, ...news, ...(over ? { to: at } : {}) } : one,
  );
}

const TAIL = 256_000;
const ENDS = new Set(["end_turn", "stop_sequence", "max_tokens", "refusal"]);

/** When a subagent gave its answer, from the end of its log. Nothing else of the log is used. */
async function endOf(log: string): Promise<string | null> {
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
        if (type === "assistant") return ENDS.has(message?.stop_reason) ? timestamp : null;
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

/** Records each subagent of a session with the stage that it was started in. */
export function recordSubagents(server: PluginServerContext) {
  const followed = new Map<string, () => void>();
  /** The logs of those that run in the background, with the session of each and its last change. */
  const logs = new Map<string, { paseo: Paseo; agentId: string; id: string; changed: number }>();
  const report = (error: unknown) => console.error("A subagent was not recorded", error);

  const look = async () => {
    for (const [log, watched] of logs) {
      const changed = await stat(log).then(
        ({ mtimeMs }) => mtimeMs,
        () => 0,
      );
      if (changed === watched.changed) continue;
      watched.changed = changed;
      const to = changed ? await endOf(log).catch(() => null) : null;
      if (!to) continue;
      logs.delete(log);
      await changeSubagents(watched.paseo, watched.agentId, (before) =>
        before.map((one) =>
          one.id === watched.id && one.state === "working" ? { ...one, state: "done", to } : one,
        ),
      );
    }
  };
  const timer = setInterval(() => void look().catch(report), EVERY);

  const follow = (paseo: Paseo, agentId: string) => {
    if (followed.has(agentId)) return;
    const stop = paseo.agents.ref(agentId).timeline.subscribe(({ event }) => {
      const news = event.type === "timeline" ? newsOf(event.item as Call) : null;
      if (!news) return;
      const at = new Date().toISOString();
      if (news.log) logs.set(news.log, { paseo, agentId, id: news.id, changed: 0 });
      changeSubagents(paseo, agentId, (before, stage) => withNews(before, news, at, stage)).catch(
        report,
      );
    });
    followed.set(agentId, () => void stop());
  };
  const leave = (agentId: string) => {
    followed.get(agentId)?.();
    followed.delete(agentId);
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
    follow(paseo, agent.id);
    await child(paseo, agent, "working");
  });
  server.addHook("agent.turn.after", async ({ agent, outcome }, { paseo }) => {
    if (agent.background) return;
    await child(paseo, agent, outcome.kind === "failed" ? "failed" : "done");
    if (!agent.workspaceId) return;
    const status = (await paseo.workspaces.ref(agent.workspaceId).refresh())?.status;
    if (status === "running" || status === "waiting") return;
    // Nothing runs in the workspace any more: the subagents that did not say so are over too.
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
      for (const { agent } of entries) {
        if (agent.status === "running") follow(paseo, agent.id);
        for (const { id, state, log } of readSubagents(agent.metadata ?? {}))
          if (log && state === "working")
            logs.set(log, { paseo, agentId: agent.id, id, changed: 0 });
      }
    })
    .catch(report);
  return () => {
    clearInterval(timer);
    for (const agentId of [...followed.keys()]) leave(agentId);
  };
}
