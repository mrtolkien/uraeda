import type {
  PluginComposerPillItemProps,
  PluginComposerPillPopoverProps,
  PluginTimelineItemProps,
} from "@getpaseo/plugin/client";
import { useAgent, useWorkspaceLayout } from "@getpaseo/plugin/client";
import { ComposerPill, ScrollView } from "@getpaseo/plugin/client/ui";
import { type ReactNode, useMemo } from "react";
import { Text, View } from "react-native";
import type { z } from "zod";
import { versionOf } from "../shared/comment.ts";
import {
  type Decision,
  type decisionInput,
  DECISIONS,
  readDecisions,
  replyOfDecision,
} from "../shared/inbox.ts";
import { InView, useComments } from "./comments.ts";
import { IconButton } from "./controls.tsx";
import { Heading } from "./heading.tsx";
import { cardColor, type Theme, type } from "./look.ts";
import { Marks } from "./marks.tsx";
import { Eyebrow, PutAway } from "./messages.tsx";
import { Commentable, type Shade } from "./reply.tsx";
import { InASheet } from "./sheet.tsx";

const TITLE = "Decided for you";
const ICON = "Signpost";
/** How many the overview shows before the earlier ones fold. */
const SHOWN = 4;
/** Wider than between a card and the comment on it, which must read as its own. */
const APART = 16;

/** The newest first. */
export function useDecisions(agentId: string): Decision[] {
  const stored = useAgent(agentId, (agent) => agent.metadata[DECISIONS]);
  return useMemo(() => readDecisions({ [DECISIONS]: stored }).toReversed(), [stored]);
}

interface Props {
  agentId: string;
  theme: Theme;
  compact: boolean;
}

/**
 * What was chosen, why, and what else was possible, all of it in sight: a press is for a comment, as
 * on a paragraph of a reply.
 */
export function DecisionCard({
  decision,
  head,
  ...props
}: Props & { decision: Decision; head?: ReactNode }) {
  return (
    <Commentable
      {...props}
      reply={replyOfDecision(decision)}
      passage={decision.decision}
      face={(shade) => <Face decision={decision} shade={shade} theme={props.theme} head={head} />}
    />
  );
}

const OVER = { position: "absolute", left: 0, top: 0, bottom: 0 } as const;

function Face({
  decision,
  shade,
  theme,
  head,
}: {
  decision: Decision;
  shade: Shade;
  theme: Theme;
  head: ReactNode;
}) {
  const look = type(theme);
  return (
    <View
      style={{
        borderRadius: 10,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: cardColor(theme),
        overflow: "hidden",
      }}
    >
      <View pointerEvents="none" style={{ ...OVER, right: 0, backgroundColor: shade.tint }} />
      {shade.bar ? (
        <View pointerEvents="none" style={{ ...OVER, width: 3, backgroundColor: shade.bar }} />
      ) : null}
      <View style={{ paddingHorizontal: 14, paddingVertical: 12, gap: 6 }}>
        {head}
        <Text selectable style={look.h3}>
          <Marks text={decision.decision} theme={theme} />
        </Text>
        <Text selectable style={look.quiet}>
          <Marks text={decision.why} theme={theme} />
        </Text>
        <Text selectable style={{ ...look.meta, lineHeight: 18 }}>
          <Text style={{ fontWeight: "600" }}>Also possible: </Text>
          <Marks text={decision.instead.join(" · ")} theme={theme} />
        </Text>
      </View>
    </View>
  );
}

/** In the overview. The earlier ones fold, but for one with a comment that waits. */
export function DecisionsPart(props: Props) {
  const list = useDecisions(props.agentId);
  const { comments } = useComments(props.agentId);
  if (!list.length) return null;
  const noted = new Set(comments.flatMap(({ reply, sentAt }) => (sentAt ? [] : [reply])));
  const out = list.filter((one, index) => index < SHOWN || noted.has(replyOfDecision(one)));
  const card = (decision: Decision) => (
    <DecisionCard key={decision.id} decision={decision} {...props} />
  );
  const earlier = list.filter((one) => !out.includes(one));
  return (
    <InView.Provider value="overview">
      <View style={{ gap: APART, maxWidth: 720 }}>
        <Heading icon={ICON} title={TITLE} theme={props.theme} />
        {out.map(card)}
        {earlier.length ? (
          <PutAway
            icon="History"
            title="Earlier"
            inset={0}
            gap={APART}
            rows={earlier.map(card)}
            theme={props.theme}
            compact={props.compact}
          />
        ) : null}
      </View>
    </InView.Provider>
  );
}

/**
 * Above the message box, where a comment on one of them goes. It asks for nothing: it has no colour,
 * no light, and no movement.
 */
export function DecidedPill({ agentId, openPopover }: PluginComposerPillItemProps) {
  const { length } = useDecisions(agentId);
  if (!length) return null;
  return (
    <ComposerPill
      icon={ICON}
      label={`${length} decided`}
      title="What the agent chose for you without asking"
      onPress={() => openPopover(Decided)}
    />
  );
}

function Decided({ agentId, workspaceId, theme, layout, close }: PluginComposerPillPopoverProps) {
  const list = useDecisions(agentId);
  const layoutOf = useWorkspaceLayout(workspaceId);
  const { compact } = layout;
  const cards = (
    <View style={{ gap: APART }}>
      {/* On a phone, the sheet that holds the popover has its own title. */}
      {compact ? null : (
        <Heading icon={ICON} title={TITLE} theme={theme}>
          <IconButton
            icon="PanelRightOpen"
            label="Open the overview beside the chat"
            theme={theme}
            onPress={() => {
              layoutOf.open(
                { panelId: "overview", params: { agentId } },
                { placement: { type: "beside" } },
              );
              close();
            }}
          />
        </Heading>
      )}
      {list.map((decision) => (
        <DecisionCard key={decision.id} decision={decision} {...{ agentId, theme, compact }} />
      ))}
    </View>
  );
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1 }}
      contentContainerStyle={{ padding: 12, paddingTop: 8 }}
    >
      <InView.Provider value="decided">
        {compact ? <InASheet>{cards}</InASheet> : cards}
      </InView.Provider>
    </ScrollView>
  );
}

/** In the chat, where the agent made it. */
export function DecisionRow({
  item,
  theme,
  agentId,
  layout,
  timestamp,
}: PluginTimelineItemProps<z.output<typeof decisionInput>>) {
  const stored = useDecisions(agentId).find((one) => one.decision === item.data.decision);
  const at = stored?.at ?? new Date(timestamp).toISOString();
  // One that another took the place of is still said here, in the words that it had.
  const decision = stored ?? { ...item.data, id: versionOf("", item.data.decision), at };
  return (
    <View style={{ marginVertical: 8 }}>
      <DecisionCard
        decision={decision}
        agentId={agentId}
        theme={theme}
        compact={layout.compact}
        head={
          <View style={{ flexDirection: "row" }}>
            <Eyebrow theme={theme} kind={TITLE} icon={ICON} state="quiet" at={at} />
          </View>
        }
      />
    </View>
  );
}
