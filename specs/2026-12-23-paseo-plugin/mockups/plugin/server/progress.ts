import { type AgentToolContext, defineAgentTool } from "@getpaseo/plugin/server";
import { mergeParts, PROGRESS, progressInput, readProgress, TOOL } from "../shared/progress";
import { followParts } from "./parts";

export const PROGRESS_INSTRUCTIONS = `The user follows many sessions from a sidebar that shows a few words for each, what it is for and what it does now, and from an overview with the rest. Keep yours true with the ${TOOL} tool: call it once you understand the request, with its kind, each time you start another task or stage, and before you end your turn, with what is ready. What you leave out keeps its last value. With a list of tasks, pass their titles once, then only done. When platforms or jobs go on side by side, pass them as parts, and one that fails at once. For a fix, a feedback, or a question, pass the cause, the fix, or the answer as notes as soon as you know it. Never write in your reply that you called it.`;

/** What the user wrote, and their pictures. The first call comes in the session's first turn. */
async function askOf(ref: ReturnType<AgentToolContext["paseo"]["agents"]["ref"]>) {
  const { entries } = await ref.timeline.refetch({ direction: "tail", limit: 1, wholeTurns: true });
  for (const { item } of entries) {
    if (item.type === "user_message") {
      return { words: item.text, pictures: (item.images ?? []).map((image) => image.path) };
    }
  }
  return undefined;
}

export const progressTool = defineAgentTool({
  name: TOOL,
  title: "Set title and progress",
  description: "Tells the user what this session is for, and where it stands.",
  input: progressInput,
  async execute({ parts, ...input }, { agent, paseo }) {
    const ref = paseo.agents.ref(agent.id);
    await ref.refresh();
    const before = readProgress(ref.metadata ?? {});
    const ask = before.ask ?? (await askOf(ref));
    const at = new Date().toISOString();
    const stage = input.stage ?? before.stage;
    const since = { ...before.since };
    if (stage && !since[stage]) since[stage] = at;
    // A new stage has its own tasks: the last one's would be wrong there.
    const moved = stage !== before.stage && !input.tasks;
    await ref.setMetadata({
      [PROGRESS]: {
        ...before,
        ...(moved ? { tasks: [], done: 0 } : {}),
        ...input,
        ...(parts ? { parts: mergeParts(before.parts ?? [], parts, at) } : {}),
        ...(ask ? { ask } : {}),
        since,
      },
    });
    const refused = input.parts_file
      ? await followParts({ agentId: agent.id, cwd: agent.cwd, path: input.parts_file, paseo })
      : null;
    return { text: refused ?? "Shown." };
  },
});
