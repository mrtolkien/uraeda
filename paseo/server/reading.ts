import type { RpcInput, RpcOutput } from "@getpaseo/plugin";
import { execCommand, type PluginServerContext } from "@getpaseo/plugin/server";
import { readFile, realpath, stat } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { PeleError, render } from "./pele/pele.js";
import { drawDiagram, peekFile, peekPull } from "../shared/reading.ts";

function draw({
  source,
  width: room,
}: RpcInput<typeof drawDiagram>): RpcOutput<typeof drawDiagram> {
  try {
    const { svg, width, height, mermaidType } = render(source, {
      fontSize: 14,
      padding: 4,
      responsive: false,
      ...(room ? { maxWidth: room, autoDirection: true } : {}),
      images: false,
      links: false,
      limit: 50_000,
      outputLimit: 2_000_000,
      maxEdges: 1000,
    });
    return { ok: true, svg, width, height, type: mermaidType };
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
    const ref = paseo.agents.ref(agentId);
    await ref.refresh();
    const cwd = ref.current()?.cwd;
    if (!cwd) return null;
    try {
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
