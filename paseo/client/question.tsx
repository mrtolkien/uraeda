import { useComposers } from "@getpaseo/plugin/client";
import { Icon, Markdown } from "@getpaseo/plugin/client/ui";
import { type ReactNode, type RefObject, useContext, useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Question as Asked } from "../shared/inbox.ts";
import { draftOf, letter, nextToAnswer, NOTHING, textOf, unmarked } from "../shared/answers.ts";
import { sendWith } from "./choice.ts";
import { atChat, InView } from "./comments.ts";
import { Button, commentKeys, Growing, hideKeyboard } from "./controls.tsx";
import { openField, useChanging } from "./fields.ts";
import { findCard } from "./find-card.ts";
import { type Entry, useAnswer, useInbox } from "./inbox.ts";
import { Heading } from "./heading.tsx";
import { flush } from "./kept.ts";
import {
  cardColor,
  accentInk,
  dotColor,
  inkColor,
  MONO,
  type Press,
  type Theme,
  thin,
  type,
  wellColor,
} from "./look.ts";
import { Marks } from "./marks.tsx";
import { isAddress } from "./named.ts";
import { isDrawn } from "./opens.tsx";
import { useSendAnswers } from "./pick.tsx";
import { Note, Paragraphs } from "./reply.tsx";
import { Sheet, useSheets } from "./sheet.tsx";
import { Look } from "./shots.tsx";
import { Smooth } from "./smooth.tsx";
import { followsPage, holdTop } from "./web.ts";

interface QuestionProps {
  asked: Omit<Asked, "id" | "at" | "kind" | "closed">;
  /** Missing for a question of a session that no longer keeps it. */
  entry: Entry | undefined;
  theme: Theme;
  agentId: string;
  compact: boolean;
  /** Once something of an answer is picked or written. */
  begun?: (() => void) | undefined;
  /** Once the answer is in the message box. */
  answered?: (() => void) | undefined;
}

/** What is picked and written of an answer, and what puts it in the message box. */
function useWriting(
  { asked, entry, agentId, compact, ...on }: Omit<QuestionProps, "theme">,
  /** Closes the sheet of the field. */
  shut: () => void,
  body?: RefObject<View | null>,
) {
  const id = entry?.item.id ?? "";
  const { draft, place, takeOut } = useAnswer(agentId, { id, question: asked.question });
  const [changing, setChanging] = useChanging(agentId, id);
  /** The answer that a change began with: a pick takes its place at once, and "Cancel" brings it back. */
  const [before, setBefore] = useState<string | null>(null);
  const goOn = useGoOn({ agentId, id, compact });
  const [composer] = useComposers({ agentId });
  // The card can leave the screen while its words are typed: they are stored first.
  useEffect(() => () => flush(agentId), [agentId]);
  const placed = entry?.waits ? entry.placed : null;
  const written = entry?.draft ?? NOTHING;
  // It can have changed in the message box, or in another card of the question: that one is newer.
  const pick =
    placed !== null && textOf(asked.options, written) !== placed
      ? draftOf(asked.options, placed)
      : written;
  const text = textOf(asked.options, pick);
  const { inbox } = useInbox(agentId);
  const waiting = useSendAnswers(agentId);
  const others = inbox.filter(
    ({ item, waits, placed }) => waits && placed !== null && item.id !== id,
  );
  const say = (next: typeof pick, inBox: boolean) => {
    on.begun?.();
    draft(next);
    const words = textOf(asked.options, next);
    if (!inBox) return;
    if (words) place(words);
    else takeOut();
  };
  const put = () => {
    hideKeyboard();
    shut();
    setBefore(null);
    setChanging(false);
    on.answered?.();
    return place(text);
  };
  return {
    pick,
    text,
    placed,
    changing,
    takeOut,
    /** How many answers leave with a press on "Send". */
    many: others.length + (text ? 1 : 0),
    /** The answer is in the message box at once, and out of it with a second press. The card stays open for words. */
    choose(option: number) {
      setChanging(true);
      // One that was taken out of the message box can still be marked: a press puts it back.
      const isOut = placed !== null && pick.option === option;
      say({ ...pick, option: isOut ? null : option }, true);
    },
    /** Words about an answer that is in the message box go there too: its own send would leave them out. */
    draft: (next: typeof pick) => say(next, placed !== null),
    /** It can have been changed in the message box. */
    edit() {
      if (placed !== null) draft(draftOf(asked.options, placed));
      setBefore(placed);
      holdTop(body?.current);
      setChanging(true);
    },
    cancel:
      before === null
        ? null
        : () => {
            draft(draftOf(asked.options, before));
            if (placed !== before) place(before);
            setBefore(null);
            setChanging(false);
          },
    keep() {
      if (!text) return;
      put();
      goOn();
    },
    send() {
      // Nothing is picked here: those that wait in the message box leave.
      if (!text) return others.length ? waiting.send() : undefined;
      sendWith(agentId, put());
      // The message box takes the answer once it is on screen, and then goes: see `CommentChips`.
      composer?.focus().catch((error) => console.error("The answer was not sent", error));
    },
  };
}

