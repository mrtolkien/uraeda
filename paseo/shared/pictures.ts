import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

const picture = z.object({
  path: z.string(),
  /** The size tells which of them is one on the screen, and with `at` that a file was rewritten. */
  size: z.number(),
  at: z.number(),
  /** What Paseo calls it, which says how many numbers a picture with notes has in it. */
  name: z.string(),
});
export type ListedPicture = z.infer<typeof picture>;

/** The pictures of a chat, the first one first. */
export const listPictures = defineRpc({
  name: "pictures.list",
  input: z.object({ agentId: z.string() }),
  output: z.array(picture),
});

/** One of those that were listed, as a `data:` address. */
export const readChatPicture = defineRpc({
  name: "pictures.read",
  input: z.object({ agentId: z.string(), path: z.string() }),
  output: z.string().nullable(),
});
