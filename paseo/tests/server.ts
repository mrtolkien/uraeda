import type { PluginRpcContract, RpcInput, RpcOutput } from "@getpaseo/plugin";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import type { Paseo } from "../server/store.ts";

type Act = (event: object, context: { paseo: Paseo }) => Promise<unknown>;

/** The hooks and the handlers that the plugin adds. Hooks run as Paseo runs them, side by side. */
export function fakeServer(paseo: Paseo) {
  const hooks: [string, Act][] = [];
  const handlers = new Map<unknown, Act>();
  const server = {
    addHook: (name: string, hook: Act) => hooks.push([name, hook]),
    handle: (contract: unknown, handler: Act) => handlers.set(contract, handler),
  };
  return {
    server: server as unknown as PluginServerContext,
    async run(name: string, event: object) {
      const own = hooks.filter(([of]) => of === name);
      return await Promise.all(own.map(([, hook]) => hook(event, { paseo })));
    },
    ask: async <Contract extends PluginRpcContract>(
      contract: Contract,
      input: RpcInput<Contract>,
    ) =>
      (await handlers.get(contract)!(contract.input.parse(input) as object, {
        paseo,
      })) as RpcOutput<Contract>,
  };
}

/** Waits for something that is written on its own time. */
export async function until(holds: () => boolean, what: string) {
  for (const end = Date.now() + 5000; !holds(); await new Promise((ok) => setTimeout(ok, 10)))
    if (Date.now() > end) throw new Error(`It did not happen: ${what}`);
}
