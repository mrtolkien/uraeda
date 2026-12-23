import type { PluginServerContext } from "@getpaseo/plugin/server";
import { markFeatures } from "./server/feature";
import { askTool, closeTool, INBOX_INSTRUCTIONS, messageTool } from "./server/inbox";
import { stopFollowing } from "./server/parts";
import { PROGRESS_INSTRUCTIONS, progressTool } from "./server/progress";
import { answerReading } from "./server/reading";
import { answerReports } from "./server/report";
import { comments, keepSent, SENT } from "./shared/comment";

export default function contribute(server: PluginServerContext) {
  markFeatures(server);
  answerReading(server);
  answerReports(server);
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
  return stopFollowing;
}
