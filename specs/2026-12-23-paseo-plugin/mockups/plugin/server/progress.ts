import { defineAgentTool, type PluginServerContext } from "@getpaseo/plugin/server";
import { PROGRESS, progressSchema, readProgress, TOOL } from "../shared/progress";

const INSTRUCTIONS = `The user follows many sessions from a sidebar that shows two lines for each: what it is for, and what it does now. Keep yours true with the ${TOOL} tool: call it once you understand the request, each time you start another part of the work, and before you end your turn, with what is ready. With a list of tasks, pass done and total. When you reach a question only the user can answer, pass ask at once, with what you found, tried, and would pick, then go on with all the work that does not depend on it. The user sees it as a card, so do not write the question in your reply again. It stays until you pass ask as null: do it once they answered. Never write in your reply that you called it.`;

const tool = defineAgentTool({
  name: TOOL,
  title: "Set title and progress",
  description: "Tells the user what this session is for and what it does now.",
  input: progressSchema,
  async execute(input, { agent, paseo, notifications }) {
    const ref = paseo.agents.ref(agent.id);
    await ref.refresh();
    const before = readProgress(ref.metadata ?? {});
    await ref.setMetadata({
      [PROGRESS]: {
        ...before,
        ...input,
        ask: (input.ask === undefined ? before.ask : input.ask) ?? null,
      },
    });
    if (input.ask)
      await notifications.send({
        title: input.title ?? before.title ?? "Needs you",
        body: input.ask.question,
        open: { type: "agent", agentId: agent.id },
      });
    return { text: "Shown." };
  },
});

export function attachProgress(server: PluginServerContext) {
  // A turn that starts answers the question, whatever the message says.
  server.addHook("agent.turn.before", async ({ agent }, { paseo }) => {
    const progress = readProgress(agent.metadata);
    if (progress.ask)
      await paseo.agents.ref(agent.id).setMetadata({ [PROGRESS]: { ...progress, ask: null } });
  });
  server.addHook("agent.open.before", async ({ request }) => {
    if (request.background) return;
    const { appendSystemPrompt, tools } = request.capabilities;
    if (!tools) return;
    return {
      ...request,
      tools: [...request.tools, tool],
      ...(appendSystemPrompt
        ? { appendSystemPrompt: [...(request.appendSystemPrompt ?? []), INSTRUCTIONS] }
        : {}),
    };
  });
}
