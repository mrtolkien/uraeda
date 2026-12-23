import type {
  AgentToolContext,
  PluginHookAgent,
  PluginServerContext,
} from "@getpaseo/plugin/server";
import { execCommand } from "@getpaseo/plugin/server";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { FEATURE, readFeature } from "../shared/feature.ts";

/** The folder of `specs/` that has the name of the checked out branch. */
async function folderOf(cwd: string): Promise<string | null> {
  try {
    const git = async (...args: string[]) =>
      (await execCommand("git", ["-C", cwd, ...args])).stdout.trim();
    const root = await git("rev-parse", "--show-toplevel");
    const branch = await git("branch", "--show-current");
    if (!branch) return null;
    for (const folder of [`specs/${branch}`, `specs/changes/${branch.replace(/^change\//, "")}`]) {
      const found = await stat(join(root, folder)).catch(() => null);
      if (found?.isDirectory()) return folder;
    }
  } catch {
    // Not a git repository: no feature either.
  }
  return null;
}

async function mark(
  { agent }: { agent: PluginHookAgent },
  { paseo }: { paseo: AgentToolContext["paseo"] },
) {
  if (agent.background || agent.parentAgentId) return;
  const folder = await folderOf(agent.cwd);
  if (folder === (readFeature(agent.metadata)?.folder ?? null)) return;
  await paseo.agents.ref(agent.id).setMetadata({ [FEATURE]: folder ? { folder } : null });
}

/** Marks a session as a feature's: before its turns, and after, since a turn can start a feature. */
export function markFeatures(server: PluginServerContext) {
  server.addHook("agent.turn.before", mark);
  server.addHook("agent.turn.after", mark);
}
