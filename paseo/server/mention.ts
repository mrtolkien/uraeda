import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { itemOf, labelled, matching, mentions, type Target } from "../shared/mention.ts";
import { readProgress } from "../shared/progress.ts";
import { isSettled } from "../shared/settled.ts";
import { paseoHome } from "./home.ts";
import type { Paseo } from "./store.ts";

/** The sessions of this host, those that are not settled first, and the latest first. */
async function targetsOf(paseo: Paseo): Promise<Target[]> {
  const [{ entries: agents }, { entries: workspaces }] = await Promise.all([
    paseo.agents.list({ filter: { excludeSubagents: true } }),
    paseo.workspaces.list(),
  ]);
  const places = new Map(workspaces.map((workspace) => [workspace.id, workspace]));
  return agents
    .filter(({ agent }) => !agent.background && agent.workspaceId)
    .map(({ agent }): Target => {
      const { id, workspaceId = "", cwd, status, createdAt, metadata = {} } = agent;
      const place = places.get(workspaceId);
      return {
        title: readProgress(metadata).title ?? agent.title ?? "New session",
        workspaceId,
        agentId: id,
        project: place?.projectDisplayName ?? null,
        branch: place?.gitRuntime?.currentBranch ?? null,
        path: cwd,
        status,
        settled: isSettled({ status, metadata }),
        createdAt,
      };
    })
    .sort(
      (a, b) =>
        Number(a.settled) - Number(b.settled) || Date.parse(b.createdAt) - Date.parse(a.createdAt),
    );
}

/** Paseo's own list of what can be attached has the workspaces too, wherever the plugin has no list. */
export function answerMentions(server: PluginServerContext) {
  server.handle(mentions.search, async ({ query }, { paseo }) => {
    const host = (await readFile(join(paseoHome(), "server-id"), "utf8")).trim();
    const found = matching(labelled(await targetsOf(paseo)), query);
    return { items: found.map((target) => itemOf(target, host)) };
  });
}