/** What deciding needs, then the answers with what speaks for and against each. */
export function QuestionBody(props: QuestionProps) {
  const body = useRef<View>(null);
  const [writing, setWriting] = useState(false);
  const here = useContext(InView);
  const shut = () => setWriting(false);
  const answer = useWriting(props, shut, body);
  const { entry, agentId } = props;
  // In the chat, the turn can end while the sheet is open, and take this card away.
  const open = () =>
    entry && atChat(here)
      ? openField(agentId, { kind: "answer", id: entry.item.id })
      : setWriting(true);
  return (
    <View ref={body}>
      <Asking {...props} answer={answer} open={open} />
      <AnswerSheet {...props} answer={answer} open={writing} close={shut} />
    </View>
  );
}

type Answering = QuestionProps & { answer: ReturnType<typeof useWriting> };

function AnswerField({
  asked,
  answer,
  theme,
  compact,
  ...more
}: Pick<Answering, "asked" | "answer" | "theme" | "compact"> & {
  autoFocus?: boolean;
  open?(): void;
}) {
  const { pick, text, draft, keep, send, many, cancel } = answer;
  const isPicked = pick.option !== null && asked.options[pick.option] !== undefined;
  return (
    <AnswerBox
      theme={theme}
      compact={compact}
      words={pick.words}
      picked={isPicked ? letter(pick.option ?? 0) : null}
      off={!text}
      change={(next) => draft({ ...pick, words: next })}
      keep={keep}
      send={send}
      many={many}
      cancel={cancel}
      {...more}
    />
  );
}

/** On a phone, an answer is written in a sheet: the question again, what is picked, and the field. */
function AnswerSheet({ open, close, ...props }: Answering & { open: boolean; close(): void }) {
  const { asked, answer, theme } = props;
  const look = type(theme);
  const line = textOf(asked.options, { ...answer.pick, words: "" });
  return (
    <Sheet title="Your answer" open={open} close={close}>
      <Text style={look.h3}>
        <Marks text={asked.question} theme={theme} />
      </Text>
      {line ? (
        <Text style={look.quiet}>
          <Marks text={line} theme={theme} />
        </Text>
      ) : null}
      <AnswerField {...props} autoFocus />
    </Sheet>
  );
}

/** The sheet of a question whose card is in the chat, and may leave it: see `ChatSheets`. */
export function ChatAnswer(props: QuestionProps & { open: boolean; close(): void }) {
  return <AnswerSheet {...props} answer={useWriting(props, props.close)} />;
}

