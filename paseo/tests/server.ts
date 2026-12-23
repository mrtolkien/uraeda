import type { PluginServerContext } from "@getpaseo/plugin/server";
import type { Paseo } from "../server/store.ts";

type Hook = (event: object, context: { paseo: Paseo }) => Promise<unknown>;

/** The hooks that the plugin adds, run as Paseo runs them: all of a name, side by side. */
export function fakeServer(paseo: Paseo) {
  const hooks: [string, Hook][] = [];
  const server = { addHook: (name: string, hook: Hook) => hooks.push([name, hook]) };
  return {
    server: server as unknown as PluginServerContext,
    async run(name: string, event: object) {
      const own = hooks.filter(([of]) => of === name);
      await Promise.all(own.map(([, hook]) => hook(event, { paseo })));
    },
  };
}
