import { type AgentToolContext, defineAgentTool } from "@getpaseo/plugin/server";
import { progressInput, TOOL, withSaid } from "../shared/progress.ts";
import { COMMAND } from "./script.ts";
import { changeProgress } from "./store.ts";

export const PROGRESS_INSTRUCTIONS = `The user follows many sessions from a sidebar that shows a few words for each, what it is for and what it does now, and from an overview with the rest. Keep yours true with the ${TOOL} tool: call it once you understand the request, with its kind and a title of 5 words at most, each time you start another task or stage, and before you end your turn, with what is ready. What you leave out keeps its last value. With a list of tasks, pass their titles once, then only done. Pass as artifacts what a stage made that the user can look at: they see it above that stage. When platforms or jobs go on side by side, pass them as parts, and one that fails at once. A script that goes through them can say it itself, while you wait for it: "\${${COMMAND}:-true}" <platform> <state> [what it does now] [link] 2>/dev/null || true, where the states are waiting, working, done, failed and skipped. One that failed says the error itself, never where to read it, and takes the path of its log in place of the link: the user then sees its last lines. The command prints nothing, and with those last words it never stops the script. For a fix, a feedback, or a question, pass the cause, the fix, or the answer as notes as soon as you know it. Never write in your reply that you called it.`;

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
  async execute(input, { agent, paseo }) {
    let missing: string | undefined;
    let named = true;
    await changeProgress(paseo, agent.id, async (before) => {
      const ask = before.ask ?? (await askOf(paseo.agents.ref(agent.id)));
      const { progress, added } = withSaid(before, input, new Date().toISOString());
      missing = added;
      named = Boolean(progress.title && progress.kind);
      return ask ? { ...progress, ask } : progress;
    });
    const corrected = missing
      ? ` "${missing}" was in no stage of the list, so it was added to it: pass stages to correct them.`
      : "";
    const nameless = named ? "" : " The sidebar has no name for this session: pass title and kind.";
    return { text: `Shown.${corrected}${nameless}` };
  },
});
