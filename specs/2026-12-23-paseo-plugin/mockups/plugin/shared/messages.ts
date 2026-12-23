import { z } from "zod";

/** What the agent told the user during its turn, kept on the agent until the user's next message. */
export const MESSAGES = "uraeda.messages";
export const MESSAGE_TOOL = "send_user_message";

export const messageInput = z.object({
  about: z
    .string()
    .describe("The question it answers, or what it is about, in about 40 characters"),
  message: z.string().describe("The whole answer, in Markdown"),
});

const messageSchema = messageInput.extend({ at: z.string(), seen: z.boolean() });
export type UserMessage = z.output<typeof messageSchema>;
const listSchema = z.array(messageSchema);

export function readMessages(metadata: Readonly<Record<string, unknown>>): UserMessage[] {
  return listSchema.safeParse(metadata[MESSAGES]).data ?? [];
}
