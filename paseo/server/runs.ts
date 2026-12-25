import { open, stat } from "node:fs/promises";
import { DONE, FAILED, OPEN, type Run } from "../shared/flow.ts";

/** A workflow writes a line as each of its agents starts and ends, beside the record of its end. */
export const journalOf = (record: string) =>
  record.replace(/\/workflows\/(wf_[\w-]+)\.json$/, "/subagents/workflows/$1/journal.jsonl");

type Letter = typeof DONE | typeof FAILED | typeof OPEN;
interface Agent {
  id: string;
  phase?: string | undefined;
  end: Letter;
}

const CHUNK = 1_000_000;
/** The most phases that are named at once. */
const PHASES = 3;

/**
 * Follows the journal of a run, a piece at a time: it can be long. Of each line, only its type, the
 * agent, and the phase are kept: never a prompt, a result, or a label, which can be the prompt's
 * first words.
 */
export function followJournal(path: string) {
  /** By the call of the script that started it, so that one that is run again keeps its place. */
  const agents = new Map<string, Agent>();
  const failed = new Set<string>();
  let read = 0;
  let file = 0;
  /** The line that is still being written. */
  let cut: Buffer[] = [];

  const take = (line: string) => {
    let entry: Record<string, unknown>;
    try {
      entry = JSON.parse(line);
    } catch {
      return;
    }
    const { type, key, agentId: id, phase } = entry ?? {};
    if (typeof id !== "string") return;
    const call = typeof key === "string" ? key : id;
    if (type === "started") {
      const name = typeof phase === "string" ? phase : undefined;
      agents.set(call, { id, phase: name, end: OPEN });
      return;
    }
    if (type !== "result" && type !== "failed") return;
    if (type === "failed") failed.add(id);
    const agent = agents.get(call);
    if (agent?.id === id) agent.end = type === "result" ? DONE : FAILED;
  };

  const more = async () => {
    const found = await stat(path).catch(() => null);
    // Only a file: anything else could keep the read waiting.
    if (!found?.isFile()) return;
    if (found.ino !== file || found.size < read) {
      agents.clear();
      failed.clear();
      cut = [];
      read = 0;
      file = found.ino;
    }
    if (found.size === read) return;
    const handle = await open(path);
    try {
      while (read < found.size) {
        const length = Math.min(CHUNK, found.size - read);
        const { buffer, bytesRead } = await handle.read(Buffer.alloc(length), 0, length, read);
        if (!bytesRead) return;
        read += bytesRead;
        let from = 0;
        const piece = buffer.subarray(0, bytesRead);
        for (let end = piece.indexOf(10); end >= 0; end = piece.indexOf(10, from)) {
          take(Buffer.concat([...cut, piece.subarray(from, end)]).toString("utf8"));
          cut = [];
          from = end + 1;
        }
        if (from < piece.length) cut.push(piece.subarray(from));
      }
    } finally {
      await handle.close();
    }
  };

  let reading = Promise.resolve();
  return {
    /** How far the run is by now, or null before its first agent. */
    async run(): Promise<Run | null> {
      reading = reading.then(more).catch(() => {});
      await reading;
      const all = [...agents.values()];
      if (!all.length) return null;
      const busy = new Set(all.flatMap(({ end, phase }) => (end === OPEN && phase ? [phase] : [])));
      const phases = [...busy].slice(0, PHASES).join(" · ") || all.at(-1)!.phase;
      return { agents: all.map(({ end }) => end).join(""), ...(phases ? { phases } : {}) };
    },
    /** The agents that the journal says failed, which the record can still call done. */
    failed: failed as ReadonlySet<string>,
  };
}

/**
 * How a run that is over went, from its record, which lists each of its agents, those of a run that
 * it resumed too.
 */
export function runOfRecord(progress: unknown, failed: ReadonlySet<string>): Run | null {
  if (!Array.isArray(progress)) return null;
  const agents = progress
    .flatMap((entry) => {
      const { type, agentId, state } = entry ?? {};
      if (type !== "workflow_agent" || typeof agentId !== "string") return [];
      if (state === "error" || failed.has(agentId)) return [FAILED];
      return [state === "done" ? DONE : OPEN];
    })
    .join("");
  return agents ? { agents } : null;
}
