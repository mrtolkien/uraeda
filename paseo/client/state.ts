import type { PluginAgentSnapshot } from "@getpaseo/plugin";
import { readSubagents } from "../shared/flow.ts";
import { keptComments, waiting } from "../shared/comment.ts";
import { newMessages, openQuestions, readItems, readRead } from "../shared/inbox.ts";
import { readProgress } from "../shared/progress.ts";
import { readTurn } from "../shared/turn.ts";

export type State = "needs" | "ready" | "working" | "failed" | "quiet";
export const WORDS: Record<State, string> = {
  needs: "Needs you",
  ready: "Ready",
  working: "Working",
  failed: "Stopped",
  quiet: "Quiet",
};
/** Paseo's own helpers and the subagents have no row. */
export const isShown = (agent: PluginAgentSnapshot) => !agent.background && !agent.parentAgent;

/** When its last turn ended, or began when it runs. */
export function sinceOf(agent: PluginAgentSnapshot): string {
  const turn = readTurn(agent.metadata);
  return turn ? (turn.to ?? turn.from) : agent.lastActivityAt;
}

/** What waits for the user comes first, then what still moves, then what is done with. */
const ORDER: readonly State[] = ["needs", "failed", "ready", "working", "quiet"];
export const rankOf = (state: State) => ORDER.indexOf(state);

/** What a session's workspace says, which the session's own snapshot leaves out. */
export interface Around {
  /** It waits for a permission. */
  asks: boolean;
  /** When the workspace came in its state. */
  since: string | null;
}

/**
 * Its turn ended only to wait for a job of its own. Paseo gives the number of commands left running
 * alone, and a preview's server looks the same as a build there: so the session says which it is.
 */
function waitsForJob({ metadata, backgroundWork }: PluginAgentSnapshot): boolean {
  const { waits, left = 0 } = readTurn(metadata) ?? {};
  const isOpen = ({ state }: { state: string }) => state === "working" || state === "apart";
  return Boolean(waits) && (backgroundWork.count > left || readSubagents(metadata).some(isOpen));
}

/** Its turn runs, or a job of its own does. A command left running for the human does not count. */
export const runs = (agent: PluginAgentSnapshot) =>
  agent.status === "running" || agent.status === "initializing" || waitsForJob(agent);

/** The plugin saw its question for a permission, and no answer to it. */
export const asksHere = (agent: PluginAgentSnapshot) =>
  agent.status === "running" && Boolean(readTurn(agent.metadata)?.asks?.length);

/** One rule for every surface; the first that holds wins. */
export function stateOf(agent: PluginAgentSnapshot, asks: boolean): State {
  if (asks && agent.status === "running") return "needs";
  if (agent.status === "error" || agent.attentionReason === "error") return "failed";
  // Asked during a turn too: the agent goes on with what does not depend on the answer.
  if (openQuestions(agent.metadata).length) return "needs";
  // A message during a turn waits to be read, as a finished session does.
  if (newMessages(agent.metadata).length) return "ready";
  if (runs(agent)) return "working";
  return agent.requiresAttention ? "ready" : "quiet";
}

/** When each thing that waits for the user came. */
const timesOf = (agent: PluginAgentSnapshot, { asks, since }: Around) =>
  [
    ...openQuestions(agent.metadata).map((question) => question.at),
    ...newMessages(agent.metadata).map((message) => message.at),
    // Paseo clears its own mark only when the chat is seen, and a session can open on its overview.
    // The end of a turn that only waits for a job is not for the user.
    ...(asks || (agent.requiresAttention && stateOf(agent, asks) !== "working")
      ? [since ?? readTurn(agent.metadata)?.to ?? agent.updatedAt]
      : []),
  ].map((time) => Date.parse(time));

/**
 * When it last came back to the user: the end of its turn, or what it sent or asked in a later one.
 * What they read or answered counts too, so that no act of theirs changes it.
 */
export function backAt(agent: PluginAgentSnapshot, { asks, since }: Around): string {
  const turn = readTurn(agent.metadata);
  const times = [
    // Paseo's own times also move when the plugin writes on the session, as a read does.
    turn?.to ?? turn?.from ?? agent.createdAt,
    ...readItems(agent.metadata).map(({ at }) => at),
    ...(asks && since ? [since] : []),
  ];
  return times.reduce((last, time) => (Date.parse(time) > Date.parse(last) ? time : last));
}

/** Something waits for the user, and they did not open the session since. */
export function unchecked(agent: PluginAgentSnapshot, around: Around): boolean {
  const { checked } = readRead(agent.metadata);
  return timesOf(agent, around).some((time) => !checked || time > Date.parse(checked));
}

/** Now, for all that waits: the clock of a device can be behind the host's. */
export const checkedAt = (agent: PluginAgentSnapshot, around: Around, now: number) =>
  new Date(Math.max(now, ...timesOf(agent, around))).toISOString();

export interface Lines {
  state: State;
  title: string;
  /** Empty when there is nothing to say: the dot shows the state already. */
  now: string;
  /** False while the agent said nothing yet, so the words are Paseo's. */
  said: boolean;
  done: number;
  total: number;
}

/** A question whose answer is in the message box: the agent does not have it yet. */
export const NOT_SENT = "Answered, not sent";

/** The first question that has no answer yet, sent or not. */
function asked({ metadata }: PluginAgentSnapshot) {
  const placed = waiting(keptComments.read(metadata)).map(({ question }) => question);
  const questions = openQuestions(metadata);
  const next = questions.find(({ id }) => !placed.includes(id));
  return next?.question ?? (questions.length ? NOT_SENT : undefined);
}

export function linesOf(agent: PluginAgentSnapshot, asks: boolean): Lines {
  const state = stateOf(agent, asks);
  const { title, now, tasks = [], done = 0 } = readProgress(agent.metadata);
  const news = {
    needs: asks ? "Asks for your permission" : asked(agent),
    ready: newMessages(agent.metadata)[0]?.about ?? now,
    working: now,
    failed: "Stopped with an error",
    quiet: now,
  };
  return {
    state,
    title: title ?? agent.title ?? "New session",
    now: news[state] ?? "",
    said: Boolean(title),
    done,
    total: tasks.length,
  };
}

export function age(since: string, now: number): string {
  const minutes = Math.floor((now - Date.parse(since)) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}h`;
  return `${Math.floor(minutes / 60 / 24)}d`;
}
