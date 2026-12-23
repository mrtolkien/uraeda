import type {
  PluginChatFooterItemProps,
  PluginComposerPillItemProps,
  PluginComposerPillPopoverProps,
  PluginTimelineItemProps,
} from "@getpaseo/plugin/client";
import { useAgent, useWorkspaceLayout } from "@getpaseo/plugin/client";
import { ComposerPill, Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Animated, AppState, Dimensions, Pressable, Text, View } from "react-native";
import type { z } from "zod";
import type { askInput, messageInput } from "../shared/inbox.ts";
import { plain } from "./blocks.ts";
import { useBreath } from "./breath.ts";
import { Button, IconButton } from "./controls.tsx";
import { Heading } from "./heading.tsx";
import { InView } from "./comments.ts";
import { type Entry, useInbox } from "./inbox.ts";
import { dotColor, inkColor, type Press, thin, type Theme, type } from "./look.ts";
import { Marks } from "./marks.tsx";
import { Card, QuestionBody } from "./question.tsx";
import { Paragraphs } from "./reply.tsx";
import { InSheet, Sheet, useSheets } from "./sheet.tsx";
import { Smooth } from "./smooth.tsx";
import { age } from "./state.ts";
import { holdTop } from "./web.ts";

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
        <View style={{ gap: 10 }}>
          <Head
            theme={theme}
            kind="For you"
            icon="MessageCircle"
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
        <View style={{ gap: 18 }}>
          <Head
            theme={theme}
            kind={entry?.waits ? "Needs you" : "Question"}
            icon="CircleHelp"
            state={entry?.waits ? "needs" : "quiet"}
            title={item.data.question}
            at={entry?.item.at ?? new Date(timestamp).toISOString()}
          />
          {atTheEnd ? (
            <Text
              style={{ color: theme.colors.foregroundMuted, fontSize: type(theme).body.fontSize }}
            >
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
  return <Waiting agentId={agentId} theme={theme} compact={layout.compact} over={over === true} />;
}

type Rank = "needs" | "ready" | "quiet";

/** What it is, in the colour of what it asks, and since when. */
function Eyebrow({
  theme,
  kind,
  icon,
  state,
  at,
}: {
  theme: Theme;
  kind: string;
  icon: string;
  state: Rank;
  at: string;
}) {
  const look = type(theme);
  const ink = inkColor(theme, state);
  return (
    <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Icon name={icon} size={14} color={ink} />
      <Text style={{ ...look.meta, flex: 1, color: ink, fontWeight: "600" }}>{kind}</Text>
      <Text style={look.fact}>{age(at, Date.now())}</Text>
    </View>
  );
}

export function Head({
  title,
  ...rest
}: {
  theme: Theme;
  kind: string;
  icon: string;
  state: Rank;
  title: string;
  at: string;
}) {
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row" }}>
        <Eyebrow {...rest} />
      </View>
      <Text selectable accessibilityRole="header" style={type(rest.theme).title}>
        <Marks text={title} theme={rest.theme} />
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
            boxShadow: `inset 0 0 5px ${thin(color, 0.8)}`,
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
    <InSheet.Provider value={layout.compact}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 12, paddingTop: 8 }}
      >
        <InboxPart agentId={agentId} theme={theme} compact={layout.compact} alone>
          {/* On a phone, the pill beside this one opens the overview. */}
          {layout.compact ? null : (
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
          )}
        </InboxPart>
      </ScrollView>
    </InSheet.Provider>
  );
}

const rankOf = (entry: Entry): Rank =>
  entry.waits ? "needs" : entry.seen || entry.item.kind === "question" ? "quiet" : "ready";
const titleOf = ({ item }: Entry) => (item.kind === "question" ? item.question : item.about);
const kindOf = ({ waits, item }: Entry) =>
  waits ? "Needs you" : item.kind === "question" ? "Question" : "For you";
const iconOf = ({ item }: Entry) => (item.kind === "question" ? "CircleHelp" : "MessageCircle");
/** A question comes before what is only to read, and then the newest. */
const byNeed = (inbox: readonly Entry[]) =>
  inbox
    .toReversed()
    .sort((a, b) => Number(b.item.kind === "question") - Number(a.item.kind === "question"));

interface EntriesProps {
  agentId: string;
  theme: Theme;
  compact: boolean;
}

