import type { PluginServerContext } from "@getpaseo/plugin/server";
import { readWall } from "../shared/wallpaper.ts";
import { WALLS } from "./walls.ts";

export function answerWalls(server: PluginServerContext) {
  server.handle(readWall, async ({ theme }) => {
    const data = (WALLS as Partial<Record<string, string>>)[theme];
    return { uri: data ? `data:image/webp;base64,${data}` : null };
  });
}
