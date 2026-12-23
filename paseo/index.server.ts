import type { PluginServerContext } from "@getpaseo/plugin/server";
import { allowOwnTools } from "./server/allow";
import { markFeatures } from "./server/feature";
import { answerFiles } from "./server/files";
import { askTool, closeTool, INBOX_INSTRUCTIONS, messageTool } from "./server/inbox";
import { PROGRESS_INSTRUCTIONS, progressTool } from "./server/progress";
import { answerReading } from "./server/reading";
import { answerReports } from "./server/report";
import { COMMAND, followScripts, SCRIPT } from "./server/script";
import { holdPaseo } from "./server/store";
import { recordSubagents } from "./server/subagents";
import { comments, keepSent, SENT } from "./shared/comment";
import { hello } from "./shared/hello";

export default function contribute(server: PluginServerContext) {
  allowOwnTools(server);
  markFeatures(server);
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
  server.addHook("agent.open.before", async ({ request }) => {
    const { tools, appendSystemPrompt } = request.capabilities;
    if (request.background || !tools) return;
    return {
      ...request,
      env: { ...request.env, [COMMAND]: SCRIPT },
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
  const stopRecording = recordSubagents(server);
  const stopFollowing = followScripts();
  return () => {
    stopRecording();
    stopFollowing();
  };
}
