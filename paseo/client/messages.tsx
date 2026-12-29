import type {
  PluginChatFooterItemProps,
  PluginComposerPillItemProps,
  PluginComposerPillPopoverProps,
  PluginTimelineItemProps,
} from "@getpaseo/plugin/client";
import { useAgent, useWorkspaceLayout } from "@getpaseo/plugin/client";
import { ComposerPill, Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Animated, Pressable, Text, View } from "react-native";
import type { z } from "zod";
import type { askInput, messageInput } from "../shared/inbox.ts";
import { isIn, readReplies } from "../shared/final.ts";
import { readTurn } from "../shared/turn.ts";
import { inOneLine } from "./answers.ts";
import { plain } from "./blocks.ts";
import { useBreath } from "./breath.ts";
import { Button, IconButton } from "./controls.tsx";
import { findCard, useEnd, useFound } from "./find-card.ts";
import { Heading } from "./heading.tsx";
import { ChatSheets } from "./chat-sheets.tsx";
import { InView } from "./comments.ts";
import { type Entry, useInbox } from "./inbox.ts";
import { cardColor, dotColor, inkColor, type Press, thin, type Theme, type } from "./look.ts";
import { Marks } from "./marks.tsx";
import { Card, QuestionBody } from "./question.tsx";
import { Paragraphs } from "./reply.tsx";
import { Ring } from "./ring.tsx";
import { Sheet, useSheets } from "./sheet.tsx";
import { Smooth } from "./smooth.tsx";
import { age, NOT_SENT } from "./state.ts";
import { bringInView, followsPage, holdTop } from "./web.ts";
import { holdCard, isAt, putAt, type Spot, takePlace } from "./web-place.ts";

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
  const { card, ring } = useFound(agentId, entry?.item.id ?? null);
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
          {entry && !entry.seen ? (
            <Foot>
              <ReadButton
                theme={theme}
                compact={layout.compact}
                press={() => void markSeen([entry.item.id])}
              />
            </Foot>
          ) : null}
        </View>
      </Card>
      <Ring light={ring} theme={theme} />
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
  const { inbox } = useInbox(agentId);
  const entry = inbox.findLast(
    (one) => one.item.kind === "question" && one.item.question === item.data.question,
  );
  const atTheEnd = useTurnOver(agentId) && entry?.waits;
  const light = entry ? lightOf(entry) : "quiet";
  const { card, ring } = useFound(agentId, atTheEnd ? null : (entry?.item.id ?? null));
  return (
    <View ref={card} style={{ marginVertical: 8 }}>
      <Card state={light} theme={theme}>
        <View style={{ gap: 18 }}>
          <Head
            theme={theme}
            kind={entry ? kindOf(entry) : "Question"}
            icon="CircleHelp"
            state={light}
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
              theme={theme}
              agentId={agentId}
              compact={layout.compact}
            />
          )}
        </View>
      </Card>
      <Ring light={ring} theme={theme} />
    </View>
  );
}

/** What can be done with a card, under it. */
function Foot({ children }: { children: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>{children}</View>
  );
}

