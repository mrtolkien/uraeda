import type { PluginServerContext } from "@getpaseo/plugin/server";
import { readFile, realpath, stat } from "node:fs/promises";
import { extname, relative, resolve, sep } from "node:path";
import { type Feature, readFeature } from "../shared/feature.ts";
import { readFiles, readPicture, type Role } from "../shared/flow.ts";
import { readProgress } from "../shared/progress.ts";
import { PICTURES } from "./report.ts";
import type { Paseo } from "./store.ts";
import { filesIn } from "./walk.ts";

const LARGEST = 10_000_000;
const isPicture = (path: string) => extname(path).toLowerCase() in PICTURES;

/** Which stage writes a file of a feature's folder. */
const WRITERS: readonly (readonly [RegExp, Role])[] = [
  [/^(proposal\.md$|images\/)/, "proposal"],
  [/^(discovery|clarifications)-\d+\.md$/, "questions"],
  [/^views\.md$/, "views"],
  [/^(spec|spec-review|data-model)\.md$|^contracts\//, "spec"],
  [/^plan(-review)?\.md$/, "plan"],
  [/^rulings\.md$/, "build"],
];
const writerOf = (path: string) =>
  WRITERS.find(([name]) => name.test(path))?.[1] ??
  // A prototype's own code is not something to look at.
  (path.startsWith("mockups/") && isPicture(path) ? "views" : undefined);

const placeOf = (cwd: string, { folder, up = "" }: Feature) => resolve(cwd, up, folder);

async function sessionOf(paseo: Paseo, agentId: string) {
  const ref = paseo.agents.ref(agentId);
  await ref.refresh();
  return { cwd: ref.current()?.cwd ?? "/", metadata: ref.metadata ?? {} };
}

export function answerFiles(server: PluginServerContext) {
  server.handle(readFiles, async ({ agentId }, { paseo }) => {
    const { cwd, metadata } = await sessionOf(paseo, agentId);
    const feature = readFeature(metadata);
    if (!feature) return [];
    const folder = placeOf(cwd, feature);
    const files = await filesIn(folder).catch(() => []);
    const found = await Promise.all(
      files.map(async (file) => {
        const role = writerOf(relative(folder, file));
        return role
          ? [{ path: relative(cwd, file), role, changed: (await stat(file)).mtimeMs }]
          : [];
      }),
    );
    return found.flat().sort((a, b) => b.changed - a.changed || a.path.localeCompare(b.path));
  });

  // Only what the overview lists: a picture of the feature's folder, or one that the agent named.
  server.handle(readPicture, async ({ agentId, path }, { paseo }) => {
    try {
      const { cwd, metadata } = await sessionOf(paseo, agentId);
      const asked = resolve(cwd, path);
      const named = readProgress(metadata).artifacts?.some(
        ({ target }) => resolve(cwd, target) === asked,
      );
      const file = await realpath(asked);
      const feature = readFeature(metadata);
      const listed = feature && file.startsWith((await realpath(placeOf(cwd, feature))) + sep);
      if ((!named && !listed) || !isPicture(file) || (await stat(file)).size > LARGEST) return null;
      const type = PICTURES[extname(file).toLowerCase()];
      return `data:${type};base64,${(await readFile(file)).toString("base64")}`;
    } catch {
      return null;
    }
  });
}
