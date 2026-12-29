import type { PluginServerContext } from "@getpaseo/plugin/server";
import { FINAL_TOOL } from "../shared/final.ts";
import { ASK_TOOL, CLOSE_TOOL, DECIDE_TOOL, MESSAGE_TOOL } from "../shared/inbox.ts";
import { TOOL } from "../shared/progress.ts";

/** Paseo's own server carries the tools of every plugin: only these six are let through. */
const SERVER = "paseo";
const OWN = [FINAL_TOOL, TOOL, MESSAGE_TOOL, ASK_TOOL, CLOSE_TOOL, DECIDE_TOOL];

/** They only write what the user reads in the inbox, the sidebar, the overview, and the chat. */
export function allowOwnTools(server: PluginServerContext) {
  server.addHook("agent.create.before", async ({ request }) => {
    const { toolPolicy } = request.config;
    return {
      ...request,
      config: {
        ...request.config,
        toolPolicy: {
          ...toolPolicy,
          preapproved: [
            ...(toolPolicy?.preapproved ?? []),
            ...OWN.map((tool) => ({ kind: "mcp" as const, server: SERVER, tool })),
          ],
        },
      },
    };
  });
  // A session from before the plugin has no such policy.
  server.addHook("agent.permission.before", async ({ agent, request }, { paseo }) => {
    const { mcp } = request;
    if (request.kind !== "tool" || mcp?.server !== SERVER || !OWN.includes(mcp.tool)) return;
    await paseo.agents
      .ref(agent.id)
      .respondToPermission({ requestId: request.id, response: { behavior: "allow" } });
  });
}
