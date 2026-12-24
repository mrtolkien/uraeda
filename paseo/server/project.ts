import type { PluginServerContext } from "@getpaseo/plugin/server";
import { findIcons, pullMain, readMain, setIcon } from "../shared/project.ts";
import { pull, stateOfMain, wordsOf } from "./git.ts";
import { giveIcon, iconsOf } from "./icon.ts";
import type { Paseo } from "./store.ts";

/** Only a folder that Paseo has as a project: the page names it, and never gives a path. */
async function rootOf(paseo: Paseo, projectId: string): Promise<string> {
  const { projects } = await paseo.projects.list();
  const project = projects.find((one) => one.projectId === projectId);
  if (!project) throw new Error("Paseo does not have this project any more.");
  return project.projectRootPath;
}

/** What the project's page shows and does. */
export function answerProjects(server: PluginServerContext) {
  const pulls = new Map<string, Promise<string>>();

  server.handle(readMain, async ({ projectId, ask }, { paseo }) =>
    stateOfMain(await rootOf(paseo, projectId), ask).catch(() => null),
  );

  // A second press, or another device, waits for the pull that runs.
  server.handle(pullMain, async ({ projectId }, { paseo }) => {
    const root = await rootOf(paseo, projectId);
    const running = pulls.get(root) ?? pull(root).then(() => "", wordsOf);
    pulls.set(root, running);
    const refused = await running;
    if (pulls.get(root) === running) pulls.delete(root);
    return { state: await stateOfMain(root, false), ...(refused ? { refused } : {}) };
  });

  server.handle(findIcons, async ({ projectId }, { paseo }) =>
    iconsOf(await rootOf(paseo, projectId)),
  );

  server.handle(setIcon, async ({ projectId, data }) => {
    const refused = await giveIcon(projectId, data).then(() => "", wordsOf);
    return refused ? { refused } : {};
  });
}
