import type { AgentToolContext, PluginServerContext } from "@getpaseo/plugin/server";
import { readdir, readFile, stat } from "node:fs/promises";
import { basename, extname, join, resolve } from "node:path";
import { readProgress } from "../shared/progress.ts";
import { readReport, readReportFile, type Report } from "../shared/report.ts";

export const PICTURES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};
const VIDEOS: Record<string, string> = {
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
};
const MOST = 2000;
const LARGEST = 30_000_000;
const typeOf = (file: string) => {
  const ending = extname(file).toLowerCase();
  return PICTURES[ending] ?? VIDEOS[ending];
};

/** The words come first, then a list of facts: `- Build: 2.3 on Android`. A heading is left out. */
function readWords(text: string): Pick<Report, "words" | "facts"> {
  const facts: Report["facts"] = [];
  const lines = text.trim().split("\n");
  while (lines.length) {
    const [, name, value] = /^- ([^:]{1,24}): (.+)$/.exec(lines.at(-1)!) ?? [];
    if (!name || !value) break;
    facts.unshift({ name, value });
    lines.pop();
  }
  return {
    words: lines
      .join("\n")
      .replace(/^# .*\n/, "")
      .trim(),
    facts,
  };
}

/** `12.400 press name="Done"`: the seconds before the end, what happened, and the rest. */
function readMinute(text: string): Report["minute"] {
  const lines = text.split("\n").slice(-MOST);
  return lines.flatMap((line) => {
    const [, before, what, more = ""] = /^\s*(\d+(?:\.\d+)?)\s+(\S+)\s*(.*)$/.exec(line) ?? [];
    return before && what ? [{ before: Number(before), what, more: more.slice(0, 200) }] : [];
  });
}

/** The files that a report may show. The agent names the folder, and the client only their names. */
async function filesOf(agentId: string, paseo: AgentToolContext["paseo"]) {
  const ref = paseo.agents.ref(agentId);
  await ref.refresh();
  const { report, ask } = readProgress(ref.metadata ?? {});
  if (!report) return { ask, files: ask?.pictures ?? [] };
  const folder = resolve(ref.current()?.cwd ?? "/", report);
  const inside = await readdir(folder, { withFileTypes: true, recursive: true });
  const files = inside
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .sort((a, b) => a.length - b.length || a.localeCompare(b));
  return { ask, files, folder };
}

export function answerReports(server: PluginServerContext) {
  server.handle(readReport, async ({ agentId }, { paseo }) => {
    try {
      const { ask, files, folder } = await filesOf(agentId, paseo);
      const read = async (name: RegExp) => {
        const file = files.find((path) => name.test(basename(path)));
        return folder && file ? await readFile(file, "utf8") : "";
      };
      const shown = (types: Record<string, string>) =>
        files.filter((file) => types[extname(file).toLowerCase()]).map((file) => basename(file));
      const text = folder ? await read(/\.md$/i) : (ask?.words ?? "");
      return {
        ...(folder ? readWords(text) : { words: text, facts: [] }),
        pictures: shown(PICTURES),
        videos: shown(VIDEOS),
        minute: readMinute(await read(/^timeline\.txt$/i)),
      };
    } catch {
      return null;
    }
  });

  server.handle(readReportFile, async ({ agentId, name }, { paseo }) => {
    try {
      const { files } = await filesOf(agentId, paseo);
      const file = files.find((path) => basename(path) === name);
      const type = file && typeOf(file);
      if (!file || !type || (await stat(file)).size > LARGEST) return null;
      return `data:${type};base64,${(await readFile(file)).toString("base64")}`;
    } catch {
      return null;
    }
  });
}