function Asking({ theme, answer, open, ...props }: Answering & { open(): void }) {
  const { asked, entry, agentId, compact } = props;
  const { pick, placed, choose } = answer;
  const sheets = useSheets(compact);
  const look = type(theme);
  const waits = entry?.waits ?? false;
  if (entry?.answer) return <Answered words={entry.answer} theme={theme} />;
  if (placed !== null && !answer.changing)
    return (
      <Note
        comment={{ text: placed, sentAt: null, question: entry?.item.id }}
        about={null}
        theme={theme}
        edit={answer.edit}
        remove={answer.takeOut}
      />
    );
  return (
    <View style={{ gap: 22 }}>
      {asked.why ? (
        <View style={{ gap: 4 }}>
          <Heading icon="Scale" title="Why it matters" theme={theme} />
          <Text selectable style={look.body}>
            <Marks text={asked.why} theme={theme} />
          </Text>
        </View>
      ) : null}
      {asked.context ? (
        <View style={{ gap: 4 }}>
          <Heading icon="BookOpen" title="Context" theme={theme} />
          <Paragraphs
            text={asked.context}
            ready
            theme={theme}
            agentId={agentId}
            compact={compact}
          />
        </View>
      ) : null}
      <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
        <Heading icon="Split" title={waits ? "Your options" : "The options"} theme={theme} />
        {asked.options.map((option, index) => (
          <Option
            key={option.answer}
            name={letter(index)}
            option={option}
            on={pick.option === index}
            off={!waits}
            theme={theme}
            press={() => choose(index)}
          >
            {option.picture && !isDrawn(option.picture) ? (
              <Markdown>
                {isAddress(option.picture)
                  ? `[${option.picture}](${option.picture})`
                  : `\`${option.picture}\``}
              </Markdown>
            ) : option.picture ? (
              <Look
                shot={{ path: option.picture, title: unmarked(option.answer) }}
                version={entry?.item.id ?? ""}
                room={200}
                {...{ agentId, theme, compact }}
              />
            ) : null}
          </Option>
        ))}
      </View>
      {waits ? (
        <View style={{ gap: 8 }}>
          <Heading icon="PenLine" title="Your answer" theme={theme} />
          <AnswerField
            asked={asked}
            answer={answer}
            theme={theme}
            compact={compact}
            {...(sheets ? { open } : {})}
          />
        </View>
      ) : (
        <Text style={look.quiet}>This question is closed.</Text>
      )}
    </View>
  );
}

/**
 * Once an answer is in the message box, the chat goes to the next question that has none. After the
 * last one, the keys go to the message box, to send them all.
 */
function useGoOn({ agentId, id, compact }: { agentId: string; id: string; compact: boolean }) {
  const here = useContext(InView);
  const { inbox } = useInbox(agentId);
  const [composer] = useComposers({ agentId });
  const inSheet = !useSheets(compact) && compact;
  return () => {
    // The overview has all of them in sight. Nothing can move the chat of the phone's app.
    if (here === "overview" || inSheet || !followsPage) return;
    // Under the last reply, the newest is first.
    const next = nextToAnswer(here === "waiting" ? inbox.toReversed() : inbox, id);
    if (next) setTimeout(() => findCard(agentId, next), FOLDED);
    // On a phone, the keyboard would cover what was just answered.
    else if (!compact) composer?.focus().catch(() => {});
  };
}
/** When the question that was answered has its small height: see `Smooth`. */
const FOLDED = 200;

/** The words of an answer, and what puts it in the message box. With `open`, its field opens elsewhere. */
function AnswerBox({
  theme,
  compact,
  words,
  picked,
  off,
  autoFocus = false,
  change,
  keep,
  send,
  many,
  cancel,
  open,
}: {
  theme: Theme;
  compact: boolean;
  words: string;
  /** The letter of the answer that is picked. */
  picked: string | null;
  off: boolean;
  autoFocus?: boolean;
  change(words: string): void;
  keep(): void;
  send(): void;
  /** How many answers go with it. */
  many: number;
  /** Leaves the answer that is in the message box as it is. */
  cancel: (() => void) | null;
  open?(): void;
}) {
  const { colors } = theme;
  const placeholder = picked ? "Add something to it" : "Or answer in your words";
  return (
    <View
      testID="uraeda-field"
      style={{
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: wellColor(theme),
      }}
    >
      {open ? (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Opens a field to write in"
          onPress={open}
          style={{ minHeight: 44, padding: 12, paddingBottom: 4 }}
        >
          <Text
            style={{
              fontSize: 16,
              lineHeight: 23,
              color: words ? colors.foreground : colors.foregroundMuted,
            }}
          >
            {words || placeholder}
          </Text>
        </Pressable>
      ) : (
        <Growing
          theme={theme}
          compact={compact}
          least={44}
          autoFocus={autoFocus}
          label="Your answer, in your words"
          placeholder={placeholder}
          words={words}
          change={change}
          press={commentKeys({ keep, send, leave: cancel ?? (() => {}) })}
        />
      )}
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "flex-end",
          gap: 8,
          padding: 8,
        }}
      >
        {cancel ? <Button label="Cancel" theme={theme} tall={compact} onPress={cancel} /> : null}
        {followsPage ? (
          <Button
            label={many > 1 ? `Send ${many} answers` : "Send"}
            theme={theme}
            tall={compact}
            off={!many}
            onPress={send}
          />
        ) : null}
        <Button
          strong
          theme={theme}
          tall={compact}
          off={off}
          label={picked ? `Answer ${picked}` : "Answer"}
          onPress={keep}
        />
      </View>
    </View>
  );
}

