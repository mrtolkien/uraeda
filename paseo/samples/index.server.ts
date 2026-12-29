import type { PluginServerContext } from "@getpaseo/plugin/server";
import { resolve } from "node:path";
import { stageProvider } from "./server/provider.ts";
import { writeRun } from "./server/runs.ts";
import { type Final, SCENES } from "./server/scenes.ts";

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const sceneOf = (labels: Record<string, string> | undefined) =>
  SCENES.find((item) => item.prompt === labels?.["stage"]);

/** What the plugin's own tool stores of a final reply, said a moment after the turn starts. */
function drawn({ questions, ...shown }: Final) {
  const [id, at] = ["made-up-reply", ago(-0.001)];
  return {
    "uraeda.replies": [{ id, at, from: ago(0.01), ...shown }],
    "uraeda.inbox": questions.map(({ options, ...question }, index) => ({
      kind: "question",
      id: `${id}-${index}`,
      at,
      reply: id,
      why: "",
      context: "",
      ...question,
      options: options.map((option) => ({ ...option, pros: [], cons: [] })),
    })),
  };
}

export default function contribute(server: PluginServerContext) {
  server.registerProvider(stageProvider());
  server.addHook("agent.turn.before", async ({ agent }, { paseo }) => {
    const ref = paseo.agents.ref(agent.id);
    await ref.refresh();
    const scene = sceneOf(ref.current()?.labels);
    if (!scene?.progress || agent.metadata["uraeda.progress"]) return;
    if (scene.final) await ref.setMetadata(drawn(scene.final));
    const { startedHoursAgo, parts, ask, ...progress } = scene.progress as {
      ask?: { words: string; pictures: string[] };
      parts?: { minutesAgo?: number[] }[];
      stages?: string[];
      startedHoursAgo?: number[];
    };
    await ref.setMetadata({
      "uraeda.progress": {
        ...progress,
        ...(ask
          ? { ask: { ...ask, pictures: ask.pictures.map((path) => resolve(agent.cwd, path)) } }
          : {}),
        ...(parts
          ? {
              parts: parts.map(({ minutesAgo: [from, to] = [], ...part }) => ({
                ...part,
                ...(from ? { from: ago(from / 60) } : {}),
                ...(to ? { to: ago(to / 60) } : {}),
              })),
            }
          : {}),
        // Said in the turn, which can start a moment after this.
        ...(scene.waits ? { waits: ago(-0.01) } : {}),
        since: Object.fromEntries(
          (startedHoursAgo ?? []).map((hours, index) => [progress.stages?.[index], ago(hours)]),
        ),
      },
      ...(scene.subagents
        ? {
            "uraeda.subagents": scene.subagents.map(({ minutesAgo: [from, to], ...one }, index) => {
              const times = { at: ago(from! / 60), ...(to ? { to: ago(to / 60) } : {}) };
              // A workflow has its files, for its agents to be opened.
              const log = one.run && writeRun(one.task, { ...times, letters: one.run.agents });
              return { id: `made-up-subagent-${index}`, ...one, ...times, ...(log ? { log } : {}) };
            }),
          }
        : {}),
      ...(scene.decisions
        ? {
            "uraeda.decisions": scene.decisions.map(({ hoursAgo, ...one }, index) => ({
              id: `made-up-decision-${index}`,
              at: ago(hoursAgo),
              ...one,
            })),
          }
        : {}),
      ...(scene.inbox
        ? {
            "uraeda.inbox": scene.inbox.map(({ hoursAgo, ...item }, index) => ({
              kind: "question" in item ? "question" : "message",
              id: `made-up-${index}`,
              at: ago(hoursAgo),
              ...item,
            })),
            // The older messages were read a while ago.
            "uraeda.read": {
              seen: scene.inbox.flatMap((item, index) =>
                "message" in item && item.hoursAgo > 0 ? [`made-up-${index}`] : [],
              ),
              answers: {},
            },
          }
        : {}),
    });
  });
  // Its first turn alone: a message of yours brings it back, as it does any session.
  server.addHook("agent.turn.after", async ({ agent }, { paseo }) => {
    const ref = paseo.agents.ref(agent.id);
    await ref.refresh();
    const { "uraeda.turn": turn, "uraeda.read": read } = ref.metadata ?? {};
    const hours = sceneOf(ref.current()?.labels)?.settledHoursAgo;
    if (!hours || read) return;
    const settled = { at: ago(hours), turn: (turn as { from: string }).from };
    await ref.setMetadata({ "uraeda.read": { settled } });
  });
  return () => {};
}
