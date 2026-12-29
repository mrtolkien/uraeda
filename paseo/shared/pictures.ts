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

/** What the chat, the overview, and a report can show of a session's folder. */
export const IS_PICTURE = /\.(?:png|jpe?g|gif|webp)$/i;

/** The pictures of a chat, the first one first. */
export const listPictures = defineRpc({
  name: "pictures.list",
  /** With `folded`, those of the last turn alone that Paseo has behind the line of a fold. */
  input: z.object({ agentId: z.string(), folded: z.boolean().optional() }),
  output: z.array(picture),
});

/** One of those that were listed, as a `data:` address. */
export const readChatPicture = defineRpc({
  name: "pictures.read",
  input: z.object({ agentId: z.string(), path: z.string() }),
  output: z.string().nullable(),
});
