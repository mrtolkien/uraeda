import type { PluginServerContext } from "@getpaseo/plugin/server";
import { withEnd } from "../shared/turn.ts";
import { changeTurn } from "./store.ts";

/** Says on each session when its last turn started and ended, with or without an app open. */
export function recordTurns(server: PluginServerContext) {
  server.addHook("agent.turn.before", async ({ agent }, { paseo }) => {
    if (agent.background) return;
    const from = new Date().toISOString();
    await changeTurn(paseo, agent.id, () => ({ from }));
  });
  server.addHook("agent.turn.after", async ({ agent }, { paseo }) => {
    if (agent.background) return;
    const at = new Date().toISOString();
    await changeTurn(paseo, agent.id, (last) => withEnd(last, at));
  });
}
