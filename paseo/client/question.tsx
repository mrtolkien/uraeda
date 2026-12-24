import { Icon } from "@getpaseo/plugin/client/ui";
import { useContext, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Question as Asked } from "../shared/inbox.ts";
import { unmarked } from "./blocks.ts";
import { atChat, InView } from "./comments.ts";
import { Button, Growing, hideKeyboard } from "./controls.tsx";
import { type Entry, useAnswer } from "./inbox.ts";
import { Heading } from "./heading.tsx";
import { openField } from "./fields.ts";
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
import { Paragraphs } from "./reply.tsx";
import { Sheet, useSheets } from "./sheet.tsx";
import { Smooth } from "./smooth.tsx";

const letter = (index: number) => String.fromCharCode(65 + index);

interface QuestionProps {
  asked: Omit<Asked, "id" | "at" | "kind" | "closed">;
  /** Missing for a question of a session that no longer keeps it. */
  entry: Entry | undefined;
  theme: Theme;
  agentId: string;
  compact: boolean;
  /** Once something of an answer is picked or written. */
  begun?(): void;
  /** Once the answer is sent. */
  answered?(): void;
}

type Answering = Pick<
  QuestionProps,
  "entry" | "theme" | "agentId" | "compact" | "begun" | "answered"
> & {
  question: string;
  options: Asked["options"];
};

/** The answer that is picked and written, and what draws its field: in the card, or in a sheet. */
function useAnswering({ question, options, entry, theme, agentId, compact, ...on }: Answering) {
  const pick = entry?.draft ?? { option: null, words: "" };
  const answer = useAnswer(agentId, entry?.item.id ?? "");
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  // The card can leave the screen while its words are typed: they are stored first.
  useEffect(() => () => flush(agentId), [agentId]);
  const chosen = pick.option === null ? undefined : options[pick.option];
  const words = pick.words.trim();
  const line = chosen ? `${letter(pick.option ?? 0)}. ${unmarked(chosen.answer)}` : "";
  const draft = (next: typeof pick) => {
    on.begun?.();
    answer.draft(next);
  };
  const send = async () => {
    hideKeyboard();
    setSending(true);
    setFailed(null);
    try {
      await answer.send(question, [line, words].filter(Boolean).join("\n\n"));
      on.answered?.();
    } catch (error) {
      setFailed(error instanceof Error ? error.message : String(error));
    } finally {
      setSending(false);
    }
  };
  const box = (more: { open?(): void; autoFocus?: boolean }) => (
    <AnswerBox
      theme={theme}
      compact={compact}
      words={pick.words}
      picked={chosen ? letter(pick.option ?? 0) : null}
      off={sending || (!chosen && !words)}
      failed={failed}
      change={(next) => draft({ ...pick, words: next })}
      send={() => void send()}
      {...more}
    />
  );
  return { pick, line, draft, box };
}

/** What a sheet holds to write an answer: the question again, what is picked, and the field. */
export function AnswerForm(props: Answering) {
  const { question, theme } = props;
  const { line, box } = useAnswering(props);
  const look = type(theme);
  return (
    <>
      <Text style={look.h3}>
        <Marks text={question} theme={theme} />
      </Text>
      {line ? (
        <Text style={look.quiet}>
          <Marks text={line} theme={theme} />
        </Text>
      ) : null}
      {box({ autoFocus: true })}
    </>
  );
}

/** What deciding needs, then the answers with what speaks for and against each. */
export function QuestionBody({ asked, ...props }: QuestionProps) {
  const { entry, theme, agentId, compact } = props;
  const { question, options } = asked;
  const { pick, draft, box } = useAnswering({ question, options, ...props });
  const [writing, setWriting] = useState(false);
  const sheets = useSheets(compact);
  const here = useContext(InView);
  const look = type(theme);
  const waits = entry?.waits ?? false;
  if (entry?.answer) return <Answered words={entry.answer} theme={theme} />;
  const write = () =>
    entry && atChat(here)
      ? openField(agentId, { kind: "answer", id: entry.item.id })
      : setWriting(true);
  return (
    <View style={{ gap: 22 }}>
      <View style={{ gap: 4 }}>
        <Heading icon="Scale" title="Why it matters" theme={theme} />
        <Text selectable style={look.body}>
          <Marks text={asked.why} theme={theme} />
        </Text>
      </View>
      <View style={{ gap: 4 }}>
        <Heading icon="BookOpen" title="Context" theme={theme} />
        <Paragraphs text={asked.context} ready theme={theme} agentId={agentId} compact={compact} />
      </View>
      <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
        <Heading icon="Split" title={waits ? "Your options" : "The options"} theme={theme} />
        {options.map((option, index) => (
          <Option
            key={option.answer}
            name={letter(index)}
            option={option}
            on={pick.option === index}
            off={!waits}
            theme={theme}
            press={() => draft({ ...pick, option: pick.option === index ? null : index })}
          />
        ))}
      </View>
      {waits ? (
        <View style={{ gap: 8 }}>
          <Heading icon="PenLine" title="Your answer" theme={theme} />
          {box(sheets ? { open: write } : {})}
          {sheets && !atChat(here) ? (
            <Sheet title="Your answer" open={writing} close={() => setWriting(false)}>
              <AnswerForm question={question} options={options} {...props} />
            </Sheet>
          ) : null}
        </View>
      ) : (
        <Text style={look.quiet}>This question is closed.</Text>
      )}
    </View>
  );
}

/** The words of an answer, and the button that sends it. With `open`, its field opens elsewhere. */
function AnswerBox({
  theme,
  compact,
  words,
  picked,
  off,
  failed,
  autoFocus = false,
  change,
  send,
  open,
}: {
  theme: Theme;
  compact: boolean;
  words: string;
  /** The letter of the answer that is picked. */
  picked: string | null;
  off: boolean;
  failed: string | null;
  autoFocus?: boolean;
  change(words: string): void;
  send(): void;
  open?(): void;
}) {
  const { colors } = theme;
  const look = type(theme);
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
        {failed ? (
          <Text style={{ ...look.meta, flex: 1, color: inkColor(theme, "failed") }}>{failed}</Text>
        ) : null}
        <Button
          strong
          theme={theme}
          tall={compact}
          off={off}
          label={picked ? `Answer ${picked}` : "Answer"}
          onPress={send}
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
}: {
  name: string;
  option: Asked["options"][number];
  on: boolean;
  off: boolean;
  theme: Theme;
  press(): void;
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
          {option.recommended ? <Recommended theme={theme} /> : null}
        </View>
      </View>
      <Text style={look.body}>
        <Marks text={option.effect} theme={theme} />
      </Text>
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
