import type { PluginServerContext } from "@getpaseo/plugin/server";
import { answerActs } from "./server/acts.ts";
import { allowOwnTools } from "./server/allow.ts";
import { guardArchive, PARENT } from "./server/archive.ts";
import { markFeatures } from "./server/feature.ts";
import { answerFiles } from "./server/files.ts";
import { FINAL_INSTRUCTIONS, finalTool } from "./server/final.ts";
import {
  askTool,
  closeTool,
  decideTool,
  DECISION_INSTRUCTIONS,
  INBOX_INSTRUCTIONS,
  messageTool,
} from "./server/inbox.ts";
import { answerMentions } from "./server/mention.ts";
import { localNotes } from "./server/notes.ts";
import { answerPictures } from "./server/pictures.ts";
import { PROGRESS_INSTRUCTIONS, progressTool } from "./server/progress.ts";
import { answerProjects } from "./server/project.ts";
import { answerReading } from "./server/reading.ts";
import { answerReports } from "./server/report.ts";
import { answerRuns } from "./server/run-view.ts";
import { COMMAND, followScripts } from "./server/script.ts";
import { holdPaseo, type Paseo } from "./server/store.ts";
import { showComments } from "./server/sent.ts";
import { recordSubagents } from "./server/subagents.ts";
import { recordTurns } from "./server/turn.ts";
import { answerWalls } from "./server/wallpaper.ts";
import { comments } from "./shared/comment.ts";
import { hello } from "./shared/hello.ts";
import { projectOrder } from "./shared/order.ts";

export default function contribute(server: PluginServerContext) {
  // From 0.22.4 on, Paseo takes back the client it gives a handler, and has one for the plugin.
  const { paseo: own } = server as { paseo?: Paseo };
  if (own) holdPaseo(own);
  allowOwnTools(server);
  markFeatures(server);
  guardArchive(server);
  recordTurns(server);
  answerActs(server);
  showComments(server);
  answerReading(server);
  answerReports(server);
  answerRuns(server);
  answerFiles(server);
  answerPictures(server);
  answerProjects(server);
  answerWalls(server);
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
    if (request.background) return;
    const { tools, appendSystemPrompt } = request.capabilities;
    const [command, notes] = await Promise.all([
      scripts.command,
      appendSystemPrompt ? localNotes(request.cwd) : [],
    ]);
    // An agent reads the last words of one that it started: a headline alone would tell it nothing.
    const isChild = Boolean(request.labels[PARENT]);
    const own = [
      ...(isChild ? [] : [FINAL_INSTRUCTIONS]),
      PROGRESS_INSTRUCTIONS,
      INBOX_INSTRUCTIONS,
      DECISION_INSTRUCTIONS,
    ];
    const instructions = [...(tools ? own : []), ...notes];
    return {
      ...request,
      ...(tools
        ? {
            env: { ...request.env, ...(command ? { [COMMAND]: command } : {}) },
            tools: [
              ...request.tools,
              ...(isChild ? [] : [finalTool]),
              progressTool,
              messageTool,
              askTool,
              closeTool,
              decideTool,
            ],
          }
        : {}),
      ...(appendSystemPrompt
        ? { appendSystemPrompt: [...(request.appendSystemPrompt ?? []), ...instructions] }
        : {}),
    };
  });
  return () => {
    stopRecording();
    return scripts.stop();
  };
}
