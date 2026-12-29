import type { PluginClientContext } from "@getpaseo/plugin/client";
import { Annotator, startAnnotating } from "./client/annotate.tsx";
import { PictureRow, pictureRow, TurnPictures } from "./client/chat-pictures.tsx";
import { CommentChips } from "./client/chips.tsx";
import { DecidedPill, DecisionRow } from "./client/decisions.tsx";
import { DiagramPanel, diagramParams } from "./client/diagram.tsx";
import { DraftPlace, DraftWords } from "./client/draft-items.tsx";
import { FirstTab } from "./client/first-tab.tsx";
import { AnyReply, FinalRow, LooseReply } from "./client/final.tsx";
import { addMentions } from "./client/mentions.tsx";
import { InboxPill, MessageCard, QuestionCard, StillWaits } from "./client/messages.tsx";
import { ANY_NUMBER, NUMBERS } from "./client/numbers.ts";
import { OpenAtReply } from "./client/open-at-reply.tsx";
import { Overview, ProgressPill } from "./client/overview.tsx";
import { PALETTES } from "./client/palettes.ts";
import { holdPages, PROJECT, SIDEBAR_VIEW } from "./client/pages.ts";
import { mendPaste } from "./client/paste.ts";
import { ProjectPage } from "./client/project.tsx";
import { replySchema } from "./client/reply.tsx";
import { RunPanel, runParams } from "./client/run-panel.tsx";
import { SentComments } from "./client/sent.tsx";
import { settleOpen } from "./client/settle.ts";
import { DRESSED, HEAD_LINE, sheet } from "./client/skin.ts";
import { Sessions, SIDEBAR } from "./client/sidebar.tsx";
import { StopFirstInChat } from "./client/stop-first.tsx";
import { addSheet, nameImages } from "./client/web.ts";
import { numberKeys, otherSigns } from "./client/web-numbers.ts";
import { hangWallpaper } from "./client/wallpaper.tsx";
import { placeLights } from "./client/web-lights.ts";
import { chooseOrComment, watchChoice } from "./client/web-choice.ts";
import { watchHands } from "./client/web-place.ts";
import { hideChips } from "./client/web-dock.ts";
import { keepDrafts, keepsDrafts } from "./client/web-drafts.ts";
import { outsideFiles } from "./client/web-editor.ts";
import { comments, readMessage, SENT, sentSchema } from "./shared/comment.ts";
import { FINAL_TOOL, finalInput } from "./shared/final.ts";
import { hello } from "./shared/hello.ts";
import {
  ASK_TOOL,
  askInput,
  CLOSE_TOOL,
  DECIDE_TOOL,
  decisionInput,
  MESSAGE_TOOL,
  messageInput,
} from "./shared/inbox.ts";
import { IS_PICTURE } from "./shared/pictures.ts";
import { TOOL } from "./shared/progress.ts";

export default function contribute(client: PluginClientContext) {
  client.rpc(hello, {}).catch((error) => console.error("The plugin was not greeted", error));
  client.addSidebarView({ id: SIDEBAR_VIEW, title: "Uraeda", Component: Sessions });
  holdPages(client);
  client.addScreen({
    id: PROJECT,
    title: "Project",
    Component: ProjectPage,
  });
  client.addAgentPanel({
    id: "overview",
    title: "Overview",
    icon: "ListChecks",
    locations: ["workspace", "explorer"],
    minWidth: 340,
    Component: Overview,
  });
  client.addAgentPanel({
    id: "run",
    title: "Workflow",
    icon: "Bot",
    params: runParams,
    identity: ({ agentId, run }) => `${agentId} ${run}`,
    Component: RunPanel,
  });
  client.addWorkspacePanel({
    id: "diagram",
    title: "Diagram",
    icon: "Workflow",
    params: diagramParams,
    identity: ({ source }) => source,
    Component: DiagramPanel,
  });
  for (const { status: _, lit: __, ...theme } of PALETTES) client.addTheme(theme);
  const undress = addSheet(sheet());
  const unhang = hangWallpaper(client);
  const dim = placeLights(HEAD_LINE, DRESSED);

  drawTimeline(client);
  drawFinal(client);
  drawPictures(client);
  client.addChatFooterItem({ id: "loose-reply", Component: LooseReply });
  client.addChatFooterItem({ id: "turn-pictures", Component: TurnPictures });
  client.addChatFooterItem({ id: "still-waits", Component: StillWaits });
  client.addChatFooterItem({ id: "open-at-reply", Component: OpenAtReply });
  client.addChatFooterItem({ id: "stop-first", Component: StopFirstInChat });
  client.addComposerPillItem({ id: "progress", title: "Progress", Component: ProgressPill });
  client.addComposerPillItem({ id: "inbox", title: "Inbox", Component: InboxPill });
  client.addComposerPillItem({ id: "decided", title: "Decided for you", Component: DecidedPill });
  client.addAttachmentSource(comments);
  client.addComposerPillItem({ id: "comments", title: "Your comment", Component: CommentChips });
  client.addAction({
    id: "comment",
    title: "Comment on the selected words, or choose a paragraph with the arrows",
    icon: "MessageSquarePlus",
    context: "global",
    run: chooseOrComment,
  });
  client.addKeybinding({ action: "comment", combo: "Mod+Shift+L" });
  client.addAction({
    id: "settle",
    title: "Settle the session and open the next, or take it back",
    icon: "Check",
    context: "workspace",
    run: (context) => void settleOpen(context),
  });
  client.addKeybinding({ action: "settle", combo: "Mod+Shift+S" });
  // Not Ctrl+S elsewhere: the programs of a terminal use it.
  const stopSave = outsideFiles(() =>
    client.addKeybinding({ action: "settle", id: "settle-short", combo: "Cmd+S" }),
  );
  addWalk(client);
  if (keepsDrafts) {
    client.addAction({
      id: "draft",
      title: "Write a new session",
      icon: "SquarePen",
      context: "global",
    });
    client.addKeybinding({ action: "draft", combo: "Mod+N", when: { scope: SIDEBAR } });
    client.addComposerItem({ id: "draft", Component: DraftWords });
    client.addNewWorkspaceItem({ id: "draft", Component: DraftPlace });
  }
  client.addComposerPillItem({ id: "first-tab", title: "Overview", Component: FirstTab });
  client.addComposerPillItem({ id: "annotate", title: "Annotate", Component: Annotator });
  const stops = [
    addMentions(client),
    nameImages(),
    mendPaste(),
    watchChoice(),
    watchHands(),
    hideChips(),
    startAnnotating(client),
    dim,
    unhang,
    undress,
    keepDrafts(client),
    stopSave,
  ];
  return () => stops.forEach((stop) => stop());
}

