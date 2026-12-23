import { type FSWatcher, watch } from "node:fs";
import {
  chmod,
  lstat,
  mkdir,
  open,
  readdir,
  rename,
  stat,
  utimes,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { KINDS, mergeParts, NAME, partInput, type Progress, SHORT } from "../shared/progress.ts";
import { changeProgress, heldPaseo } from "./store.ts";

/** A script finds the command here: `"${URAEDA_PROGRESS:-true}" Android working "Builds"`. */
export const COMMAND = "URAEDA_PROGRESS";
/** The temporary folder can be written from inside an agent's sandbox. */
const HOME = join(tmpdir(), `uraeda-progress-${process.getuid?.() ?? 0}`);
const SAID = join(HOME, "said");
/** macOS clears its temporary folder of what nothing used for three days, and a turn can last longer. */
const KEEP_EVERY = 6 * 60 * 60 * 1000;
/** The most that is read at once. */
const LONGEST = 1_000_000;
export const SCRIPT = join(HOME, "progress");

const TEXT = `#!/bin/sh
# Shows where a script stands, in the sidebar and in the overview of the session that runs it.
#   progress <platform> waiting|working|done|failed|skipped [what it does now] [link]
#   progress --now <words>    progress --title <words>    progress --kind <kind>
# It never fails, and does nothing outside of a session.
[ -n "$PASEO_AGENT_ID" ] && [ "$#" -gt 1 ] || exit 0
line=$(date +%s)
for word in "$@"; do line="$line	$(printf '%s' "$word" | tr '\\t\\n' '  ')"; done
{ printf '%s\\n' "$line" >> "$(dirname "$0")/said/$PASEO_AGENT_ID"; } 2>/dev/null
exit 0
`;

/** Scripts say it in their own words too. */
const STATES: Record<string, string> = {
  running: "working",
  pending: "waiting",
  ok: "done",
  success: "done",
  error: "failed",
};

function withLine(before: Progress, line: string): Progress {
  const [time, name = "", value = "", now, link] = line.split("\t");
  const when = new Date(Number(time) * 1000);
  if (!time || Number.isNaN(when.getTime())) return before;
  if (name === "--now") return { ...before, now: value.slice(0, SHORT) };
  if (name === "--title") return { ...before, title: value.slice(0, SHORT) };
  if (name === "--kind") {
    const kind = KINDS.find((one) => one === value);
    return kind ? { ...before, kind } : before;
  }
  const { data } = partInput.safeParse({
    name: name.slice(0, NAME),
    state: STATES[value] ?? value,
    ...(now ? { now: now.slice(0, SHORT) } : {}),
    ...(link ? { link } : {}),
  });
  if (!data) return before;
  return { ...before, parts: mergeParts(before.parts ?? [], [data], when.toISOString()) };
}

/** Reads what scripts say as they say it. An agent that waits for one says nothing itself. */
export function followScripts() {
  const report = (error: unknown) => console.error("Scripts cannot show their progress", error);
  const reader = readScripts();
  let watcher: FSWatcher | undefined;
  let again: NodeJS.Timeout | undefined;
  let stopped = false;

  const listen = () => {
    if (stopped) return;
    watcher?.close();
    watcher = watch(SAID, (_event, name) => name && reader.take(name));
    watcher.on("error", (error) => {
      report(error);
      clearTimeout(again);
      again = setTimeout(() => void start().catch(report), 1000);
    });
  };
  const start = async () => {
    await keep();
    listen();
    await reader.takeAll();
  };
  const ready = keep().then(async () => {
    // What was said before the plugin started is left out: it can be days old.
    await reader.skipAll();
    listen();
  });
  ready.catch(report);
  const kept = setInterval(() => {
    // A folder that had gone is a new one, which nothing watches.
    keep()
      .then((made) => (made ? start() : undefined))
      .catch(report);
  }, KEEP_EVERY);
  return {
    /** Where the command is once it is there, or null when it cannot be. */
    command: ready.then(
      () => SCRIPT,
      () => null,
    ),
    async stop() {
      stopped = true;
      clearInterval(kept);
      clearTimeout(again);
      await ready.catch(() => {});
      watcher?.close();
    },
  };
}

/** Writes the command, and marks its folders as used. Says whether they had to be made. */
async function keep(): Promise<boolean> {
  const made = await mkdir(SAID, { recursive: true, mode: 0o700 });
  // Anyone can write in a shared temporary folder: the command is run from ours alone.
  for (const folder of [HOME, SAID]) {
    const found = await lstat(folder);
    if (!found.isDirectory() || found.uid !== (process.getuid?.() ?? found.uid))
      throw new Error(`${folder} belongs to someone else`);
    await chmod(folder, 0o700);
  }
  // A script can run the command at this moment: it is never there in part.
  const next = `${SCRIPT}.${process.pid}`;
  await writeFile(next, TEXT);
  await chmod(next, 0o755);
  await rename(next, SCRIPT);
  const now = new Date();
  await Promise.all([HOME, SAID].map((folder) => utimes(folder, now, now)));
  return made !== undefined;
}

function readScripts() {
  /** How many bytes of each file were read. */
  const read = new Map<string, number>();
  const busy = new Map<string, Promise<void>>();

  const readNew = async (agentId: string) => {
    const file = await open(join(SAID, agentId)).catch(() => null);
    if (!file) return;
    try {
      for (;;) {
        const { size } = await file.stat();
        /** A file shorter than what was read is a new one: the old one was cleared. */
        const before = read.get(agentId) ?? 0;
        const from = before > size ? 0 : before;
        const length = Math.min(size - from, LONGEST);
        if (!length) return;
        const { buffer, bytesRead } = await file.read({
          buffer: Buffer.alloc(length),
          position: from,
        });
        const end = buffer.subarray(0, bytesRead).lastIndexOf("\n") + 1;
        // The last line can still be written, but none is that long.
        if (!end && bytesRead < LONGEST) return;
        const lines = buffer.toString("utf8", 0, end).split("\n");
        await changeProgress(await heldPaseo, agentId, (last) => lines.reduce(withLine, last));
        read.set(agentId, from + (end || bytesRead));
      }
    } finally {
      await file.close();
    }
  };
  const take = (name: string) => {
    const next = (busy.get(name) ?? Promise.resolve())
      .then(() => readNew(name))
      .catch((error) => console.error("A script's progress was not shown", error))
      .then(() => {
        if (busy.get(name) === next) busy.delete(name);
      });
    busy.set(name, next);
  };
  return {
    take,
    async takeAll() {
      for (const name of await readdir(SAID)) take(name);
    },
    async skipAll() {
      for (const name of await readdir(SAID)) read.set(name, (await stat(join(SAID, name))).size);
    },
  };
}
