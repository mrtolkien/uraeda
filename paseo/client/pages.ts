import type { PluginClientContext } from "@getpaseo/plugin/client";

export const PROJECT = "project";
/** The sidebar of this plugin, which the user picks in Paseo's settings. */
export const SIDEBAR_VIEW = "sessions";

let open: PluginClientContext["openScreen"] = () => {};
/** Paseo gives a sidebar no way to open a page, but gives it to the plugin as it loads. */
export function holdPages(client: PluginClientContext) {
  open = (input) => client.openScreen(input);
}
export const openProject = (projectId: string) =>
  open({ screenId: PROJECT, params: { projectId } });