/** From one session to another with the keys: the sidebar knows their order, and handles them. */
function addWalk(client: PluginClientContext) {
  const modifier = numberKeys();
  const keys = [
    { id: "unread", title: "Open the first unread session", icon: "Mail", combo: "Mod+U" },
    { id: "next", title: "Open the next session", icon: "ArrowDown", combo: "Ctrl+Tab" },
    {
      id: "previous",
      title: "Open the previous session",
      icon: "ArrowUp",
      combo: "Ctrl+Shift+Tab",
    },
  ];
  for (const { combo, ...action } of keys) {
    client.addAction({ ...action, context: "global" });
    client.addKeybinding({ action: action.id, combo, when: { scope: SIDEBAR } });
  }
  // One action each: a single one for all digits would not be told which digit was pressed.
  for (const number of NUMBERS) {
    const id = `open.${number}`;
    client.addAction({ id, title: `Open session ${number}`, icon: "Hash", context: "global" });
    client.addKeybinding({ action: id, combo: `${modifier}+${number}`, when: { scope: SIDEBAR } });
  }
  // A French keyboard, for one: ⌘ or Ctrl with a digit matches none of the nine.
  void otherSigns.then((other) => {
    if (!other) return;
    const title = "Open a session by its number";
    client.addAction({ id: ANY_NUMBER, title, icon: "Hash", context: "global" });
    const when = { scope: SIDEBAR };
    client.addKeybinding({ action: ANY_NUMBER, combo: `${modifier}+Digit`, when });
  });
}

/** The rows of the chat that the plugin draws in place of Paseo's. */
function drawTimeline(client: PluginClientContext) {
  client.addTimelineTransformer({
    id: "reply",
    query: { itemType: "assistant_message" },
    transform: ({ item, phase }) => ({
      items: [
        {
          type: "plugin",
          kind: "reply",
          version: 1,
          data: { text: item.text, phase, id: item.messageId ?? "" },
        },
      ],
    }),
  });
  client.addTimelineRenderer({
    kind: "reply",
    version: 1,
    schema: replySchema,
    Component: AnyReply,
  });

  client.addTimelineTransformer({
    id: "sent-comments",
    query: { itemType: "user_message" },
    transform({ item }) {
      const data = readMessage(item.text);
      return data ? { items: [{ type: "plugin", kind: SENT, version: 1, data }] } : undefined;
    },
  });
  client.addTimelineRenderer({
    kind: SENT,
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
    id: "decision",
    query: { itemType: "tool_call" },
    transform({ item }) {
      if (!item.name.endsWith(DECIDE_TOOL) || item.detail.type !== "unknown") return undefined;
      const { data } = decisionInput.safeParse(item.detail.input);
      return data ? { items: [{ type: "plugin", kind: "decision", version: 1, data }] } : undefined;
    },
  });
  client.addTimelineRenderer({
    kind: "decision",
    version: 1,
    schema: decisionInput,
    Component: DecisionRow,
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
}

/** A reply that the agent gave with its tool: the last words of the turn draw it. */
function drawFinal(client: PluginClientContext) {
  client.addTimelineTransformer({
    id: "final-call",
    query: { itemType: "tool_call" },
    transform({ item }) {
      if (!item.name.endsWith(FINAL_TOOL) || item.detail.type !== "unknown") return undefined;
      const { data } = finalInput.safeParse(item.detail.input);
      // One that the tool refused is given again.
      if (!data || item.status !== "completed") return { items: [] };
      return { items: [{ type: "plugin", kind: "final", version: 1, data }] };
    },
  });
  client.addTimelineRenderer({
    kind: "final",
    version: 1,
    schema: finalInput,
    Component: FinalRow,
  });
}

/** A picture that the agent read or made, in place of the line that names its file. */
function drawPictures(client: PluginClientContext) {
  client.addTimelineTransformer({
    id: "picture",
    query: { itemType: "tool_call" },
    transform({ item: { detail, status } }) {
      if (detail.type !== "read" && detail.type !== "write" && detail.type !== "edit") return;
      if (status !== "completed" || !IS_PICTURE.test(detail.filePath)) return;
      const data = { path: detail.filePath, act: detail.type };
      return { items: [{ type: "plugin", kind: "picture", version: 1, data }] };
    },
  });
  client.addTimelineRenderer({
    kind: "picture",
    version: 1,
    schema: pictureRow,
    Component: PictureRow,
  });
}
