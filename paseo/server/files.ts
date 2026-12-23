import type { PluginServerContext } from "@getpaseo/plugin/server";
import { readdir, readFile, stat } from "node:fs/promises";
import { basename, extname, join, relative, resolve } from "node:path";
import { readFeature } from "../shared/feature.ts";
import { readFiles, readPicture, type Role } from "../shared/flow.ts";
import { readProgress } from "../shared/progress.ts";
import { PICTURES } from "./report.ts";
import type { Paseo } from "./store.ts";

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
    const folder = resolve(cwd, feature.folder);
    const inside = await readdir(folder, { withFileTypes: true, recursive: true }).catch(() => []);
    const found = await Promise.all(
      inside.map(async (entry) => {
        const file = join(entry.parentPath, entry.name);
        const role = entry.isFile() ? writerOf(relative(folder, file)) : undefined;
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
      const file = resolve(cwd, path);
      const folder = readFeature(metadata)?.folder;
      const named = readProgress(metadata).artifacts?.some(
        ({ target }) => resolve(cwd, target) === file,
      );
      const listed = folder && !relative(resolve(cwd, folder), file).startsWith("..");
      if ((!named && !listed) || !isPicture(file) || (await stat(file)).size > LARGEST) return null;
      const type = PICTURES[extname(basename(file)).toLowerCase()];
      return `data:${type};base64,${(await readFile(file)).toString("base64")}`;
    } catch {
      return null;
    }
  });
}
