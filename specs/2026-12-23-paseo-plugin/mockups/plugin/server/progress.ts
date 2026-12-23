import { defineAgentTool } from "@getpaseo/plugin/server";
import { PROGRESS, progressInput, readProgress, TOOL } from "../shared/progress";

export const PROGRESS_INSTRUCTIONS = `The user follows many sessions from a sidebar that shows two lines for each, what it is for and what it does now, and from an overview with its stages and tasks. Keep yours true with the ${TOOL} tool: call it once you understand the request, each time you start another task or stage, and before you end your turn, with what is ready. What you leave out keeps its last value. With a list of tasks, pass their titles once, then only done. Never write in your reply that you called it.`;

export const progressTool = defineAgentTool({
  name: TOOL,
  title: "Set title and progress",
  description: "Tells the user what this session is for, and where it stands.",
  input: progressInput,
  async execute(input, { agent, paseo }) {
    const ref = paseo.agents.ref(agent.id);
    await ref.refresh();
    const before = readProgress(ref.metadata ?? {});
    const stage = input.stage ?? before.stage;
    const since = { ...before.since };
    if (stage && !since[stage]) since[stage] = new Date().toISOString();
    // A new stage has its own tasks: the last one's would be wrong there.
    const moved = stage !== before.stage && !input.tasks;
    await ref.setMetadata({
      [PROGRESS]: {
        ...before,
        ...(moved ? { tasks: [], done: 0 } : {}),
        ...input,
        since,
      },
    });
    return { text: "Shown." };
  },
});