/** Only the user says that something is read: being on screen, or open, does not. */
function ReadButton({ theme, compact, press }: { theme: Theme; compact: boolean; press(): void }) {
  return (
    <Button strong icon="Check" label="Mark as read" theme={theme} tall={compact} onPress={press} />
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
export function Eyebrow({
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
  const waiting = inbox.filter((entry) => rankOf(entry) === "needs" && !entry.placed).length;
  const fresh = inbox.filter((entry) => rankOf(entry) === "ready").length;
  const light = useBreath(waiting + fresh > 0);
  if (!inbox.length) return null;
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

/** The list alone: what is pressed in it is read in the chat. */
function Inbox({ agentId, workspaceId, theme, layout, close }: PluginComposerPillPopoverProps) {
  const layoutOf = useWorkspaceLayout(workspaceId);
  const { compact } = layout;
  const find = (id: string) => {
    close();
    // On a phone, the list is a sheet, which leaves before the chat can move or open another.
    if (compact) setTimeout(() => findCard(agentId, id), SHEET_LEAVES);
    else findCard(agentId, id);
  };
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1 }}
      contentContainerStyle={{ padding: 12, paddingTop: 8 }}
    >
      <InboxPart agentId={agentId} theme={theme} compact={compact} find={find}>
        {/* On a phone, the pill beside this one opens the overview. */}
        {compact ? null : (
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
  );
}
const SHEET_LEAVES = 350;

const rankOf = (entry: Entry): Rank =>
  entry.waits ? "needs" : entry.seen || entry.item.kind === "question" ? "quiet" : "ready";
const titleOf = ({ item }: Entry) => (item.kind === "question" ? item.question : item.about);
const kindOf = ({ waits, placed, item }: Entry) =>
  waits ? (placed ? NOT_SENT : "Needs you") : item.kind === "question" ? "Question" : "For you";
const iconOf = ({ item }: Entry) => (item.kind === "question" ? "CircleHelp" : "MessageCircle");
/** A question comes before what is only to read, and then the newest. */
const byNeed = (inbox: readonly Entry[]) =>
  inbox
    .toReversed()
    .sort((a, b) => Number(b.item.kind === "question") - Number(a.item.kind === "question"));

/** Its colour: an answer in the message box leaves the question no more to ask. */
const lightOf = (entry: Entry): Rank => (entry.placed ? "quiet" : rankOf(entry));

interface EntriesProps {
  agentId: string;
  theme: Theme;
  compact: boolean;
}

function Body({
  entry,
  answered,
  begun,
  view,
  ...rest
}: EntriesProps & Pick<EntryProps, "entry" | "view"> & Pick<WaitingProps, "begun" | "answered">) {
  const { item } = entry;
  return (
    <InView.Provider value={view}>
      {item.kind === "question" ? (
        <QuestionBody asked={item} entry={entry} begun={begun} answered={answered} {...rest} />
      ) : (
        <Paragraphs text={item.message} ready {...rest} />
      )}
    </InView.Provider>
  );
}

/** What the user opened or began to answer, which stays as it is until they shut it, and what they shut. */
/** `begun`: an answer was picked or written in it. */
type Opened = ReadonlyMap<string, "card" | "row" | "shut" | "begun">;

/** What is pressed opens. In the chat, a question is open from the start while it waits. */
function useOpened(inChat: boolean) {
  const [opened, setOpened] = useState<Opened>(new Map());
  const isOpen = ({ item, waits }: Entry) =>
    opened.has(item.id) ? opened.get(item.id) !== "shut" : inChat && waits;
  const put = (id: string, as: "card" | "row" | "shut" | "begun") =>
    setOpened((now) => (now.get(id) === as ? now : new Map(now).set(id, as)));
  const turn = (entry: Entry, as: "card" | "row") =>
    put(entry.item.id, isOpen(entry) ? "shut" : as);
  return { opened, isOpen, put, turn };
}

/** What waits is a card. What was read is a line, and what was put away is folded under them. */
export function InboxPart({
  find,
  children,
  ...props
}: EntriesProps & {
  /** In the popover, a press goes to the chat. Without it, what is pressed opens here. */
  find?(id: string): void;
  children?: ReactNode;
}) {
  const { theme } = props;
  const { inbox, archive, markSeen } = useInbox(props.agentId);
  const { opened, isOpen, put, turn } = useOpened(false);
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
      open={isOpen(entry)}
      turn={() => (find ? find(entry.item.id) : turn(entry, "row"))}
      archive={() => void archive([entry.item.id], !entry.archived)}
      view="overview"
      {...props}
    />
  );
  // On a phone, the sheet that holds the popover has its own title.
  const titled = !(find && props.compact);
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
              open={isOpen(entry)}
              leads={find !== undefined}
              turn={() => (find ? find(entry.item.id) : turn(entry, "card"))}
              read={() => {
                void markSeen([entry.item.id]);
                // It becomes a line at once.
                put(entry.item.id, "shut");
              }}
              archive={() => void archive([entry.item.id], true)}
              view="overview"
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

/** What is kept but not looked at, folded under a list: the inbox's archive, and earlier decisions. */
export function PutAway({
  rows,
  theme,
  compact,
  icon = "Archive",
  title = "Archived",
  inset = 22,
  gap = 0,
}: Pick<EntriesProps, "theme" | "compact"> & {
  rows: readonly ReactNode[];
  icon?: string;
  title?: string;
  inset?: number;
  gap?: number;
}) {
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
        <Icon name={icon} size={14} color={colors.foregroundMuted} />
        <Text style={{ ...type(theme).meta, flex: 1 }}>{title}</Text>
        <Text style={type(theme).fact}>{rows.length}</Text>
        <Icon
          name={open ? "ChevronDown" : "ChevronRight"}
          size={14}
          color={colors.foregroundMuted}
        />
      </Pressable>
      <Smooth>{open ? <View style={{ paddingLeft: inset, gap }}>{rows}</View> : null}</Smooth>
    </View>
  );
}

interface EntryProps extends EntriesProps {
  entry: Entry;
  /** Which view it is in: a field opens in that one alone. */
  view: "overview" | "waiting";
  open: boolean;
  turn(): void;
  archive(): void;
}

interface WaitingProps extends EntryProps {
  /** A press leads to the chat, and opens nothing here. */
  leads?: boolean | undefined;
  /** Once the user picks or writes something of an answer. */
  begun?: (() => void) | undefined;
  /** Once the answer is in the message box. */
  answered?: (() => void) | undefined;
  read(): void;
}

function WaitingCard({
  entry,
  open,
  turn,
  begun,
  answered,
  read,
  archive,
  leads,
  ...props
}: WaitingProps) {
  const { theme } = props;
  const { colors } = theme;
  const state = lightOf(entry);
  const card = useRef<View>(null);
  const quick = !open && !entry.waits;
  return (
    <View
      ref={card}
      style={{
        borderRadius: 10,
        borderWidth: 1,
        borderColor: state === "quiet" ? colors.border : thin(dotColor(theme, state), 0.5),
        backgroundColor: state === "quiet" ? cardColor(theme) : thin(dotColor(theme, state), 0.06),
        overflow: "hidden",
      }}
    >
      <CardHead
        entry={entry}
        open={open}
        leads={leads}
        quick={quick}
        theme={theme}
        compact={props.compact}
        press={() => {
          if (!open && !leads) holdTop(card.current);
          turn();
        }}
      />
      {quick ? (
        <QuickActs
          title={titleOf(entry)}
          right={leads ? 10 : 33}
          theme={theme}
          compact={props.compact}
          read={read}
          archive={archive}
        />
      ) : null}
      <Smooth>
        {open ? (
          <View style={{ paddingHorizontal: 14, paddingTop: 4, paddingBottom: 14 }}>
            <Body entry={entry} begun={begun} answered={answered} {...props} />
          </View>
        ) : null}
      </Smooth>
      {open && !entry.waits && !entry.archived ? (
        <View style={{ padding: 8, paddingTop: 0 }}>
          <Foot>
            <Button
              icon="Archive"
              label="Archive"
              theme={theme}
              tall={props.compact}
              onPress={archive}
            />
            {state === "ready" ? (
              <ReadButton theme={theme} compact={props.compact} press={read} />
            ) : null}
          </Foot>
        </View>
      ) : null}
    </View>
  );
}

/** What a card is and its title: a press opens it, or shuts it. */
function CardHead({
  entry,
  open,
  leads,
  quick,
  theme,
  compact,
  press,
}: Pick<WaitingProps, "entry" | "open" | "leads" | "theme" | "compact"> & {
  /** Two buttons stand above it. */
  quick: boolean;
  press(): void;
}) {
  const { colors } = theme;
  const look = type(theme);
  const { item } = entry;
  return (
    <Pressable
      accessibilityRole="button"
      aria-expanded={leads ? undefined : open}
      accessibilityLabel={`${kindOf(entry)}: ${titleOf(entry)}`}
      onPress={press}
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
          state={lightOf(entry)}
          at={item.at}
        />
        {/* The room of the two buttons, which stand above the press of the card. */}
        {quick ? <View style={{ width: compact ? 68 : 58 }} /> : null}
        {leads ? null : (
          <Icon
            name={open ? "ChevronDown" : "ChevronRight"}
            size={15}
            color={colors.foregroundMuted}
          />
        )}
      </View>
      <Text style={open ? look.title : look.h3}>
        <Marks text={titleOf(entry)} theme={theme} />
      </Text>
      {open ? null : (
        <Text numberOfLines={2} style={look.quiet}>
          {entry.placed
            ? inOneLine(entry.placed)
            : plain(
                item.kind === "message"
                  ? item.message
                  : item.why || item.options.map(({ answer }) => answer).join(" · "),
              )}
        </Text>
      )}
    </Pressable>
  );
}

/** What a closed card can be done with, above its press. */
function QuickActs({
  title,
  right,
  theme,
  compact,
  read,
  archive,
}: Pick<EntriesProps, "theme" | "compact"> & {
  title: string;
  right: number;
  read(): void;
  archive(): void;
}) {
  return (
    <View
      style={{
        position: "absolute",
        top: 9,
        right,
        flexDirection: "row",
        gap: compact ? 12 : 2,
      }}
    >
      <IconButton icon="Check" label={`Mark as read: ${title}`} theme={theme} onPress={read} />
      <IconButton icon="Archive" label={`Archive ${title}`} theme={theme} onPress={archive} />
    </View>
  );
}

/** A line: it was read, and it is there to be found again. */
function PastRow({ entry, open, turn, archive, ...props }: EntryProps) {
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
            <Body entry={entry} {...props} />
          </View>
        ) : null}
      </Smooth>
    </View>
  );
}