function Body({
  entry,
  answer,
  view,
  ...rest
}: EntriesProps & Pick<EntryProps, "entry" | "answer" | "view">) {
  const { item } = entry;
  return (
    <InView.Provider value={view}>
      {item.kind === "question" ? (
        <QuestionBody asked={item} entry={entry} answer={answer} {...rest} />
      ) : (
        <Paragraphs text={item.message} ready {...rest} />
      )}
    </InView.Provider>
  );
}

/** What is open: a card stays one while it is open, though reading it means that it no longer waits. */
type Opened = ReadonlyMap<string, "card" | "row">;

function useOpened(start: () => Opened) {
  const [opened, setOpened] = useState(start);
  const turn = (id: string, as: "card" | "row") => {
    const next = new Map(opened);
    if (!next.delete(id)) next.set(id, as);
    setOpened(next);
  };
  return { opened, turn };
}

/** What waits is a card. What was read is a line, and what was put away is folded under them. */
export function InboxPart({
  alone = false,
  children,
  ...props
}: EntriesProps & {
  /** In the popover, one thing that waits is open from the start. */
  alone?: boolean;
  children?: ReactNode;
}) {
  const { theme } = props;
  const view = alone ? "inbox" : "overview";
  const { inbox, archive, markSeen, answer } = useInbox(props.agentId);
  const first = inbox.filter((entry) => rankOf(entry) !== "quiet");
  const { opened, turn } = useOpened(() =>
    alone && first.length === 1 ? new Map([[first[0]!.item.id, "card"]]) : new Map(),
  );
  const only = alone && first.length === 1 && !first[0]!.seen ? first[0]!.item.id : null;
  useEffect(() => {
    if (!only || !opened.has(only)) return;
    // It stays lit for a moment, so that the eye finds what is new.
    const timer = setTimeout(() => {
      if (AppState.currentState === "active") void markSeen([only]);
    }, READ_AFTER);
    return () => clearTimeout(timer);
  }, [markSeen, only, opened]);
  const isCard = (entry: Entry) =>
    rankOf(entry) !== "quiet" || opened.get(entry.item.id) === "card";
  const kept = inbox.filter((entry) => !entry.archived);
  const cards = byNeed(kept.filter(isCard));
  const past = kept.filter((entry) => !isCard(entry)).toReversed();
  const away = inbox.filter((entry) => entry.archived).toReversed();
  const row = (entry: Entry) => (
    <PastRow
      key={entry.item.id}
      entry={entry}
      open={opened.has(entry.item.id)}
      turn={() => turn(entry.item.id, "row")}
      archive={() => void archive([entry.item.id], !entry.archived)}
      answer={answer}
      view={view}
      {...props}
    />
  );
  // On a phone, the sheet that holds the popover has its own title.
  const titled = !(alone && props.compact);
  const archiveRead =
    past.length > 1 ? <ArchiveRead past={past} archive={archive} theme={theme} /> : null;
  return (
    <View style={{ gap: 8 }}>
      {titled ? (
        <Heading icon="Inbox" title="Inbox" theme={theme}>
          {archiveRead}
          {children}
        </Heading>
      ) : null}
      <Smooth>
        <View style={{ gap: 8 }}>
          {cards.map((entry) => (
            <WaitingCard
              key={entry.item.id}
              entry={entry}
              open={opened.has(entry.item.id)}
              turn={() => {
                if (!opened.has(entry.item.id) && !entry.seen) void markSeen([entry.item.id]);
                turn(entry.item.id, "card");
              }}
              archive={() => void archive([entry.item.id], true)}
              answer={answer}
              view={view}
              {...props}
            />
          ))}
          {past.length ? (
            <View>
              {titled || !archiveRead ? null : (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    paddingLeft: 8,
                    paddingRight: 6,
                  }}
                >
                  <Text style={{ ...type(theme).meta, flex: 1 }}>Read</Text>
                  {archiveRead}
                </View>
              )}
              {past.map(row)}
            </View>
          ) : null}
          {kept.length ? null : (
            <Text style={{ ...type(theme).quiet, padding: 8 }}>Nothing waits here.</Text>
          )}
        </View>
      </Smooth>
      {away.length ? <PutAway {...props} rows={away.map(row)} /> : null}
    </View>
  );
}

