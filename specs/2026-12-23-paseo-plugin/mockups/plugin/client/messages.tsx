import type {
  PluginChatFooterItemProps,
  PluginComposerPillItemProps,
  PluginComposerPillPopoverProps,
  PluginTimelineItemProps,
} from "@getpaseo/plugin/client";
import { useAgent, useWorkspaceLayout } from "@getpaseo/plugin/client";
import { ComposerPill, Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import { Animated, AppState, Dimensions, Pressable, Text, View } from "react-native";
import type { z } from "zod";
import type { askInput, messageInput } from "../shared/inbox";
import { useBreath } from "./breath";
import { IconButton } from "./controls";
import { Dot } from "./dot";
import { type Entry, useInbox } from "./inbox";
import { dotColor, type Press, size, thin, type Theme } from "./look";
import { Marks } from "./marks";
import { Card, QuestionBody } from "./question";
import { Paragraphs } from "./reply";
import { Smooth } from "./smooth";
import { age } from "./state";

/** How long something is on screen before it counts as seen. */
const READ_AFTER = 1500;
/** The message box covers this much of the window's bottom. */
const COVERED = 160;

/** Marks it seen once it was on screen for a while, with the app in front. */
function useSeen(entry: Entry | undefined, markSeen: (ids: readonly string[]) => Promise<void>) {
  const card = useRef<View>(null);
  const id = entry && !entry.seen ? entry.item.id : null;
  useEffect(() => {
    if (!id) return;
    const timer = setInterval(() => {
      card.current?.measureInWindow((_x, top, _width, height) => {
        const shown =
          height > 0 && top + height > 0 && top < Dimensions.get("window").height - COVERED;
        if (shown && AppState.currentState === "active") void markSeen([id]);
      });
    }, READ_AFTER);
    return () => clearInterval(timer);
  }, [id, markSeen]);
  return card;
}

/** What the agent said to the user while it went on working, where it said it. */
export function MessageCard({
  item,
  theme,
  agentId,
  layout,
  timestamp,
}: PluginTimelineItemProps<z.output<typeof messageInput>>) {
  const { about, message } = item.data;
  const { inbox, markSeen } = useInbox(agentId);
  const entry = inbox.find((one) => one.item.kind === "message" && one.item.message === message);
  const card = useSeen(entry, markSeen);
  return (
    <View ref={card} style={{ marginVertical: 8 }}>
      <Card state={entry && !entry.seen ? "ready" : "quiet"} theme={theme}>
        <View style={{ gap: 8 }}>
          <Head
            theme={theme}
            kind="For you"
            state={entry && !entry.seen ? "ready" : "quiet"}
            title={about}
            at={entry?.item.at ?? new Date(timestamp).toISOString()}
          />
          <Paragraphs
            text={message}
            ready
            theme={theme}
            agentId={agentId}
            compact={layout.compact}
          />
        </View>
      </Card>
    </View>
  );
}

/** A question in the chat, where it was asked: the same card as in the inbox. */
export function QuestionCard({
  item,
  theme,
  agentId,
  layout,
  timestamp,
}: PluginTimelineItemProps<z.output<typeof askInput>>) {
  const { inbox, markSeen, answer } = useInbox(agentId);
  const entry = inbox.findLast(
    (one) => one.item.kind === "question" && one.item.question === item.data.question,
  );
  const card = useSeen(entry, markSeen);
  const atTheEnd = useTurnOver(agentId) && entry?.waits;
  return (
    <View ref={card} style={{ marginVertical: 8 }}>
      <Card state={entry?.waits ? "needs" : "quiet"} theme={theme}>
        <View style={{ gap: 12 }}>
          <Head
            theme={theme}
            kind={entry?.waits ? "Needs you" : "Question"}
            state={entry?.waits ? "needs" : "quiet"}
            title={item.data.question}
            at={entry?.item.at ?? new Date(timestamp).toISOString()}
          />
          {atTheEnd ? (
            <Text style={{ color: theme.colors.foregroundMuted, fontSize: size(theme).base }}>
              It waits at the end of the chat.
            </Text>
          ) : (
            <QuestionBody
              asked={item.data}
              entry={entry}
              answer={answer}
              theme={theme}
              agentId={agentId}
              compact={layout.compact}
            />
          )}
        </View>
      </Card>
    </View>
  );
}

const useTurnOver = (agentId: string) =>
  useAgent(agentId, (agent) => agent.status !== "running" && agent.status !== "initializing");

/**
 * Paseo folds a finished turn down to its last reply, with the cards above in the fold. What still
 * waits for the user then stands under that reply.
 */
export function StillWaits({ agentId, theme, layout }: PluginChatFooterItemProps) {
  const over = useTurnOver(agentId);
  return over ? (
    <FoldedEntries
      agentId={agentId}
      theme={theme}
      compact={layout.compact}
      only="waiting"
      above={16}
    />
  ) : null;
}

export function Head({
  theme,
  kind,
  state,
  title,
  at,
}: {
  theme: Theme;
  kind: string;
  state: "needs" | "ready" | "quiet";
  title: string;
  at: string;
}) {
  const { small, base } = size(theme);
  const note = { color: theme.colors.foregroundMuted, fontSize: small, lineHeight: 16 };
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <View
          style={{
            width: 8,
            height: 8,
            borderRadius: 4,
            ...(state === "quiet"
              ? { borderWidth: 1.5, borderColor: thin(theme.colors.foregroundMuted, 0.6) }
              : { backgroundColor: dotColor(theme, state) }),
          }}
        />
        <Text style={{ ...note, flex: 1 }}>{kind}</Text>
        <Text style={note}>{age(at, Date.now())}</Text>
      </View>
      <Text
        selectable
        accessibilityRole="header"
        style={{
          color: theme.colors.foreground,
          fontSize: base + 1,
          lineHeight: 22,
          fontWeight: "600",
        }}
      >
        <Marks text={title} theme={theme} />
      </Text>
    </View>
  );
}

