import type { RpcInput, RpcOutput } from "@getpaseo/plugin";
import { execCommand, type PluginServerContext } from "@getpaseo/plugin/server";
import { readFile, realpath, stat } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { PeleError, render } from "./pele/pele.js";
import { drawDiagram, LEAST, peekFile, peekPull } from "../shared/reading.ts";
import { sessionOf } from "./session.ts";

const WORDS = 14;
/** How much larger than Pele's own size a pie is drawn, where it has the room. */
const PIE = 1.6;

const drawn = (source: string, fontSize: number, room?: number) =>
  render(source, {
    fontSize,
    padding: 4,
    responsive: false,
    ...(room ? { maxWidth: Math.floor(room / LEAST), autoDirection: true } : {}),
    images: false,
    links: false,
    limit: 50_000,
    outputLimit: 2_000_000,
    maxEdges: 1000,
  });

export function draw({
  source,
  width: room,
}: RpcInput<typeof drawDiagram>): RpcOutput<typeof drawDiagram> {
  try {
    const first = drawn(source, WORDS, room);
    const type = first.mermaidType;
    // Pele gives every pie the same radius. Drawn with smaller words, then shown larger, the pie
    // grows and its words keep their size.
    const larger = type === "pie" ? Math.min(PIE, room ? room / first.width : PIE) : 1;
    if (larger <= 1)
      return { ok: true, svg: first.svg, width: first.width, height: first.height, type };
    const { svg, width, height } = drawn(source, WORDS / larger, room);
    return { ok: true, svg, width: width * larger, height: height * larger, type };
  } catch (error) {
    if (!(error instanceof PeleError)) throw error;
    return { ok: false, why: error.message };
  }
}

const SHOWN = 12;
const LARGEST = 1_000_000;

export function answerReading(server: PluginServerContext) {
  server.handle(drawDiagram, async (input) => draw(input));

  server.handle(peekFile, async ({ agentId, path, line }, { paseo }) => {
    try {
      const { cwd } = await sessionOf(paseo, agentId);
      const root = await realpath(cwd);
      const file = await realpath(resolve(root, path));
      // Only what is in the session's own folder.
      if (!file.startsWith(root + sep)) return null;
      const { size } = await stat(file);
      if (size > LARGEST) return null;
      const text = await readFile(file, "utf8");
      if (text.includes("\0")) return null;
      const all = text.replace(/\n$/, "").split("\n");
      const first = Math.max(0, Math.min((line ?? 1) - 3, all.length - SHOWN));
      return {
        path: file.slice(root.length + 1),
        first: first + 1,
        total: all.length,
        lines: all.slice(first, first + SHOWN).map((one) => one.slice(0, 200)),
      };
    } catch {
      return null;
    }
  });

  server.handle(peekPull, async ({ url }) => {
    const [, kind] =
      /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(pull|issues)\/\d+$/.exec(url) ?? [];
    if (!kind) return null;
    const pull = kind === "pull";
    try {
      const { stdout } = await execCommand("gh", [
        pull ? "pr" : "issue",
        "view",
        url,
        "--json",
        pull ? "title,number,state,isDraft,additions,deletions" : "title,number,state",
      ]);
      const data = JSON.parse(stdout);
      return {
        title: data.title,
        number: data.number,
        state: data.isDraft && data.state === "OPEN" ? "DRAFT" : data.state,
        additions: data.additions ?? null,
        deletions: data.deletions ?? null,
      };
    } catch {
      return null;
    }
  });
}
