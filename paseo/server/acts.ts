import type { PluginServerContext } from "@getpaseo/plugin/server";
import { doAct } from "../shared/acts.ts";
import { placeSent } from "./sent.ts";
import { changeKept } from "./store.ts";

/** Makes what the human does on their devices, one act at a time for each session. */
export function answerActs(server: PluginServerContext) {
  server.handle(doAct, async ({ agentId, name, args }, { paseo }) => {
    await changeKept(paseo, agentId, name, args);
    if (name === "send")
      placeSent(agentId).catch((error) => console.error("Sent comments have no place", error));
    return {};
  });
}
