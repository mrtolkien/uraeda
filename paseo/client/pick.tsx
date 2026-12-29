import { useComposers } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { answerTo, isInBox, keptComments } from "../shared/comment.ts";
import type { Question } from "../shared/inbox.ts";
import { draftOf, inOneLine, textOf, wordsBeside } from "./answers.ts";
import { unmarked } from "./blocks.ts";
import { ownIn } from "./chips.tsx";
import { sendWith } from "./choice.ts";
import { Button } from "./controls.tsx";
import { useFound } from "./find-card.ts";
import { type Entry, useAnswer, useInbox } from "./inbox.ts";
import { accentInk, dotColor, type Theme, thin, type, wellColor } from "./look.ts";
import { Marks } from "./marks.tsx";
import { Ring } from "./ring.tsx";
import { useKept } from "./use-kept.ts";
import { followsPage } from "./web.ts";
import { pressSend } from "./web-dock.ts";

interface Props {
  agentId: string;
  theme: Theme;
  compact: boolean;
}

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

/**
 * A question with its answers side by side. A press puts one in the message box, a press on another
 * takes its place, and a second press takes it out again.
 */
export function PickOne({
  entry,
  agentId,
  theme,
  compact,
}: Props & { entry: Entry & { item: Question } }) {
  const { item, waits, answer, placed } = entry;
  const { card, ring } = useFound(agentId, item.id);
  const { place, takeOut } = useAnswer(agentId, item);
  const look = type(theme);
  const said = placed ?? answer;
  const { option, words } = said === null ? NONE : draftOf(item.options, said);
  // Words that were added in the message box stay with whatever is picked.
  const pick = (index: number) => {
    const text = textOf(item.options, {
      option: index === option ? null : index,
      words: wordsBeside(item.options, words),
    });
    if (text) place(text);
    else takeOut();
  };
  return (
    <View ref={card} style={{ gap: 8 }}>
      <View style={{ gap: 2 }}>
        <Text selectable accessibilityRole="header" style={look.h3}>
          <Marks text={item.question} theme={theme} />
        </Text>
        {item.why && waits ? (
          <Text selectable style={look.quiet}>
            <Marks text={item.why} theme={theme} />
          </Text>
        ) : null}
      </View>
      {waits ? (
        <View
          accessibilityRole="radiogroup"
          style={compact ? { gap: 8 } : { flexDirection: "row", flexWrap: "wrap", gap: 8 }}
        >
          {item.options.map((one, index) => (
            <Choice
              key={one.answer}
              option={one}
              on={index === option}
              theme={theme}
              compact={compact}
              press={() => pick(index)}
            />
          ))}
        </View>
      ) : (
        <Over said={answer} theme={theme} />
      )}
      {words && waits ? (
        <Text style={look.quiet}>
          <Text style={{ fontWeight: "600" }}>In your words: </Text>
          {inOneLine(words)}
        </Text>
      ) : null}
      {item.holds && waits ? <Holds text={item.holds} theme={theme} /> : null}
      {/* It has no edge of its own: the ring stays off the words. */}
      <Ring light={ring} theme={theme} off={9} />
    </View>
  );
}
const NONE = { option: null, words: "" };

/** It is over, so it takes one line. */
function Over({ said, theme }: { said: string | null; theme: Theme }) {
  const look = type(theme);
  return (
    <View style={{ flexDirection: "row", gap: 6 }}>
      <View style={{ paddingTop: 4 }}>
        <Icon name={said ? "Check" : "Minus"} size={13} color={theme.colors.foregroundMuted} />
      </View>
      <Text selectable style={{ ...look.quiet, flex: 1 }}>
        {said ? <Marks text={said} theme={theme} /> : "Closed without an answer."}
      </Text>
    </View>
  );
}

/** How far the answer reaches: a choice for every project is not weighed as one for a button. */
function Holds({ text, theme }: { text: string; theme: Theme }) {
  const wide = /\b(every|all|always)\b/i.test(text);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Icon name={wide ? "Globe" : "Pin"} size={12} color={theme.colors.foregroundMuted} />
      <Text style={type(theme).meta}>{text}</Text>
    </View>
  );
}

function Choice({
  option,
  on,
  theme,
  compact,
  press,
}: {
  option: Question["options"][number];
  on: boolean;
  theme: Theme;
  compact: boolean;
  press(): void;
}) {
  const { colors } = theme;
  const look = type(theme);
  const accent = accentInk(theme);
  const [over, setOver] = useState(false);
  return (
    <Pressable
      accessibilityRole="radio"
      aria-checked={on}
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
          : over
            ? thin(colors.foreground, 0.05)
            : wellColor(theme),
      }}
    >
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ paddingTop: 2 }}>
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
      <Text style={look.quiet}>
        <Marks text={option.effect} theme={theme} />
      </Text>
      {option.recommended ? (
        <View style={{ flexDirection: "row", gap: 6, paddingTop: 2 }}>
          <View style={{ paddingTop: 2 }}>
            <Icon name="Star" size={12} color={accent} />
          </View>
          <Text style={{ ...look.meta, flex: 1, color: colors.foreground }}>
            <Text style={{ color: accent, fontWeight: "600" }}>Recommended. </Text>
            <Marks text={option.recommended} theme={theme} />
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
/** Two answers stand side by side in a chat, and three where they fit. */
const LEAST = 190;

/** What needs the human, in one frame: every question, then the one button that sends the answers. */
export function NeedsYou({
  entries,
  ...props
}: Props & { entries: readonly (Entry & { item: Question })[] }) {
  const { theme } = props;
  const left = entries.filter(({ waits, placed }) => waits && placed === null).length;
  const waits = entries.some((entry) => entry.waits);
  const color = dotColor(theme, "needs");
  return (
    <View
      style={{
        gap: 18,
        padding: 16,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: left ? thin(color, 0.55) : theme.colors.border,
        backgroundColor: left ? thin(color, 0.06) : "transparent",
      }}
    >
      {waits ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View
            style={{
              width: 9,
              height: 9,
              borderRadius: 5,
              backgroundColor: left ? color : theme.colors.foregroundMuted,
            }}
          />
          <Text accessibilityRole="header" style={{ ...type(theme).h2, flex: 1 }}>
            {left ? "Needs you" : "Answered, not sent"}
          </Text>
          {entries.length > 1 ? (
            <Text style={type(theme).fact}>{`${entries.length - left} of ${entries.length}`}</Text>
          ) : null}
        </View>
      ) : null}
      {entries.map((entry) => (
        <PickOne key={entry.item.id} entry={entry} {...props} />
      ))}
      {waits ? <SendAnswers {...props} /> : null}
    </View>
  );
}
