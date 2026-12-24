import type { PluginServerContext } from "@getpaseo/plugin/server";
import { answerActs } from "./server/acts.ts";
import { allowOwnTools } from "./server/allow.ts";
import { markFeatures } from "./server/feature.ts";
import { answerFiles } from "./server/files.ts";
import { askTool, closeTool, INBOX_INSTRUCTIONS, messageTool } from "./server/inbox.ts";
import { answerMentions } from "./server/mention.ts";
import { PROGRESS_INSTRUCTIONS, progressTool } from "./server/progress.ts";
import { answerProjects } from "./server/project.ts";
import { answerReading } from "./server/reading.ts";
import { answerReports } from "./server/report.ts";
import { COMMAND, followScripts } from "./server/script.ts";
import { holdPaseo, type Paseo } from "./server/store.ts";
import { showComments } from "./server/sent.ts";
import { recordSubagents } from "./server/subagents.ts";
import { recordTurns } from "./server/turn.ts";
import { comments } from "./shared/comment.ts";
import { hello } from "./shared/hello.ts";
import { projectOrder } from "./shared/order.ts";

export default function contribute(server: PluginServerContext) {
  // From 0.22.4 on, Paseo takes back the client it gives a handler, and has one for the plugin.
  const { paseo: own } = server as { paseo?: Paseo };
  if (own) holdPaseo(own);
  allowOwnTools(server);
  markFeatures(server);
  recordTurns(server);
  answerActs(server);
  showComments(server);
  answerReading(server);
  answerReports(server);
  answerFiles(server);
  answerProjects(server);
  answerMentions(server);
  server.registerSettings(projectOrder);
  server.handle(hello, async (_input, { paseo }) => {
    holdPaseo(paseo);
    return {};
  });
  server.handle(comments.search, async () => ({ items: [] }));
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
