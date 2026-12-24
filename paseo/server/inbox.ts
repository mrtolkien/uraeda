import { type AgentToolContext, defineAgentTool } from "@getpaseo/plugin/server";
import { randomUUID } from "node:crypto";
import {
  ASK_TOOL,
  askInput,
  CLOSE_TOOL,
  closeInput,
  MESSAGE_TOOL,
  messageInput,
  withClosed,
} from "../shared/inbox.ts";
import { changeInbox } from "./store.ts";

export const INBOX_INSTRUCTIONS = `The session has an inbox, which the user reads at any time, also while your turn runs. Your own words between commands scroll away: write them as you always do, and put in the inbox what the user must not miss.
- ${MESSAGE_TOOL}: one of these three, as soon as you have it, and never each step of the work. Do not repeat it in your last reply.
  - The answer to a question they asked together with some work.
  - A finding that could change what they want.
  - A checkpoint, right before a wait of more than about ten minutes, such as a big run, a download, or a long build: what works now, what is not tried yet, what runs and how long it should take, and what comes after it. Send it too when your turn ends there and the wait goes on without you: the reply is then one line. One for each wait, and none while it lasts, unless something changes what they would do.
- ${ASK_TOOL}: a decision only the user can take. It never blocks: ask as soon as you know the question, then go on with all the work that does not depend on it, in the same turn. The user may read it days later with nothing else open, so give the whole context, a concrete example, and what speaks for and against each answer. Settle what you can find out yourself. Do not repeat it in your reply. The answer comes as a message that quotes the question.
- ${CLOSE_TOOL}: when the user answered a question in the chat, or it no longer matters.
A \`\`\`mermaid block is drawn as a diagram, in these and in your replies: use one for a flow, a sequence, or a structure that takes more than a few sentences to describe.`;

/** What is stored is said: the tool does not fail when only its notification does. */
const notify = ({ agent, notifications }: AgentToolContext, title: string, body: string) =>
  notifications
    .send({ title, body: body.slice(0, 500), open: { type: "agent", agentId: agent.id } })
    .catch((error: unknown) => console.error("No notification was sent", error));

const stamp = () => ({ id: randomUUID(), at: new Date().toISOString() });

export const messageTool = defineAgentTool({
  name: MESSAGE_TOOL,
  title: "Send a message to the user",
  description: "Puts a message in the user's inbox now, while your turn goes on.",
  input: messageInput,
  async execute(input, context) {
    await changeInbox(context.paseo, context.agent.id, (items) => [
      ...items,
      { kind: "message", ...stamp(), ...input },
    ]);
    await notify(context, input.about, input.message);
    return { text: "It is in the user's inbox. Go on with the work." };
  },
});

export const askTool = defineAgentTool({
  name: ASK_TOOL,
  title: "Ask the user a question",
  description: "Puts a question in the user's inbox, with its context. It does not wait.",
  input: askInput,
  async execute(input, context) {
    await changeInbox(context.paseo, context.agent.id, (items) => [
      ...items,
      { kind: "question", ...stamp(), ...input },
    ]);
    await notify(context, "A question for you", input.question);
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
    let open: string[] = [];
    let found = false;
    await changeInbox(context.paseo, context.agent.id, (items, waiting) => {
      open = items.flatMap((item) =>
        item.kind === "question" && waiting.has(item.id) ? [item.question] : [],
      );
      found = open.includes(question);
      return withClosed(items, question);
    });
    if (found) return { text: "Closed." };
    const left = open.map((one) => `\n- ${one}`).join("");
    return {
      text: `Nothing was closed: no question that waits has these words. ${left ? `These wait:${left}` : "None waits."}`,
    };
  },
});