/**
 * Under the last reply of a turn: only what still waits. What the inbox's list looks for stands
 * there too when it has no card in the chat, until it is closed.
 */
function Waiting({ over, ...props }: EntriesProps & { over: boolean }) {
  const { agentId } = props;
  const { inbox: all, archive, markSeen } = useInbox(agentId);
  const above = useAgent(agentId, ({ metadata }) => {
    const from = readTurn(metadata)?.from;
    return readReplies(metadata)
      .flatMap(({ id, at }) => (isIn(from, at) ? [id] : []))
      .join();
  });
  // The last reply shows its own questions: they do not wait here a second time.
  const inbox = all.filter(
    ({ item }) => item.kind !== "question" || !item.reply || item.reply !== above,
  );
  const { opened, isOpen, put, turn } = useOpened(true);
  const sheets = useSheets(props.compact);
  const [reading, setReading] = useState<string | null>(null);
  const [found, setFound] = useState<{ id: string } | null>(null);
  const cards = useRef(new Map<string, View>());
  const room = useRef<View>(null);
  useEnd(agentId, (id) => {
    const entry = all.find(({ item }) => item.id === id);
    const there = followsPage && cards.current.has(id) && entry && isOpen(entry);
    if (sheets && !there) return setReading(id);
    put(id, "card");
    setFound({ id });
  });
  useEffect(() => {
    if (found) bringInView(cards.current.get(found.id));
  }, [found]);
  // The agent can start again by itself: the card that the user reads then stays.
  const [last, setLast] = useState({ over, kept: "" });
  if (last.over !== over) {
    const at = over ? undefined : inbox.find(({ item }) => isAt(agentId, item.id));
    setLast({ over, kept: at?.item.id ?? "" });
  }
  const shown = byNeed(
    all.filter((entry) => {
      const as = opened.get(entry.item.id);
      // It was opened from the list, or an answer is being written: that one leaves with the message.
      if (as === "card" || (as === "begun" && entry.waits)) return true;
      const isNeeded = !entry.archived && rankOf(entry) !== "quiet";
      return isNeeded && inbox.includes(entry) && (over || entry.item.id === last.kept);
    }),
  );
  const press = (entry: Entry) =>
    sheets && !isOpen(entry) ? setReading(entry.item.id) : turn(entry, "card");
  /** It is done with, so it leaves the end of the chat. */
  const leave = (id: string, act: () => void) => {
    act();
    put(id, "shut");
  };
  return (
    <>
      {shown.length ? (
        <View style={{ gap: 8, paddingTop: 16, paddingHorizontal: 8 }}>
          {shown.map((entry) => {
            const { id } = entry.item;
            return (
              <Standing
                key={id}
                agentId={agentId}
                id={id}
                room={room}
                open={() => isOpen(entry) || put(id, "row")}
                hold={(view) => {
                  if (view) cards.current.set(id, view);
                  else cards.current.delete(id);
                }}
              >
                <WaitingCard
                  entry={entry}
                  open={isOpen(entry)}
                  turn={() => press(entry)}
                  begun={() => put(id, "begun")}
                  // It stays open as long as it waits here, and leaves with the next message.
                  answered={() => put(id, "row")}
                  read={() => leave(id, () => void markSeen([id]))}
                  archive={() => leave(id, () => void archive([id], true))}
                  view="waiting"
                  {...props}
                />
              </Standing>
            );
          })}
          <View ref={room} />
        </View>
      ) : null}
      <InView.Provider value={over ? "waiting" : "chat"}>
        <ChatSheets inbox={all} put={(id, as) => over && put(id, as)} {...props} />
      </InView.Provider>
      {/* It stays open when the next turn starts, since the user may still be reading. */}
      <Reader
        entry={all.find((entry) => entry.item.id === reading)}
        close={() => setReading(null)}
        read={(id) => void markSeen([id])}
        archive={(id) => void archive([id], true)}
        {...props}
      />
    </>
  );
}