/** The session's inbox, above the message box: lit while something in it waits. */
export function InboxPill({ agentId, theme, openPopover }: PluginComposerPillItemProps) {
  const { inbox } = useInbox(agentId);
  const light = useBreath(inbox.some((entry) => !entry.seen));
  if (!inbox.length) return null;
  const waiting = inbox.filter((entry) => entry.waits).length;
  const fresh = inbox.filter((entry) => entry.item.kind === "message" && !entry.seen).length;
  const color = waiting ? dotColor(theme, "needs") : fresh ? dotColor(theme, "ready") : null;
  const label = waiting
    ? `${waiting} question${waiting > 1 ? "s" : ""}${fresh ? `, ${fresh} new` : ""}`
    : fresh
      ? `${fresh} new for you`
      : "Inbox";
  return (
    <View>
      <ComposerPill
        icon={color ? { svg: LIT.replaceAll("currentColor", color) } : "Inbox"}
        label={label}
        title="What the agent told you and asked you in this session"
        onPress={() => openPopover(Inbox)}
      />
      {color ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: thin(color, 0.8),
            backgroundColor: thin(color, 0.14),
          }}
        />
      ) : null}
      {/* The light stays inside: the message box cuts what leaves the pill. */}
      {color ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            borderRadius: 20,
            opacity: light,
            boxShadow: `inset 0 0 12px 1px ${thin(color, 0.65)}`,
          }}
        />
      ) : null}
    </View>
  );
}
const LIT = `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="6" fill="currentColor"/></svg>`;

function Inbox({ agentId, workspaceId, theme, layout, close }: PluginComposerPillPopoverProps) {
  const layoutOf = useWorkspaceLayout(workspaceId);
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingTop: 10 }}>
      {/* A phone's sheet has its own title, and the pill beside this one opens the overview. */}
      {layout.compact ? null : (
        <View style={{ flexDirection: "row", alignItems: "center", paddingBottom: 6 }}>
          <Text
            accessibilityRole="header"
            style={{ flex: 1, color: theme.colors.foregroundMuted, fontSize: size(theme).small }}
          >
            Inbox
          </Text>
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
        </View>
      )}
      <Entries agentId={agentId} theme={theme} compact={layout.compact} />
    </ScrollView>
  );
}

const stateOfEntry = (entry: Entry) =>
  entry.waits ? "needs" : entry.seen || entry.item.kind === "question" ? "quiet" : "ready";
const ORDER = ["needs", "ready", "quiet"];
/** Questions that wait, then what was not read yet, then the rest, each newest first. */
const sorted = (inbox: readonly Entry[]) =>
  inbox
    .toReversed()
    .sort((a, b) => ORDER.indexOf(stateOfEntry(a)) - ORDER.indexOf(stateOfEntry(b)));
