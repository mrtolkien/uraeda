import type { PluginServerContext } from "@getpaseo/plugin/server";
import { answerActs } from "./server/acts.ts";
import { allowOwnTools } from "./server/allow.ts";
import { markFeatures } from "./server/feature.ts";
import { answerFiles } from "./server/files.ts";
import { askTool, closeTool, INBOX_INSTRUCTIONS, messageTool } from "./server/inbox.ts";
import { PROGRESS_INSTRUCTIONS, progressTool } from "./server/progress.ts";
import { answerReading } from "./server/reading.ts";
import { answerReports } from "./server/report.ts";
import { COMMAND, followScripts } from "./server/script.ts";
import { holdPaseo } from "./server/store.ts";
import { recordSubagents } from "./server/subagents.ts";
import { recordTurns } from "./server/turn.ts";
import { comments, keepSent, SENT } from "./shared/comment.ts";
import { hello } from "./shared/hello.ts";

export default function contribute(server: PluginServerContext) {
  allowOwnTools(server);
  markFeatures(server);
  recordTurns(server);
  answerActs(server);
  answerReading(server);
  answerReports(server);
  answerFiles(server);
  server.handle(hello, async (_input, { paseo }) => {
    holdPaseo(paseo);
    return {};
  });
  server.handle(comments.search, async () => ({ items: [] }));
  server.handle(keepSent, async ({ agentId, id, comments }, { paseo }) => {
    await paseo.agents.ref(agentId).timeline.append({
      type: "plugin",
      id,
      kind: SENT,
      version: 1,
      data: { typed: "", comments },
    });
    return {};
  });
  const stopRecording = recordSubagents(server);
  const scripts = followScripts();
  server.addHook("agent.open.before", async ({ request }) => {
    const { tools, appendSystemPrompt } = request.capabilities;
    if (request.background || !tools) return;
    const command = await scripts.command;
    return {
      ...request,
      env: { ...request.env, ...(command ? { [COMMAND]: command } : {}) },
      tools: [...request.tools, progressTool, messageTool, askTool, closeTool],
      ...(appendSystemPrompt
        ? {
            appendSystemPrompt: [
              ...(request.appendSystemPrompt ?? []),
              PROGRESS_INSTRUCTIONS,
              INBOX_INSTRUCTIONS,
            ],
          }
        : {}),
    };
  });
  return () => {
    stopRecording();
    return scripts.stop();
  };
}
