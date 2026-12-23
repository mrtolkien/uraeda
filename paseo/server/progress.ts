import { type AgentToolContext, defineAgentTool } from "@getpaseo/plugin/server";
import { mergeParts, type Progress, progressInput, TOOL } from "../shared/progress.ts";
import { COMMAND } from "./script.ts";
import { changeProgress } from "./store.ts";

export const PROGRESS_INSTRUCTIONS = `The user follows many sessions from a sidebar that shows a few words for each, what it is for and what it does now, and from an overview with the rest. Keep yours true with the ${TOOL} tool: call it once you understand the request, with its kind, each time you start another task or stage, and before you end your turn, with what is ready. What you leave out keeps its last value. With a list of tasks, pass their titles once, then only done. Pass as artifacts what a stage made that the user can look at: they see it above that stage. When platforms or jobs go on side by side, pass them as parts, and one that fails at once. A script that goes through them can say it itself, while you wait for it: "${COMMAND}" <platform> <state> [what it does now] [link], where the states are waiting, working, done, failed and skipped. It prints nothing. For a fix, a feedback, or a question, pass the cause, the fix, or the answer as notes as soon as you know it. Never write in your reply that you called it.`;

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

type Input = Pick<Progress, "now" | "stages" | "stage" | "tasks">;

/** The current stage is always one of the list, whatever the agent wrote: the overview goes by it. */
function withStage<T extends Input>(before: Progress, input: T): { input: T; isNew: boolean } {
  const { stage } = input;
  const stages = input.stages ?? before.stages ?? [];
  if (!stage || !stages.length || stages.includes(stage)) return { input, isNew: false };
  const same = stages.find((name) => name.toLowerCase() === stage.toLowerCase());
  if (same) return { input: { ...input, stage: same }, isNew: false };
  const after = before.stage ? stages.indexOf(before.stage) + 1 : stages.length;
  return { input: { ...input, stages: stages.toSpliced(after, 0, stage) }, isNew: true };
}

export const progressTool = defineAgentTool({
  name: TOOL,
  title: "Set title and progress",
  description: "Tells the user what this session is for, and where it stands.",
  input: progressInput,
  async execute({ parts, artifacts, ...said }, { agent, paseo }) {
    let added = "";
    await changeProgress(paseo, agent.id, async (before) => {
      const ask = before.ask ?? (await askOf(paseo.agents.ref(agent.id)));
      const at = new Date().toISOString();
      const { input, isNew } = withStage(before, said);
      if (isNew)
        added = ` "${input.stage}" was in no stage of the list, so it was added to it: pass stages to correct them.`;
      const stage = input.stage ?? before.stage;
      const since = { ...before.since };
      if (stage && !since[stage]) since[stage] = at;
      // A new stage has its own tasks: the last one's would be wrong there.
      const moved = stage !== before.stage && !input.tasks;
      const made = artifacts?.map((one) => ({ ...one, ...(stage ? { stage } : {}) })) ?? [];
      const again = new Set(made.map(({ target }) => target));
      return {
        ...before,
        ...(moved ? { tasks: [], done: 0 } : {}),
        ...input,
        ...(parts ? { parts: mergeParts(before.parts ?? [], parts, at) } : {}),
        ...(made.length
          ? {
              artifacts: [
                ...(before.artifacts ?? []).filter(({ target }) => !again.has(target)),
                ...made,
              ],
            }
          : {}),
        ...(stage && input.now ? { said: { ...before.said, [stage]: input.now } } : {}),
        ...(ask ? { ask } : {}),
        since,
      };
    });
    return { text: `Shown.${added}` };
  },
});
