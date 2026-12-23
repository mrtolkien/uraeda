import { type AgentToolContext, defineAgentTool } from "@getpaseo/plugin/server";
import { randomUUID } from "node:crypto";
import {
  ASK_TOOL,
  askInput,
  CLOSE_TOOL,
  closeInput,
  INBOX,
  type Item,
  MESSAGE_TOOL,
  messageInput,
  openQuestions,
  readItems,
} from "../shared/inbox.ts";

export const INBOX_INSTRUCTIONS = `The session has an inbox, which the user reads at any time, also while your turn runs. Your own words between commands scroll away: write them as you always do, and put in the inbox what the user must not miss.
- ${MESSAGE_TOOL}: the answer to a question they asked together with some work, as soon as you know it, or a finding that could change what they want. Never progress. Do not repeat it in your last reply.
- ${ASK_TOOL}: a decision only the user can take. It never blocks: ask as soon as you know the question, then go on with all the work that does not depend on it, in the same turn. The user may read it days later with nothing else open, so give the whole context, a concrete example, and what speaks for and against each answer. Settle what you can find out yourself. Do not repeat it in your reply. The answer comes as a message that quotes the question.
- ${CLOSE_TOOL}: when the user answered a question in the chat, or it no longer matters.
A \`\`\`mermaid block is drawn as a diagram, in these and in your replies: use one for a flow, a sequence, or a structure that takes more than a few sentences to describe.`;

const KEPT = 100;

async function change(
  { agent, paseo }: AgentToolContext,
  next: (items: Item[]) => Item[],
): Promise<void> {
  const ref = paseo.agents.ref(agent.id);
  await ref.refresh();
  const metadata = ref.metadata ?? {};
  const items = next(readItems(metadata));
  // A question that waits is never the one dropped.
  const waiting = new Set(openQuestions(metadata).map((question) => question.id));
  const recent = new Set(items.slice(-KEPT).map((item) => item.id));
  await ref.setMetadata({
    [INBOX]: items.filter((item) => recent.has(item.id) || waiting.has(item.id)),
  });
}

const stamp = () => ({ id: randomUUID(), at: new Date().toISOString() });

export const messageTool = defineAgentTool({
  name: MESSAGE_TOOL,
  title: "Send a message to the user",
  description: "Puts a message in the user's inbox now, while your turn goes on.",
  input: messageInput,
  async execute(input, context) {
    await change(context, (items) => [...items, { kind: "message", ...stamp(), ...input }]);
    await context.notifications.send({
      title: input.about,
      body: input.message,
      open: { type: "agent", agentId: context.agent.id },
    });
    return { text: "It is in the user's inbox. Go on with the work." };
  },
});

export const askTool = defineAgentTool({
  name: ASK_TOOL,
  title: "Ask the user a question",
  description: "Puts a question in the user's inbox, with its context. It does not wait.",
  input: askInput,
  async execute(input, context) {
    await change(context, (items) => [...items, { kind: "question", ...stamp(), ...input }]);
    await context.notifications.send({
      title: "A question for you",
      body: input.question,
      open: { type: "agent", agentId: context.agent.id },
    });
    return {
      text: "Asked. Go on with all the work that does not depend on the answer: it will come as a message.",
    };
  },
});

export const closeTool = defineAgentTool({
  name: CLOSE_TOOL,
  title: "Close a question",
  description: "Takes a question out of the user's inbox once it is settled.",
  input: closeInput,
  async execute({ question }, context) {
    await change(context, (items) =>
      items.map((item) =>
        item.kind === "question" && item.question === question ? { ...item, closed: true } : item,
      ),
    );
    return { text: "Closed." };
  },
});
