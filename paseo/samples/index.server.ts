import type { PluginServerContext } from "@getpaseo/plugin/server";
import { stageProvider } from "./server/provider.ts";
import { SCENES } from "./server/scenes.ts";

export default function contribute(server: PluginServerContext) {
  server.registerProvider(stageProvider());
  server.addHook("agent.turn.before", async ({ agent }, { paseo }) => {
    const ref = paseo.agents.ref(agent.id);
    await ref.refresh();
    const scene = SCENES.find((item) => item.prompt === ref.current()?.labels?.["stage"]);
    if (!scene?.progress || agent.metadata["uraeda.progress"]) return;
    const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
    const { startedHoursAgo, parts, ...progress } = scene.progress as {
      parts?: { minutesAgo?: number[] }[];
      stages?: string[];
      startedHoursAgo?: number[];
    };
    await ref.setMetadata({
      "uraeda.progress": {
        ...progress,
        ...(parts
          ? {
              parts: parts.map(({ minutesAgo: [from, to] = [], ...part }) => ({
                ...part,
                ...(from ? { from: ago(from / 60) } : {}),
                ...(to ? { to: ago(to / 60) } : {}),
              })),
            }
          : {}),
        since: Object.fromEntries(
          (startedHoursAgo ?? []).map((hours, index) => [progress.stages?.[index], ago(hours)]),
        ),
      },
      ...(scene.subagents
        ? {
            "uraeda.subagents": scene.subagents.map(
              ({ minutesAgo: [from, to], ...one }, index) => ({
                id: `made-up-subagent-${index}`,
                ...one,
                at: ago(from! / 60),
                ...(to ? { to: ago(to / 60) } : {}),
              }),
            ),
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
  return () => {};
}
