import { useComposers } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { type ReactNode, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { answerTo, isInBox, keptComments } from "../shared/comment.ts";
import { askedId, questionOf } from "../shared/asked.ts";
import type { Question } from "../shared/inbox.ts";
import type { Ask } from "../shared/reply.ts";
import { draftOf, inOneLine, textOf, wordsBeside, unmarked } from "../shared/answers.ts";
import { ownIn } from "./chips.tsx";
import { sendWith } from "./choice.ts";
import { Button } from "./controls.tsx";
import { useFound } from "./find-card.ts";
import { type Entry, useAnswer, useInbox } from "./inbox.ts";
import { accentInk, dotColor, type Theme, thin, type, wellColor } from "./look.ts";
import { Marks } from "./marks.tsx";
import { isDrawn, Opens } from "./opens.tsx";
import { Ring } from "./ring.tsx";
import { Picture, useGallery } from "./shots.tsx";
import { useKept } from "./use-kept.ts";
import { followsPage } from "./web.ts";
import { pressSend } from "./web-dock.ts";

interface Props {
  agentId: string;
  theme: Theme;
  compact: boolean;
}
type InChat = Props & { workspaceId: string };

/** The answers that are in the message box, and what sends them all with it. */
export function useSendAnswers(agentId: string) {
  const { inbox } = useInbox(agentId);
  const comments = useKept(agentId, keptComments);
  const [composer] = useComposers({ agentId });
  const ready = inbox.filter(({ waits, placed }) => waits && placed !== null);
  const send = () => {
    const [first] = ready;
    if (!composer || !first) return;
    const goes = isInBox(ownIn(composer), comments);
    // What was picked just now is not in the message box yet: the message waits for it.
    if (!goes) sendWith(agentId, answerTo(first.item as Question, "").id);
    composer
      .focus()
      .then(() => (goes ? pressSend() : undefined))
      .catch((error) => console.error("The answers were not sent", error));
  };
  return { many: ready.length, send };
}

/**
 * Sends the message box with every answer in it, so that several start one turn. Paseo's app on a
 * phone lets no plugin send: there, its own button does it.
 */
export function SendAnswers({ agentId, theme, compact }: Props) {
  const { many, send } = useSendAnswers(agentId);
  const words = many
    ? `${many > 1 ? "Your answers wait" : "Your answer waits"} in the message box. Add words there if you like.`
    : "Press an answer: it waits in the message box until you send.";
  return (
    <View
      style={{
        flexDirection: compact ? "column" : "row",
        alignItems: compact ? "stretch" : "center",
        gap: 10,
      }}
    >
      <Text style={{ ...type(theme).meta, ...(compact ? {} : { flex: 1 }), lineHeight: 18 }}>
        {words}
      </Text>
      {followsPage ? (
        <Button
          strong
          icon="ArrowUp"
          label={many > 1 ? `Send ${many} answers` : "Send answer"}
          theme={theme}
          tall={compact}
          off={!many}
          onPress={send}
        />
      ) : null}
    </View>
  );
}

/** Which questions of a message these are, for the one button that sends all their answers. */
export interface Asked {
  /** What the plugin calls the message: see `nameOf`. */
  reply: string;
  place: number;
  /** How many the message has. The last one has the button. */
  many: number;
}

/**
 * A question of a reply with its answers side by side, where the agent wrote it. A press puts an
 * answer in the message box, a press on another takes its place, and a second press takes it out
 * again. Until its turn is over, nothing waits for an answer, and its buttons are off.
 */
export function AskIn({ ask, asked, ...props }: InChat & { ask: Ask; asked: Asked }) {
  const { agentId, theme, compact } = props;
  const { reply, place, many } = asked;
  const id = askedId(reply, place);
  const item = useMemo(() => questionOf(ask, { id, at: "" }), [ask, id]);
  const { inbox } = useInbox(agentId);
  const entry = inbox.find((one) => one.item.id === id);
  const own = Array.from({ length: many }, (_, at) => askedId(reply, at));
  const isLast = place === many - 1 && inbox.some((one) => one.waits && own.includes(one.item.id));
  const { card, ring } = useFound(agentId, id);
  const look = type(theme);
  const needs = Boolean(entry?.waits && entry.placed === null);
  const isOver = Boolean(entry && !entry.waits);
  const color = dotColor(theme, "needs");
  return (
    <View style={{ gap: 12 }}>
      <View
        ref={card}
        style={{
          gap: 12,
          padding: compact ? 14 : 16,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: needs ? thin(color, 0.55) : theme.colors.border,
          backgroundColor: needs ? thin(color, 0.06) : "transparent",
        }}
      >
        <View style={{ gap: 4 }}>
          <View style={{ flexDirection: "row", gap: 9 }}>
            {/* On a phone, words that wrap take the whole width: the frame says it alone. */}
            {needs && !compact ? (
              <View
                accessibilityLabel="Needs you"
                style={{
                  width: 9,
                  height: 9,
                  marginTop: 7,
                  borderRadius: 5,
                  backgroundColor: color,
                }}
              />
            ) : null}
            <Text selectable accessibilityRole="header" style={{ ...look.title, flex: 1 }}>
              <Marks text={item.question} theme={theme} />
            </Text>
          </View>
          {item.why && !isOver ? (
            <Text selectable style={look.quiet}>
              <Marks text={item.why} theme={theme} />
            </Text>
          ) : null}
        </View>
        {isOver ? (
          <Over entry={entry!} theme={theme} />
        ) : (
          <Answers {...{ ask, item, entry }} version={reply && id} {...props} />
        )}
        <Ring light={ring} theme={theme} />
      </View>
      {isLast ? <SendAnswers {...props} /> : null}
    </View>
  );
}

const NONE = { option: null, words: "" };

function Answers({
  ask,
  item,
  entry,
  version,
  ...props
}: InChat & {
  ask: Ask;
  item: Question;
  entry: Entry | undefined;
  /** Of its pictures. It is empty while the message is still written. */
  version: string;
}) {
  const { agentId, theme, compact, workspaceId } = props;
  const { place, takeOut } = useAnswer(agentId, item);
  const placed = entry?.placed ?? null;
  const { option, words } = placed === null ? NONE : draftOf(item.options, placed);
  // Words that were added in the message box stay with whatever is picked.
  const pick = (index: number) => {
    const text = textOf(item.options, {
      option: index === option ? null : index,
      words: wordsBeside(item.options, words),
    });
    if (text) place(text);
    else takeOut();
  };
  const files = ask.answers.map(({ shown }) => shown && { ...shown, title: unmarked(shown.title) });
  const pictures = files.flatMap((one) => (one && isDrawn(one.path) ? [one] : []));
  const { open, gallery } = useGallery({ pictures, version, ...props });
  return (
    <>
      <View
        accessibilityRole="radiogroup"
        style={compact ? { gap: 8 } : { flexDirection: "row", flexWrap: "wrap", gap: 8 }}
      >
        {item.options.map((one, index) => {
          const file = files[index];
          const at = pictures.findIndex((picture) => picture === file);
          return (
            <Choice
              key={`${index} ${one.answer}`}
              option={one}
              on={index === option}
              off={!entry}
              theme={theme}
              compact={compact}
              press={() => pick(index)}
            >
              {!file ? null : at < 0 ? (
                <Opens one={file} {...{ workspaceId, theme, compact }} />
              ) : (
                <Picture
                  shot={file}
                  version={version}
                  room={compact ? 200 : 240}
                  press={() => open(at)}
                  {...props}
                />
              )}
            </Choice>
          );
        })}
      </View>
      {words ? (
        <Text style={type(theme).quiet}>
          <Text style={{ fontWeight: "600" }}>In your words: </Text>
          {inOneLine(words)}
        </Text>
      ) : null}
      {gallery}
    </>
  );
}

/** It is over, so it takes one line. */
function Over({ entry: { answer, item }, theme }: { entry: Entry; theme: Theme }) {
  const isAgain = item.kind === "question" && item.again;
  const look = type(theme);
  return (
    <View style={{ flexDirection: "row", gap: 6 }}>
      <View style={{ paddingTop: 4 }}>
        <Icon
          name={answer ? "Check" : isAgain ? "ArrowDown" : "Minus"}
          size={13}
          color={theme.colors.foregroundMuted}
        />
      </View>
      <Text selectable style={{ ...look.quiet, flex: 1 }}>
        {answer ? (
          <Marks text={answer} theme={theme} />
        ) : isAgain ? (
          "Asked again further down."
        ) : (
          "Closed without an answer."
        )}
      </Text>
    </View>
  );
}

function Choice({
  option,
  on,
  off,
  theme,
  compact,
  press,
  children,
}: {
  option: Question["options"][number];
  on: boolean;
  /** Nothing waits for it yet, or any more. */
  off: boolean;
  theme: Theme;
  compact: boolean;
  press(): void;
  /** What it looks like. */
  children: ReactNode;
}) {
  const { colors } = theme;
  const look = type(theme);
  const accent = accentInk(theme);
  const [over, setOver] = useState(false);
  return (
    <Pressable
      accessibilityRole="radio"
      aria-checked={on}
      aria-disabled={off}
      disabled={off}
      accessibilityLabel={unmarked(option.answer)}
      accessibilityHint="Puts it in the message box, or takes it out"
      onPress={press}
      onHoverIn={() => setOver(true)}
      onHoverOut={() => setOver(false)}
      style={{
        // Side by side they share the width. Under each other, each is as high as its words.
        ...(compact ? {} : { flexGrow: 1, flexShrink: 1, flexBasis: LEAST }),
        gap: 4,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 9,
        borderWidth: 1,
        borderColor: on ? accent : colors.border,
        backgroundColor: on
          ? thin(accent, 0.12)
          : off
            ? "transparent"
            : over
              ? thin(colors.foreground, 0.05)
              : wellColor(theme),
      }}
    >
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ paddingTop: 2, opacity: off ? 0.35 : 1 }}>
          <Icon
            name={on ? "CircleCheck" : "Circle"}
            size={16}
            color={on ? accent : colors.foregroundMuted}
          />
        </View>
        <Text style={{ ...look.h3, flex: 1 }}>
          <Marks text={option.answer} theme={theme} />
        </Text>
      </View>
      {children}
      {option.effect ? (
        <Text style={look.quiet}>
          <Marks text={option.effect} theme={theme} />
        </Text>
      ) : null}
      {option.recommended !== undefined ? (
        <View style={{ flexDirection: "row", gap: 6, paddingTop: 2 }}>
          <View style={{ paddingTop: 2 }}>
            <Icon name="Star" size={12} color={accent} />
          </View>
          <Text style={{ ...look.meta, flex: 1, color: colors.foreground }}>
            <Text style={{ color: accent, fontWeight: "600" }}>
              {option.recommended ? "Recommended. " : "Recommended"}
            </Text>
            <Marks text={option.recommended} theme={theme} />
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
/** Two answers stand side by side in a chat, and three where they fit. */
const LEAST = 190;
