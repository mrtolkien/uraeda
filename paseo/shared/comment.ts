import { defineAttachmentSource, defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

const noItems = defineRpc({
  name: "comments.search",
  input: z.object({ query: z.string() }),
  output: z.object({
    items: z.array(
      z.object({
        id: z.string(),
        identifier: z.string(),
        title: z.string(),
        subtitle: z.string().optional(),
        url: z.string().url(),
        text: z.string(),
        resourceType: z.string(),
      }),
    ),
  }),
});

/** A comment is an attachment of the message box, so the normal send takes it along. */
export const comments = defineAttachmentSource({
  id: "comment",
  title: "Comment",
  icon: "MessageSquare",
  pickerTitle: "Comments",
  searchPlaceholder: "Comments are written under a paragraph of a reply",
  search: noItems,
});

export const SENT = "sent-comments";
export const sentSchema = z.object({
  typed: z.string(),
  comments: z.array(z.object({ passage: z.string(), text: z.string() })),
});

/**
 * Paseo keeps the typed words of a message, and forgets what was attached. A row of the plugin's own
 * keeps the comments in the chat, under the message that took them. No comments: the message came
 * back, and the row is empty.
 */
export const keepSent = defineRpc({
  name: "comments.sent",
  input: z.object({ agentId: z.string(), id: z.string(), comments: sentSchema.shape.comments }),
  output: z.object({}),
});
