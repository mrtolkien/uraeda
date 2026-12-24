import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

/** The wallpaper of a theme, as a `data:` address. Only the theme in use asks for its own. */
export const readWall = defineRpc({
  name: "wall",
  input: z.object({ theme: z.string() }),
  output: z.object({ uri: z.string().nullable() }),
});
