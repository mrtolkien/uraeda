import type { PluginServerContext } from "@getpaseo/plugin/server";
import { stageProvider } from "./server/provider";
import { SCENES } from "./server/scenes";

export default function contribute(server: PluginServerContext) {
  server.registerProvider(stageProvider());
  server.addHook("agent.turn.before", async ({ agent }, { paseo }) => {
    const ref = paseo.agents.ref(agent.id);
    await ref.refresh();
    const scene = SCENES.find((item) => item.prompt === ref.current()?.labels?.["stage"]);
    if (!scene?.progress || agent.metadata["uraeda.progress"]) return;
    await ref.setMetadata({
      "uraeda.progress": scene.progress,
      ...(scene.messages
        ? {
            "uraeda.messages": scene.messages.map(({ about, message, hoursAgo }) => ({
              about,
              message,
              at: new Date(Date.now() - hoursAgo * 3_600_000).toISOString(),
              seen: hoursAgo > 0,
            })),
          }
        : {}),
    });
  });
  return () => {};
}
