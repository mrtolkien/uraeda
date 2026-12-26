import { DONE, FAILED, OPEN, type Run } from "../shared/flow.ts";
import type { AgentRow, AgentState, Kind, Phase } from "../shared/run.ts";
import { lasted } from "./kinds.ts";

/** What the views of a run say: how long, and in which state. */

export const STATE_WORD: Record<AgentState, string> = {
  working: "At work",
  done: "Done",
  failed: "Failed",
  stopped: "Stopped",
};

export const ICON_OF: Record<Kind | "words", string> = {
  shell: "Terminal",
  read: "FileText",
  edit: "Pencil",
  search: "Search",
  web: "Globe",
  agent: "Bot",
  answer: "CircleCheck",
  other: "Wrench",
  words: "MessageSquare",
};

/** How long an agent took, or takes: seconds count, since many end within a minute. */
export function took(
  { state, from, to }: Pick<AgentRow, "state" | "from" | "to">,
  now: number,
): string {
  const end = state === "working" ? now : to ? Date.parse(to) : null;
  if (!from || end === null) return "";
  const seconds = Math.max(1, Math.round((end - Date.parse(from)) / 1000));
  return seconds < 60 ? `${seconds} s` : lasted(from, end);
}

const LETTER = { working: OPEN, done: DONE, failed: FAILED, stopped: OPEN } as const;
/** The most phases that are named at once. */
const PHASES = 3;

/** How far the run is, from its agents, so that the head and the list never disagree. */
export function runOf(phases: readonly Phase[]): Run | null {
  const agents = phases.flatMap((phase) => phase.agents);
  if (!agents.length) return null;
  const busy = phases.filter(({ agents }) => agents.some(({ state }) => state === "working"));
  const names = busy.flatMap(({ title }) => title ?? []).slice(0, PHASES);
  return {
    agents: agents.map(({ state }) => LETTER[state]).join(""),
    ...(names.length ? { phases: names.join(" · ") } : {}),
  };
}

export function countOf(agents: readonly AgentRow[]) {
  const done = agents.filter(({ state }) => state === "done").length;
  const failed = agents.filter(({ state }) => state === "failed").length;
  return {
    words: done === agents.length ? `${done} done` : `${done} of ${agents.length} done`,
    failed: failed ? `${failed} failed` : "",
  };
}
