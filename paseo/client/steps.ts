import { useAgent, useRpc } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import {
  readFiles,
  readPicture,
  readSubagents,
  type Role,
  roleOf,
  type Subagent,
} from "../shared/flow.ts";
import type { Progress } from "../shared/progress.ts";
import { lasted } from "./kinds.ts";

/** What a step made, that the user can look at. */
export interface Made {
  target: string;
  name: string;
  kind: "picture" | "file" | "link";
}

export type Mark = "done" | "now" | "next";

export interface Step {
  name: string;
  mark: Mark;
  icon: string;
  /** How long it took, or takes. */
  took: string;
  from?: string;
  /** What came out of it, in the agent's words. */
  said?: string;
  pictures: Made[];
  files: Made[];
  subagents: Subagent[];
}

const ICONS: Record<Role, string> = {
  proposal: "Lightbulb",
  questions: "CircleHelp",
  views: "LayoutTemplate",
  spec: "FileText",
  plan: "ListTodo",
  build: "Hammer",
  check: "ScanEye",
  ship: "GitPullRequest",
};
const ORDER = Object.keys(ICONS);

const PICTURE = /\.(png|jpe?g|gif|webp)$/i;
const isAddress = (target: string) => /^https?:/i.test(target);

/** `discovery-01.md` is "Discovery 1", and a pull request is "Pull request 41". */
function nameOf(target: string): string {
  if (isAddress(target)) {
    const pull = /\/(?:pull|merge_requests)\/(\d+)/.exec(target)?.[1];
    return pull ? `Pull request ${pull}` : target.replace(/^https?:\/\/(www\.)?|\/$/g, "");
  }
  const words = (target.split("/").at(-1) ?? target)
    .replace(/\.\w+$/, "")
    .replace(/[-_]+/g, " ")
    .replace(/ 0*(\d+)$/, " $1");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const madeOf = (target: string, title?: string): Made => ({
  target,
  name: title ?? nameOf(target),
  kind: isAddress(target) ? "link" : PICTURE.test(target) ? "picture" : "file",
});

/** A file goes to the stage that writes it, or to the last one before it when the agent left that one out. */
function stageFor(stages: readonly string[], role: string): string | undefined {
  const rank = ORDER.indexOf(role);
  const rankOf = (stage: string) => ORDER.indexOf(roleOf(stage) ?? "");
  return (
    stages.find((stage) => rankOf(stage) === rank) ??
    stages.findLast((stage) => rankOf(stage) >= 0 && rankOf(stage) < rank) ??
    stages[0]
  );
}

/** The one step of a session that named no stage. */
export const ALONE = "";

/** The steps of a session, each with what it made and who worked on it. Null until the files are known. */
export function useSteps(agentId: string, progress: Progress, now: number): Step[] | null {
  const read = useRpc(readFiles);
  const metadata = useAgent(agentId, (agent) => agent.metadata) ?? {};
  const at = useAgent(agentId, (agent) => `${agent.status} ${agent.lastActivityAt.slice(0, 16)}`);
  const { data: written, isPending } = useQuery({
    queryKey: ["flow", agentId, at, progress.stage],
    queryFn: () => read({ agentId }),
    placeholderData: (last) => last,
  });
  if (isPending) return null;
  const { stage, since = {}, said = {}, artifacts = [] } = progress;
  const stages = progress.stages?.length ? progress.stages : [ALONE];
  const current = stage && stages.includes(stage) ? stage : stages[0]!;
  const place = (name: string | undefined) => (name && stages.includes(name) ? name : current);
  const made = new Map<string, { at: string; made: Made }>();
  for (const { path, role } of written ?? [])
    made.set(path, { at: place(stageFor(stages, role)), made: madeOf(path) });
  // The agent's own words for a file win over its name, and its stage over the usual one.
  for (const { target, title, stage: from } of artifacts.toReversed())
    made.set(target, { at: place(from), made: madeOf(target, title) });
  /** One that was started before the agent named a stage belongs to the first that it then named. */
  const [first] = stages
    .filter((name) => since[name])
    .sort((a, b) => since[a]!.localeCompare(since[b]!));
  const subagents = readSubagents(metadata);
  const index = stage ? stages.indexOf(stage) : stages[0] === ALONE ? 0 : -1;
  return stages.map((name, position) => {
    const mark: Mark = position < index ? "done" : position === index ? "now" : "next";
    const from = since[name];
    const end = stages.slice(position + 1).flatMap((later) => since[later] ?? [])[0];
    const role = roleOf(name);
    const own = [...made.values()].flatMap((one) => (one.at === name ? [one.made] : []));
    return {
      name,
      mark,
      icon: role ? ICONS[role] : "Flag",
      took: from ? lasted(from, mark === "now" || !end ? now : Date.parse(end)) : "",
      ...(from ? { from } : {}),
      ...(said[name] ? { said: said[name] } : {}),
      pictures: own.filter(({ kind }) => kind === "picture"),
      files: own.filter(({ kind }) => kind !== "picture"),
      subagents: subagents.filter((one) => place(one.stage ?? first) === name),
    };
  });
}

/** A picture's `data:` address, once it is read. */
export function usePicture(agentId: string, path: string) {
  const read = useRpc(readPicture);
  return useQuery({
    queryKey: ["flow-picture", agentId, path],
    queryFn: () => read({ agentId, path }),
    staleTime: Infinity,
  }).data;
}