function ArchiveRead({
  past,
  archive,
  theme,
}: {
  past: readonly Entry[];
  archive: ReturnType<typeof useInbox>["archive"];
  theme: Theme;
}) {
  const ids = past.map((entry) => entry.item.id);
  return (
    <IconButton
      icon="ArchiveX"
      label="Archive all that was read"
      theme={theme}
      onPress={() => void archive(ids, true)}
    />
  );
}

/** The inbox's archive, folded under what is kept. */
function PutAway({ rows, theme, compact }: EntriesProps & { rows: readonly ReactNode[] }) {
  const [open, setOpen] = useState(false);
  const { colors } = theme;
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        style={({ hovered }: Press) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          minHeight: compact ? 44 : 30,
          paddingHorizontal: 8,
          borderRadius: 7,
          backgroundColor: hovered ? thin(colors.foreground, 0.05) : "transparent",
        })}
      >
        <Icon name="Archive" size={14} color={colors.foregroundMuted} />
        <Text style={{ ...type(theme).meta, flex: 1 }}>Archived</Text>
        <Text style={type(theme).fact}>{rows.length}</Text>
        <Icon
          name={open ? "ChevronDown" : "ChevronRight"}
          size={14}
          color={colors.foregroundMuted}
        />
      </Pressable>
      <Smooth>{open ? <View style={{ paddingLeft: 22 }}>{rows}</View> : null}</Smooth>
    </View>
  );
}

interface EntryProps extends EntriesProps {
  entry: Entry;
  /** Which view it is in: a field opens in that one alone. */
  view: "inbox" | "overview" | "waiting";
  open: boolean;
  turn(): void;
  archive(): void;
  answer: ReturnType<typeof useInbox>["answer"];
}

function WaitingCard({ entry, open, turn, archive, answer, ...props }: EntryProps) {
  const { theme } = props;
  const { colors } = theme;
  const look = type(theme);
  const state = rankOf(entry);
  const { item } = entry;
  const card = useRef<View>(null);
  return (
    <View
      ref={card}
      style={{
        borderRadius: 10,
        borderWidth: 1,
        borderColor: state === "quiet" ? colors.border : thin(dotColor(theme, state), 0.5),
        backgroundColor: state === "quiet" ? colors.surface1 : thin(dotColor(theme, state), 0.06),
        overflow: "hidden",
      }}
    >
      <Pressable
        accessibilityRole="button"
        aria-expanded={open}
        accessibilityLabel={`${kindOf(entry)}: ${titleOf(entry)}`}
        onPress={() => {
          if (!open) holdTop(card.current);
          turn();
        }}
        style={({ hovered }: Press) => ({
          gap: 4,
          padding: 14,
          backgroundColor: hovered && !open ? thin(colors.foreground, 0.04) : "transparent",
        })}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Eyebrow
            theme={theme}
            kind={kindOf(entry)}
            icon={iconOf(entry)}
            state={state}
            at={item.at}
          />
          <Icon
            name={open ? "ChevronDown" : "ChevronRight"}
            size={15}
            color={colors.foregroundMuted}
          />
        </View>
        <Text style={open ? look.title : look.h3}>
          <Marks text={titleOf(entry)} theme={theme} />
        </Text>
        {open ? null : (
          <Text numberOfLines={2} style={look.quiet}>
            {plain(item.kind === "question" ? item.why : item.message)}
          </Text>
        )}
      </Pressable>
      <Smooth>
        {open ? (
          <View style={{ paddingHorizontal: 14, paddingTop: 4, paddingBottom: 14 }}>
            <Body entry={entry} answer={answer} {...props} />
          </View>
        ) : null}
      </Smooth>
      {open && !entry.waits ? (
        <View
          style={{ flexDirection: "row", justifyContent: "flex-end", padding: 8, paddingTop: 0 }}
        >
          <Button
            icon="Archive"
            label="Archive"
            theme={theme}
            tall={props.compact}
            onPress={archive}
          />
        </View>
      ) : null}
    </View>
  );
}