const titleOf = ({ item }: Entry) => (item.kind === "question" ? item.question : item.about);

interface EntriesProps {
  agentId: string;
  theme: Theme;
  compact: boolean;
}

function Body({
  entry,
  answer,
  ...rest
}: EntriesProps & { entry: Entry; answer: ReturnType<typeof useInbox>["answer"] }) {
  const { item } = entry;
  return item.kind === "question" ? (
    <QuestionBody asked={item} entry={entry} answer={answer} {...rest} />
  ) : (
    <Paragraphs text={item.message} ready {...rest} />
  );
}

/** The inbox, open from end to end. */
function Entries(props: EntriesProps) {
  const { inbox, markSeen, answer } = useInbox(props.agentId);
  const key = inbox.flatMap((entry) => (entry.seen ? [] : entry.item.id)).join();
  useEffect(() => {
    if (!key) return;
    // They stay lit for a moment, so that the eye finds what is new.
    const timer = setTimeout(() => {
      if (AppState.currentState === "active") void markSeen(key.split(","));
    }, READ_AFTER);
    return () => clearTimeout(timer);
  }, [key, markSeen]);
  return (
    <View style={{ gap: 22 }}>
      {sorted(inbox).map((entry) => (
        <View key={entry.item.id} style={{ gap: 8 }}>
          <Head
            theme={props.theme}
            state={stateOfEntry(entry)}
            kind={
              entry.waits ? "Needs you" : entry.item.kind === "question" ? "Question" : "For you"
            }
            title={titleOf(entry)}
            at={entry.item.at}
          />
          <Body entry={entry} answer={answer} {...props} />
        </View>
      ))}
    </View>
  );
}

/** The same, a line each, for the overview: a press opens one, and then it counts as read. */
export function FoldedEntries({
  only,
  above = 0,
  ...props
}: EntriesProps & { only?: "waiting"; above?: number }) {
  const { inbox, markSeen, answer } = useInbox(props.agentId);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  // What is open stays, though reading it means that it no longer waits.
  const shown = only
    ? inbox.filter((entry) => stateOfEntry(entry) !== "quiet" || open.has(entry.item.id))
    : inbox;
  if (!shown.length) return null;
  const { theme } = props;
  const { colors } = theme;
  const { small, base } = size(theme);
  return (
    <View style={{ gap: 8, paddingTop: above }}>
      {sorted(shown).map((entry) => {
        const { id, at } = entry.item;
        const on = open.has(id);
        const state = stateOfEntry(entry);
        return (
          <View
            key={id}
            style={{
              borderRadius: 10,
              borderWidth: 1,
              borderColor: state === "quiet" ? colors.border : thin(dotColor(theme, state), 0.5),
              backgroundColor: colors.surface1,
              overflow: "hidden",
            }}
          >
            <Pressable
              accessibilityRole="button"
              aria-expanded={on}
              onPress={() => {
                const next = new Set(open);
                if (on) next.delete(id);
                else next.add(id);
                setOpen(next);
                if (!on && !entry.seen) void markSeen([id]);
              }}
              style={({ hovered }: Press) => ({
                flexDirection: "row",
                gap: 8,
                padding: 12,
                backgroundColor: hovered ? thin(colors.foreground, 0.04) : "transparent",
              })}
            >
              <View style={{ paddingTop: 2 }}>
                <Dot state={state} theme={theme} />
              </View>
              <Text
                style={{
                  flex: 1,
                  color: colors.foreground,
                  fontSize: base,
                  lineHeight: 20,
                  fontWeight: state === "quiet" ? "400" : "600",
                }}
              >
                <Marks text={titleOf(entry)} theme={theme} />
              </Text>
              <Text style={{ color: colors.foregroundMuted, fontSize: small, lineHeight: 20 }}>
                {age(at, Date.now())}
              </Text>
              <View style={{ paddingTop: 3 }}>
                <Icon
                  name={on ? "ChevronDown" : "ChevronRight"}
                  size={14}
                  color={colors.foregroundMuted}
                />
              </View>
            </Pressable>
            <Smooth>
              {on ? (
                <View style={{ paddingHorizontal: 14, paddingTop: 4, paddingBottom: 14 }}>
                  <Body entry={entry} answer={answer} {...props} />
                </View>
              ) : null}
            </Smooth>
          </View>
        );
      })}
    </View>
  );
}
