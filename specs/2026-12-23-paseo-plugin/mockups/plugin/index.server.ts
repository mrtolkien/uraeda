import type { PluginServerContext } from "@getpaseo/plugin/server";
import { attachMessages } from "./server/messages";
import { attachProgress } from "./server/progress";

export default function contribute(server: PluginServerContext) {
  attachProgress(server);
  attachMessages(server);
  return () => {};
}
