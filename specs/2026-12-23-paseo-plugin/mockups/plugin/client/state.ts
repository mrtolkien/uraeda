import type { PluginAgentSnapshot } from "@getpaseo/plugin";
import { readMessages } from "../shared/messages";
import { readProgress } from "../shared/progress";

export type State = "needs" | "ready" | "working" | "failed" | "quiet";
export const WORDS: Record<State, string> = {
  needs: "Needs you",
  ready: "Ready",
  working: "Working",
  failed: "Stopped",
  quiet: "Quiet",
};

/**
 * One rule for every surface; the first that holds wins. A long command is never "needs you".
 * An agent's own snapshot leaves out a permission that waits: only its workspace's says it.
 */
export function stateOf(agent: PluginAgentSnapshot, asks: boolean): State {
  if (asks && agent.status === "running") return "needs";
  if (agent.status === "error" || agent.attentionReason === "error") return "failed";
  // Asked during a turn too: the agent goes on with what does not depend on the answer.
  if (readProgress(agent.metadata).ask) return "needs";
  if (agent.status === "running" || agent.status === "initializing") return "working";
  if (agent.backgroundWork.count > 0) return "working";
  return agent.requiresAttention ? "ready" : "quiet";
}

/** What the agent said during its turn, and the user has not seen. */
export const unseenOf = (agent: PluginAgentSnapshot): string | null =>
  readMessages(agent.metadata).findLast((message) => !message.seen)?.about ?? null;

export interface Lines {
  state: State;
  unseen: string | null;
  title: string;
  now: string;
  /** False while the agent said nothing yet, so the words are Paseo's. */
  said: boolean;
  fraction: string | null;
  done: number;
  total: number;
}

export function linesOf(agent: PluginAgentSnapshot, asks: boolean): Lines {
  const state = stateOf(agent, asks);
  const { title, now, ask, done = 0, total = 0 } = readProgress(agent.metadata);
  const waiting = asks && agent.status === "running" ? "Asks for your permission" : ask?.question;
  const rest = {
    needs: "Waits for you",
    ready: "Finished",
    working: "Working",
    failed: "Stopped with an error",
    quiet: "No news",
  };
  return {
    state,
    unseen: state === "working" ? unseenOf(agent) : null,
    title: title ?? agent.title ?? "New session",
    now: (state === "needs" ? waiting : state === "failed" ? undefined : now) ?? rest[state],
    said: Boolean(title),
    // A finished list says it in words.
    fraction: total > 0 && done < total ? `${done}/${total}` : null,
    done,
    total,
  };
}

export function age(since: string, now: number): string {
  const minutes = Math.floor((now - Date.parse(since)) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}h`;
  return `${Math.floor(minutes / 60 / 24)}d`;
}