/** A line: it was read, and it is there to be found again. */
function PastRow({ entry, open, turn, archive, answer, ...props }: EntryProps) {
  const { theme, compact } = props;
  const { colors } = theme;
  const look = type(theme);
  const [over, setOver] = useState(false);
  const answered = entry.item.kind === "question" && entry.answer;
  return (
    <View onPointerEnter={() => setOver(true)} onPointerLeave={() => setOver(false)}>
      <Pressable
        accessibilityRole="button"
        aria-expanded={open}
        onPress={turn}
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          minHeight: compact ? 44 : 30,
          paddingLeft: 8,
          paddingRight: compact ? 48 : 8,
          borderRadius: 7,
          backgroundColor: over || open ? thin(colors.foreground, 0.05) : "transparent",
        }}
      >
        <Icon
          name={answered ? "CircleCheck" : iconOf(entry)}
          size={14}
          color={colors.foregroundMuted}
        />
        <Text
          numberOfLines={open ? undefined : 1}
          style={{
            ...look.quiet,
            flex: 1,
            fontSize: look.quiet.fontSize - (compact ? 0 : 1),
            color: open ? colors.foreground : colors.foregroundMuted,
            fontWeight: open ? "600" : "400",
            paddingVertical: open ? 5 : 0,
          }}
        >
          <Marks text={titleOf(entry)} theme={theme} />
        </Text>
        <Text style={{ ...look.fact, opacity: over && !compact ? 0 : 1 }}>
          {age(entry.item.at, Date.now())}
        </Text>
      </Pressable>
      {over || compact ? (
        <View style={{ position: "absolute", right: compact ? 6 : 3, top: compact ? 8 : 1 }}>
          <IconButton
            icon={entry.archived ? "ArchiveRestore" : "Archive"}
            label={entry.archived ? `Take back ${titleOf(entry)}` : `Archive ${titleOf(entry)}`}
            theme={theme}
            onPress={archive}
          />
        </View>
      ) : null}
      <Smooth>
        {open ? (
          <View style={{ paddingLeft: compact ? 10 : 30, paddingRight: 10, paddingVertical: 10 }}>
            <Body entry={entry} answer={answer} {...props} />
          </View>
        ) : null}
      </Smooth>
    </View>
  );
}

/** Under the last reply of a turn: only what still waits. */
function Waiting({ over, ...props }: EntriesProps & { over: boolean }) {
  const { inbox, archive, markSeen, answer } = useInbox(props.agentId);
  const { opened, turn } = useOpened(() => new Map());
  const sheets = useSheets(props.compact);
  const [reading, setReading] = useState<string | null>(null);
  const shown = byNeed(
    inbox.filter(
      (entry) => !entry.archived && (rankOf(entry) !== "quiet" || opened.has(entry.item.id)),
    ),
  );
  const press = ({ item: { id }, seen }: Entry) => {
    if (!opened.has(id) && !seen) void markSeen([id]);
    if (sheets) setReading(id);
    else turn(id, "card");
  };
  return (
    <>
      {over && shown.length ? (
        <View style={{ gap: 8, paddingTop: 16, paddingHorizontal: 8 }}>
          {shown.map((entry) => (
            <WaitingCard
              key={entry.item.id}
              entry={entry}
              open={opened.has(entry.item.id)}
              turn={() => press(entry)}
              archive={() => void archive([entry.item.id], true)}
              answer={answer}
              view="waiting"
              {...props}
            />
          ))}
        </View>
      ) : null}
      {/* It stays open when the next turn starts, since the user may still be reading. */}
      <Reader
        entry={inbox.find((entry) => entry.item.id === reading)}
        close={() => setReading(null)}
        archive={(id) => void archive([id], true)}
        answer={answer}
        {...props}
      />
    </>
  );
}

/** One thing of the inbox in a sheet of its own. */
function Reader({
  entry,
  close,
  archive,
  answer,
  ...props
}: EntriesProps &
  Pick<EntryProps, "answer"> & {
    entry: Entry | undefined;
    close(): void;
    archive(id: string): void;
  }) {
  const { theme } = props;
  return (
    <Sheet title={entry ? kindOf(entry) : ""} open={entry !== undefined} close={close}>
      {entry ? (
        <>
          <Text style={type(theme).title}>
            <Marks text={titleOf(entry)} theme={theme} />
          </Text>
          <Body
            entry={entry}
            answer={async (...answered) => {
              await answer(...answered);
              close();
            }}
            view="waiting"
            {...props}
          />
          {entry.waits ? null : (
            <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
              <Button
                icon="Archive"
                label="Archive"
                theme={theme}
                tall
                onPress={() => {
                  archive(entry.item.id);
                  close();
                }}
              />
            </View>
          )}
        </>
      ) : null}
    </Sheet>
  );
}
