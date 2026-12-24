import type { PluginAgentPanelProps } from "@getpaseo/plugin/client";
import { Linking } from "react-native";
import { isAddress } from "./named.ts";

/** Opens a page, in Paseo's own browser where there is one. An agent names it: nothing else is opened. */
export function openAddress(
  url: string,
  { navigation, workspaceId }: Pick<PluginAgentPanelProps, "navigation" | "workspaceId">,
) {
  if (!isAddress(url)) return;
  if (navigation?.openBrowser) navigation.openBrowser({ url, workspaceId });
  else void Linking.openURL(url);
}
