import { defineAgentTool, type PluginServerContext } from "@getpaseo/plugin/server";
import { MESSAGE_TOOL, MESSAGES, messageInput, readMessages } from "../shared/messages";

const INSTRUCTIONS = `The user reads what you write during a turn only by chance: it is lost between your commands. When you have something for them and work is left, send it with the ${MESSAGE_TOOL} tool, then go on in the same turn. Use it for the answer to a question they asked together with some work, as soon as you know it, and for a finding that could change what they want. Never use it for progress, nor for a decision you need from them. Do not repeat it in your last reply.`;

const KEPT = 30;

const tool = defineAgentTool({
  name: MESSAGE_TOOL,
  title: "Send a message to the user",
  description: "Shows the user a message now, while your turn goes on.",
  input: messageInput,
  async execute(input, { agent, paseo, notifications }) {
    const ref = paseo.agents.ref(agent.id);
    await ref.refresh();
    const before = readMessages(ref.metadata ?? {});
    const next = [...before, { ...input, at: new Date().toISOString(), seen: false }];
    await ref.setMetadata({ [MESSAGES]: next.slice(-KEPT) });
    await notifications.send({
      title: input.about,
      body: input.message,
      open: { type: "agent", agentId: agent.id },
    });
    return { text: "The user sees it. Go on with the work." };
  },
});

export function attachMessages(server: PluginServerContext) {
  server.addHook("agent.turn.before", async ({ agent }, { paseo }) => {
    if (readMessages(agent.metadata).length)
      await paseo.agents.ref(agent.id).setMetadata({ [MESSAGES]: null });
  });
  server.addHook("agent.open.before", async ({ request }) => {
    if (request.background || !request.capabilities.tools) return;
    return {
      ...request,
      tools: [...request.tools, tool],
      ...(request.capabilities.appendSystemPrompt
        ? { appendSystemPrompt: [...(request.appendSystemPrompt ?? []), INSTRUCTIONS] }
        : {}),
    };
  });
}
