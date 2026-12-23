import type { AgentToolContext } from "@getpaseo/plugin/server";
import { type StatWatcher, unwatchFile, watchFile } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { z } from "zod";
import { mergeParts, partInput, PROGRESS, readProgress } from "../shared/progress";

type Paseo = AgentToolContext["paseo"];
const followed = new Map<string, { file: string; watcher: StatWatcher }>();
const EVERY = 2000;

/** The parts as the script wrote them, or why they cannot be read. */
async function readParts(file: string) {
  try {
    const { data, error } = z.array(partInput).safeParse(JSON.parse(await readFile(file, "utf8")));
    return data ?? `It is not a list of parts: ${z.prettifyError(error!)}`;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return `${file} is not there yet: its parts are shown once it is.`;
    }
    return error instanceof Error ? error.message : String(error);
  }
}

/**
 * Shows the parts of a file each time a script writes it: an agent that waits for a long script
 * says nothing, and the user still sees where each platform stands.
 */
export async function followParts({
  agentId,
  cwd,
  path,
  paseo,
}: {
  agentId: string;
  cwd: string;
  path: string;
  paseo: Paseo;
}): Promise<string | null> {
  const file = resolve(cwd, path);
  const show = async () => {
    const parts = await readParts(file);
    // A script can be read in the middle of a write: the next look is right.
    if (typeof parts === "string") return parts;
    const ref = paseo.agents.ref(agentId);
    await ref.refresh();
    const before = readProgress(ref.metadata ?? {});
    const merged = mergeParts(before.parts ?? [], parts, new Date().toISOString());
    await ref.setMetadata({ [PROGRESS]: { ...before, parts: merged } });
    if (merged.every(({ state }) => state !== "waiting" && state !== "working")) stop(agentId);
    return null;
  };
  stop(agentId);
  const watcher = watchFile(file, { interval: EVERY, persistent: false }, () => {
    show().catch((error) => console.error("The parts were not shown", error));
  });
  followed.set(agentId, { file, watcher });
  return show();
}

function stop(agentId: string) {
  const last = followed.get(agentId);
  if (!last) return;
  followed.delete(agentId);
  last.watcher.removeAllListeners("change");
  if (![...followed.values()].some(({ file }) => file === last.file)) unwatchFile(last.file);
}

export function stopFollowing() {
  for (const agentId of [...followed.keys()]) stop(agentId);
}
