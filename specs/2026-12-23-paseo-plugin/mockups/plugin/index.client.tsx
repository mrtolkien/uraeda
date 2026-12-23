import type { PluginClientContext } from "@getpaseo/plugin/client";
import { readMessage, sentSchema } from "./client/comments";
import { InboxPill, MessageCard, QuestionCard, StillWaits } from "./client/messages";
import { Overview, ProgressPill } from "./client/overview";
import { PALETTES } from "./client/palettes";
import { Reply, replySchema } from "./client/reply";
import { SendPill, SentComments } from "./client/send";
import { Sessions } from "./client/sidebar";
import { ASK_TOOL, askInput, CLOSE_TOOL, MESSAGE_TOOL, messageInput } from "./shared/inbox";
import { TOOL } from "./shared/progress";

export default function contribute(client: PluginClientContext) {
  client.addSidebarView({ id: "sessions", title: "Uraeda", Component: Sessions });
  client.addAgentPanel({
    id: "overview",
    title: "Overview",
    icon: "ListChecks",
    locations: ["workspace", "explorer"],
    minWidth: 340,
    Component: Overview,
  });
  for (const { status: _, ...theme } of PALETTES) client.addTheme(theme);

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

  // The sidebar and the overview show it: the chat does not repeat it.
  client.addTimelineTransformer({
    id: "progress-call",
    query: { itemType: "tool_call" },
    transform: ({ item }) =>
      item.name.endsWith(TOOL) || item.name.endsWith(CLOSE_TOOL) ? { items: [] } : undefined,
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

  client.addTimelineTransformer({
    id: "user-question",
    query: { itemType: "tool_call" },
    transform({ item }) {
      if (!item.name.endsWith(ASK_TOOL) || item.detail.type !== "unknown") return undefined;
      const { data } = askInput.safeParse(item.detail.input);
      return data
        ? { items: [{ type: "plugin", kind: "user-question", version: 1, data }] }
        : undefined;
    },
  });
  client.addTimelineRenderer({
    kind: "user-question",
    version: 1,
    schema: askInput,
    Component: QuestionCard,
  });

  client.addChatFooterItem({ id: "still-waits", Component: StillWaits });
  client.addComposerPillItem({ id: "progress", title: "Progress", Component: ProgressPill });
  client.addComposerPillItem({ id: "inbox", title: "Inbox", Component: InboxPill });

  client.addComposerPillItem({ id: "send", title: "Send comments", Component: SendPill });
  return () => {};
}
