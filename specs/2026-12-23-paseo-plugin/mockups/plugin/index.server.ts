import type { PluginServerContext } from "@getpaseo/plugin/server";
import { askTool, closeTool, INBOX_INSTRUCTIONS, messageTool } from "./server/inbox";
import { PROGRESS_INSTRUCTIONS, progressTool } from "./server/progress";

export default function contribute(server: PluginServerContext) {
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
  return () => {};
}