function Option({
  name,
  option,
  on,
  off,
  theme,
  press,
  children,
}: {
  name: string;
  option: Asked["options"][number];
  on: boolean;
  off: boolean;
  theme: Theme;
  press(): void;
  /** What it looks like. */
  children?: ReactNode;
}) {
  const { colors } = theme;
  const look = type(theme);
  const facts = [
    ...option.pros.map((text) => ({ text, icon: "Plus", color: inkColor(theme, "ready") })),
    ...option.cons.map((text) => ({ text, icon: "Minus", color: inkColor(theme, "failed") })),
    ...(option.recommended
      ? [{ text: option.recommended, icon: "Star", color: accentInk(theme) }]
      : []),
  ];
  return (
    <Pressable
      accessibilityRole="radio"
      aria-checked={on}
      aria-disabled={off}
      accessibilityLabel={`${name}. ${unmarked(option.answer)}`}
      disabled={off}
      onPress={press}
      style={({ hovered }: Press) => ({
        gap: 8,
        padding: 14,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: on ? accentInk(theme) : colors.border,
        backgroundColor: on
          ? thin(accentInk(theme), 0.1)
          : hovered
            ? thin(colors.foreground, 0.04)
            : wellColor(theme),
      })}
    >
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Letter name={name} on={on} theme={theme} />
        <View
          style={{
            flex: 1,
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            columnGap: 8,
            rowGap: 2,
            paddingTop: 2,
          }}
        >
          <Text style={{ ...look.h3, flexShrink: 1 }}>
            <Marks text={option.answer} theme={theme} />
          </Text>
          {option.recommended === undefined ? null : <Recommended theme={theme} />}
        </View>
      </View>
      {option.effect ? (
        <Text style={look.body}>
          <Marks text={option.effect} theme={theme} />
        </Text>
      ) : null}
      {children}
      <View style={{ gap: 3 }}>
        {facts.map((fact) => (
          <View key={fact.text} style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ paddingTop: 4 }}>
              <Icon name={fact.icon} size={13} color={fact.color} />
            </View>
            <Text style={{ ...look.quiet, flex: 1 }}>
              <Marks text={fact.text} theme={theme} />
            </Text>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

function Letter({ name, on, theme }: { name: string; on: boolean; theme: Theme }) {
  const { colors } = theme;
  return (
    <View
      style={{
        width: 26,
        height: 26,
        borderRadius: 7,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: on ? colors.accent : thin(accentInk(theme), 0.16),
      }}
    >
      <Text
        style={{
          color: on ? colors.accentForeground : accentInk(theme),
          fontFamily: MONO,
          fontSize: type(theme).h3.fontSize,
          lineHeight: 20,
          fontWeight: "700",
        }}
      >
        {name}
      </Text>
    </View>
  );
}

function Recommended({ theme }: { theme: Theme }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingHorizontal: 7,
        height: 20,
        borderRadius: 10,
        backgroundColor: thin(accentInk(theme), 0.16),
      }}
    >
      <Icon name="Star" size={11} color={accentInk(theme)} />
      <Text style={{ ...type(theme).meta, color: accentInk(theme), fontWeight: "600" }}>
        Recommended
      </Text>
    </View>
  );
}

/** It is over, so it stays small: the question above it keeps the first place. */
function Answered({ words, theme }: { words: string; theme: Theme }) {
  const look = type(theme);
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Icon name="Check" size={13} color={theme.colors.foregroundMuted} />
        <Text style={look.meta}>You answered</Text>
      </View>
      <Text selectable style={look.body}>
        <Marks text={words} theme={theme} />
      </Text>
    </View>
  );
}

/** The frame of one thing for the user, in the colour of what it asks of them. */
export function Card({
  state,
  theme,
  children,
}: {
  state: "needs" | "ready" | "quiet";
  theme: Theme;
  children: React.ReactNode;
}) {
  return (
    <View
      style={{
        borderRadius: 10,
        borderWidth: 1,
        borderColor: state === "quiet" ? theme.colors.border : thin(dotColor(theme, state), 0.5),
        backgroundColor: cardColor(theme),
        padding: 16,
      }}
    >
      <Smooth>{children}</Smooth>
    </View>
  );
}