/**
 * Takes the place of the card that stood in the chat: when the turn ends, Paseo folds that one away,
 * and the user may be reading it, or writing in it. They go on in this one, at the same height.
 */
function Standing({
  agentId,
  id,
  room,
  open,
  hold,
  children,
}: {
  agentId: string;
  id: string;
  /** An empty view under the cards. */
  room: RefObject<View | null>;
  /** Shows all of it. */
  open(): void;
  hold(view: View | null): void;
  children: ReactNode;
}) {
  const card = useRef<View>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const show = useRef(open);
  useLayoutEffect(() => {
    show.current = open;
  });
  useLayoutEffect(() => {
    hold(card.current);
    const leave = holdCard(card.current, "end", agentId, id, () => room.current);
    const take = takePlace(agentId, id, (left) => {
      show.current();
      setSpot(left);
    });
    return () => {
      hold(null);
      take();
      leave();
    };
    // `hold` does the same at each drawing.
  }, [agentId, id]);
  useLayoutEffect(() => {
    if (spot) putAt(card.current, spot, room.current);
  }, [room, spot]);
  return <View ref={card}>{children}</View>;
}

/** One thing of the inbox in a sheet of its own. */
function Reader({
  entry,
  close,
  read,
  archive,
  ...props
}: EntriesProps & {
  entry: Entry | undefined;
  close(): void;
  read(id: string): void;
  archive(id: string): void;
}) {
  const { theme } = props;
  const then = (act: (id: string) => void) => () => {
    if (entry) act(entry.item.id);
    close();
  };
  return (
    <Sheet title={entry ? kindOf(entry) : ""} open={entry !== undefined} close={close}>
      {entry ? (
        <>
          <Text style={type(theme).title}>
            <Marks text={titleOf(entry)} theme={theme} />
          </Text>
          <Body entry={entry} answered={close} view="waiting" {...props} />
          {entry.waits ? null : (
            <Foot>
              {entry.archived ? null : (
                <Button icon="Archive" label="Archive" theme={theme} tall onPress={then(archive)} />
              )}
              {rankOf(entry) === "ready" ? (
                <ReadButton theme={theme} compact press={then(read)} />
              ) : null}
            </Foot>
          )}
        </>
      ) : null}
    </Sheet>
  );
}
