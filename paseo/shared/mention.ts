import { defineAttachmentSource, defineRpc, type RpcOutput } from "@getpaseo/plugin";
import { z } from "zod";

const searchWorkspaces = defineRpc({
  name: "workspaces.search",
  input: z.object({ query: z.string() }),
  output: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        identifier: z.string(),
        title: z.string(),
        subtitle: z.string().optional(),
        url: z.string().url(),
        text: z.string(),
        resourceType: z.string(),
      }),
    ),
  }),
});
export type Item = RpcOutput<typeof searchWorkspaces>["items"][number];

/** What goes with a `[[Title]]` of the message: the words name a workspace, and this says which one. */
export const mentions = defineAttachmentSource({
  id: "workspace",
  title: "Workspace",
  icon: "PanelsTopLeft",
  pickerTitle: "Mention a workspace",
  searchPlaceholder: "Search by title, project or branch",
  search: searchWorkspaces,
});

/** A workspace to name, through its session. One with no session has no agent. */
export interface Target {
  title: string;
  workspaceId: string;
  agentId: string | null;
  project: string | null;
  branch: string | null;
  path: string;
  /** Paseo's own word, which the agent's tools use too. */
  status: string;
  settled: boolean;
  createdAt: string;
}
export const idOf = ({ agentId, workspaceId }: Target) => agentId ?? workspaceId;

/** The longest title that is written in a message. */
const LONGEST = 60;

/** A title as it stands between the brackets, which it cannot hold itself. */
function plainTitle(title: string): string {
  const line = title.replace(/\[/g, "(").replace(/\]/g, ")").replace(/\s+/g, " ").trim();
  return line.length > LONGEST ? `${line.slice(0, LONGEST - 1).trimEnd()}…` : line || "Untitled";
}

/**
 * The words that name each workspace, never the same for two of them. `taken` are the words that
 * the message has already, and whose they are.
 */
export function labelled<T extends Target>(
  targets: readonly T[],
  taken: ReadonlyMap<string, string> = new Map(),
): (T & { label: string })[] {
  const many = new Map<string, number>();
  for (const { title } of targets)
    many.set(plainTitle(title), (many.get(plainTitle(title)) ?? 0) + 1);
  const used = new Map(taken);
  const free = (label: string, id: string) => (used.get(label) ?? id) === id;
  // The oldest keeps the plainest words, so that they stay the same when another one starts.
  const labels = new Map<T, string>();
  const byAge = [...targets].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const target of byAge) {
    const id = idOf(target);
    const own = [...taken].find(([, one]) => one === id)?.[0];
    const title = plainTitle(target.title);
    const place = target.project ? `${title} (${plainTitle(target.project)})` : title;
    let label = own ?? ((many.get(title) ?? 0) > 1 ? place : title);
    for (let next = 2; !free(label, id); next++) label = `${place} ${next}`;
    used.set(label, id);
    labels.set(target, label);
  }
  return targets.map((target) => ({ ...target, label: labels.get(target) ?? "" }));
}

const marked = (label: string) => `[[${label}]]`;
const attribute = (words: string) =>
  words
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\s+/g, " ");

/** What the agent reads of a workspace that the message names. */
export function textOf(target: Target & { label: string }): string {
  const { title, workspaceId, agentId, project, branch, path, status, settled } = target;
  const says = Object.entries({
    name: title,
    id: workspaceId,
    agent: agentId,
    project,
    branch,
    path,
    status,
    settled: settled ? "true" : null,
  }).flatMap(([name, value]) => (value ? [`${name}="${attribute(value)}"`] : []));
  return `${marked(target.label)} in the user's message is this workspace of Paseo, as it was when they wrote. Paseo's tools take its id, and the id of its agent.

<workspace ${says.join(" ")} />`;
}

export const itemOf = (target: Target & { label: string }, hostId: string): Item => ({
  id: idOf(target),
  identifier: "",
  title: target.label,
  subtitle: target.project ?? "",
  url: `paseo://h/${encodeURIComponent(hostId)}/workspace/${encodeURIComponent(target.workspaceId)}`,
  text: textOf(target),
  resourceType: "workspace",
});

/** The workspaces that have all of the words, in their order. A title counts before the rest. */
export function matching<T extends Target>(targets: readonly T[], query: string): T[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const has = (text: string) => words.every((word) => text.toLowerCase().includes(word));
  const byTitle = targets.filter(({ title }) => has(title));
  const others = targets.filter(
    ({ title, project, branch }) => !has(title) && has(`${title} ${project ?? ""} ${branch ?? ""}`),
  );
  return [...byTitle, ...others];
}
