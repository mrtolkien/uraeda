import { type FSWatcher, watch } from "node:fs";
import { chmod, mkdir, open, readdir, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { KINDS, mergeParts, partInput, type Progress } from "../shared/progress.ts";
import { changeProgress, heldPaseo } from "./store.ts";

/** A script finds the command here: `"${URAEDA_PROGRESS:-true}" Android working "Builds"`. */
export const COMMAND = "URAEDA_PROGRESS";
/** The temporary folder can be written from inside an agent's sandbox. */
const HOME = join(tmpdir(), `uraeda-progress-${process.getuid?.() ?? 0}`);
const SAID = join(HOME, "said");
/** macOS clears its temporary folder of what nothing used for three days, and a turn can last longer. */
const KEEP_EVERY = 6 * 60 * 60 * 1000;
export const SCRIPT = join(HOME, "progress");

const TEXT = `#!/bin/sh
# Shows where a script stands, in the sidebar and in the overview of the session that runs it.
#   progress <platform> waiting|working|done|failed|skipped [what it does now] [link]
#   progress --now <words>    progress --title <words>    progress --kind <kind>
# It never fails, and does nothing outside of a session.
[ -n "$PASEO_AGENT_ID" ] && [ "$#" -gt 1 ] || exit 0
line=$(date +%s)
for word in "$@"; do line="$line	$(printf '%s' "$word" | tr '\\t\\n' '  ')"; done
printf '%s\\n' "$line" >> "$(dirname "$0")/said/$PASEO_AGENT_ID" 2>/dev/null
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
  const at = new Date(Number(time) * 1000).toISOString();
  if (name === "--now") return { ...before, now: value };
  if (name === "--title") return { ...before, title: value };
  if (name === "--kind") {
    const kind = KINDS.find((one) => one === value);
    return kind ? { ...before, kind } : before;
  }
  const { data } = partInput.safeParse({
    name,
    state: STATES[value] ?? value,
    ...(now ? { now } : {}),
    ...(link ? { link } : {}),
  });
  return data ? { ...before, parts: mergeParts(before.parts ?? [], [data], at) } : before;
}

/** Reads what scripts say as they say it. An agent that waits for one says nothing itself. */
export function followScripts() {
  const started = follow();
  started.catch((error) => console.error("Scripts cannot show their progress", error));
  const kept = setInterval(() => {
    keep().catch((error) => console.error("The scripts' command was not kept", error));
  }, KEEP_EVERY);
  return async () => {
    clearInterval(kept);
    (await started.catch(() => null))?.close();
  };
}

/** Writes the command, and marks its folders as used. */
async function keep() {
  await mkdir(SAID, { recursive: true, mode: 0o700 });
  await writeFile(SCRIPT, TEXT);
  await chmod(SCRIPT, 0o755);
  const now = new Date();
  await Promise.all([HOME, SAID].map((folder) => utimes(folder, now, now)));
}

async function follow(): Promise<FSWatcher> {
  await keep();
  /** How much of each file was read. What was said before the plugin started is already shown. */
  const read = new Map<string, number>();
  for (const name of await readdir(SAID)) read.set(name, (await sizeOf(name)) ?? 0);
  const busy = new Map<string, Promise<void>>();

  const take = async (agentId: string) => {
    const file = await open(join(SAID, agentId)).catch(() => null);
    if (!file) return;
    try {
      const text = await file.readFile("utf8");
      const end = text.lastIndexOf("\n") + 1;
      /** A file shorter than what was read is a new one: the old one was cleared. */
      const before = read.get(agentId) ?? 0;
      const from = before > text.length ? 0 : before;
      if (end <= from) return;
      read.set(agentId, end);
      const lines = text.slice(from, end).trim().split("\n");
      await changeProgress(await heldPaseo, agentId, (before) => lines.reduce(withLine, before));
    } finally {
      await file.close();
    }
  };
  return watch(SAID, (_event, name) => {
    if (!name) return;
    const next = (busy.get(name) ?? Promise.resolve())
      .then(() => take(name))
      .catch((error) => console.error("A script's progress was not shown", error));
    busy.set(name, next);
  });
}

async function sizeOf(name: string) {
  const file = await open(join(SAID, name)).catch(() => null);
  if (!file) return null;
  try {
    return (await file.readFile("utf8")).length;
  } finally {
    await file.close();
  }
}
