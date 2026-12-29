import { defineAgentTool } from "@getpaseo/plugin/server";
import { randomUUID } from "node:crypto";
import { FINAL_TOOL, finalInput, questionsOf } from "../shared/final.ts";
import { addReply } from "./store.ts";

export const FINAL_INSTRUCTIONS = `Give your last reply of a turn with ${FINAL_TOOL}, whenever it says more than about three sentences, asks something, or shows something. The user comes back to it cold, often on a phone, from other sessions: they read the headline, answer the questions with a press, look at the pictures, then read the rest. So each part of it says what they could not have predicted, and what they know or would expect is left out.
- Load the tool early when your harness loads tools by name: it is part of how a turn ends.
- Call it once all the work is done, as your last call. It draws the reply. Then end your turn with the headline alone, word for word, and nothing after it.
- A question goes in it when it comes up at the end. One that you know earlier is asked at once with the inbox, and is not repeated here. Work that is finished, and an offer of more work, are no questions.
- Never fold away or soften a risk, a gap, or a choice: they go in missing, and a choice of yours in the list of choices.
- A short answer needs no tool: write it. So does an answer that an agent or a program reads, or whose form the user gave: write that one in full.`;

export const finalTool = defineAgentTool({
  name: FINAL_TOOL,
  title: "Give the final reply",
  description:
    "Draws the last reply of your turn: a headline, questions that the user answers with a press, pictures, numbers as bars, the result, and what is missing. Call it last.",
  input: finalInput,
  async execute(input, { agent, paseo }) {
    const stamp = { id: randomUUID(), at: new Date().toISOString() };
    const { questions: _, ...shown } = input;
    await addReply(paseo, agent.id, { ...stamp, ...shown }, questionsOf(input, stamp));
    return {
      text: `Drawn. End your turn now with exactly these words, and nothing else: ${input.headline}`,
    };
  },
});
