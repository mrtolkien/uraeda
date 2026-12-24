import type { getPaseoClient } from "@getpaseo/plugin/client";

/**
 * The pull request of each workspace, as Paseo's host has it: the host asks GitHub for its own
 * badge, so the plugin listens to what it sends, and asks nothing of its own.
 */

type Api = Pick<ReturnType<typeof getPaseoClient>, "workspaces">;
type Workspace = Awaited<ReturnType<Api["workspaces"]["list"]>>["entries"][number];

/** What keeps it from being merged, or null. */
export type Trouble = "conflict" | "checks" | null;
export interface Pull {
  number: number;
  url: string;
  trouble: Trouble;
}

/** Paseo's largest page. */
const PAGE = 200;

/** Only an open one waits for someone: the mark goes away with the merge. */
export function pullOf({ githubRuntime }: Pick<Workspace, "githubRuntime">): Pull | null {
  const pull = githubRuntime?.pullRequest;
  if (!pull?.number || pull.isMerged || pull.state !== "open") return null;
  const { number, url, mergeable, checksStatus } = pull;
  // A conflict comes first: nothing else can be done until it is gone.
  const trouble =
    mergeable === "CONFLICTING" ? "conflict" : checksStatus === "failure" ? "checks" : null;
  return { number, url, trouble };
}

const TROUBLES = { conflict: "it conflicts with its base branch", checks: "a check failed" };

/** For a screen reader, which sees neither the icon nor its colour. */
export const wordsOfPull = ({ number, trouble }: Pull) =>
  `Pull request ${number}${trouble ? `: ${TROUBLES[trouble]}` : ""}`;

/** By host, then by workspace. */
const kept = new Map<string, Map<string, Pull>>();
const listeners = new Set<() => void>();

export const listenPulls = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** The same object until something of it changes, so that a row is drawn again only then. */
export const pullAt = (host: string, workspaceId: string): Pull | null =>
  kept.get(host)?.get(workspaceId) ?? null;

const same = (one: Pull | null, other: Pull | null) =>
  one === other || JSON.stringify(one) === JSON.stringify(other);

/** True when what is shown changed. */
function note(pulls: Map<string, Pull>, workspace: Workspace): boolean {
  const next = pullOf(workspace);
  if (same(pulls.get(workspace.id) ?? null, next)) return false;
  if (next) pulls.set(workspace.id, next);
  else pulls.delete(workspace.id);
  return true;
}

const tell = () => listeners.forEach((listener) => listener());

/** The workspaces after the first page. Their later changes come as the others' do. */
async function readRest(api: Api, pulls: Map<string, Pull>, cursor: string | null) {
  while (cursor) {
    const { entries, pageInfo } = await api.workspaces.list({ page: { limit: PAGE, cursor } });
    const changed = entries.map((workspace) => note(pulls, workspace));
    if (changed.includes(true)) tell();
    cursor = pageInfo.hasMore ? pageInfo.nextCursor : null;
  }
}

/** Follows a host's workspaces from its first use on, for as long as the plugin runs. */
export function watchPulls(host: string, connect: () => Api) {
  if (kept.has(host)) return;
  const pulls = new Map<string, Pull>();
  kept.set(host, pulls);
  const listen = async () => {
    const api = connect();
    const { subscription } = await api.workspaces.list({ subscribe: {}, page: { limit: PAGE } });
    // It gives the list again each time the host is back.
    subscription.subscribe({
      snapshot: ({ entries, pageInfo }) => {
        pulls.clear();
        for (const workspace of entries) note(pulls, workspace);
        tell();
        if (pageInfo.hasMore) void readRest(api, pulls, pageInfo.nextCursor).catch(() => {});
      },
      update: (message) => {
        if (message.type !== "workspace_update") return;
        const { payload } = message;
        const changed =
          payload.kind === "upsert" ? note(pulls, payload.workspace) : pulls.delete(payload.id);
        if (changed) tell();
      },
    });
  };
  // The host went away meanwhile: the next row that asks tries again.
  void listen().catch((error: unknown) => {
    kept.delete(host);
    console.error("The pull requests cannot be read", error);
  });
}
