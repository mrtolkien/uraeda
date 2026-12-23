import type { PluginClientContext } from "@getpaseo/plugin/client";
import { readMessage, sentSchema } from "./client/comments";
import { MessageCard, MessagePill } from "./client/messages";
import { Question } from "./client/question";
import { Reply, replySchema } from "./client/reply";
import { SendPill, SentComments } from "./client/send";
import { SessionsByProject, SessionsByState } from "./client/sidebar";
import { MESSAGE_TOOL, messageInput } from "./shared/messages";
import { TOOL } from "./shared/progress";

export default function contribute(client: PluginClientContext) {
  client.addSidebarView({
    id: "sessions",
    title: "Uraeda: by project",
    Component: SessionsByProject,
  });
  client.addSidebarView({ id: "states", title: "Uraeda: by state", Component: SessionsByState });

  client.addTimelineTransformer({
    id: "reply",
    query: { itemType: "assistant_message" },
    transform: ({ item, phase }) => ({
      items: [{ type: "plugin", kind: "reply", version: 1, data: { text: item.text, phase } }],
    }),
  });
  client.addTimelineRenderer({ kind: "reply", version: 1, schema: replySchema, Component: Reply });

  client.addTimelineTransformer({
    id: "sent-comments",
    query: { itemType: "user_message" },
    transform({ item }) {
      const data = readMessage(item.text);
      return data
        ? { items: [{ type: "plugin", kind: "sent-comments", version: 1, data }] }
        : undefined;
    },
  });
  client.addTimelineRenderer({
    kind: "sent-comments",
    version: 1,
    schema: sentSchema,
    Component: SentComments,
  });

  // The sidebar shows it: the chat does not repeat it.
  client.addTimelineTransformer({
    id: "progress-call",
    query: { itemType: "tool_call" },
    transform: ({ item }) => (item.name.endsWith(TOOL) ? { items: [] } : undefined),
  });

  // The tool's own row becomes the message, where it was said.
  client.addTimelineTransformer({
    id: "user-message",
    query: { itemType: "tool_call" },
    transform({ item }) {
      if (!item.name.endsWith(MESSAGE_TOOL) || item.detail.type !== "unknown") return undefined;
      const { data } = messageInput.safeParse(item.detail.input);
      return data
        ? { items: [{ type: "plugin", kind: "user-message", version: 1, data }] }
        : undefined;
    },
  });
  client.addTimelineRenderer({
    kind: "user-message",
    version: 1,
    schema: messageInput,
    Component: MessageCard,
  });
  client.addComposerPillItem({ id: "messages", title: "Messages for you", Component: MessagePill });

  client.addComposerPillItem({ id: "send", title: "Send comments", Component: SendPill });
  client.addChatFooterItem({ id: "question", Component: Question });
  return () => {};
}
