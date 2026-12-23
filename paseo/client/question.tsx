import { Icon } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Question as Asked } from "../shared/inbox";
import { unmarked } from "./blocks";
import { Button, Growing } from "./controls";
import { type Entry, setPick, usePick } from "./inbox";
import { Heading } from "./heading";
import { dotColor, inkColor, MONO, type Press, thin, type Theme, type } from "./look";
import { Marks } from "./marks";
import { Paragraphs } from "./reply";
import { Smooth } from "./smooth";

const letter = (index: number) => String.fromCharCode(65 + index);

interface QuestionProps {
  asked: Omit<Asked, "id" | "at" | "kind" | "closed">;
  /** Missing for a question of a session that no longer keeps it. */
  entry: Entry | undefined;
  answer(id: string, question: string, words: string): Promise<void>;
  theme: Theme;
  agentId: string;
  compact: boolean;
}

/** What deciding needs, then the answers with what speaks for and against each. */
export function QuestionBody({ asked, entry, answer, theme, agentId, compact }: QuestionProps) {
  const id = entry?.item.id ?? "";
  const pick = usePick(id);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const { colors } = theme;
  const look = type(theme);
  const waits = entry?.waits ?? false;
  if (entry?.answer) return <Answered words={entry.answer} theme={theme} />;
  const chosen = pick.option === null ? undefined : asked.options[pick.option];
  const words = pick.words.trim();
  const send = async () => {
    setSending(true);
    setFailed(null);
    try {
      const line = chosen ? `${letter(pick.option ?? 0)}. ${unmarked(chosen.answer)}` : "";
      await answer(id, asked.question, [line, words].filter(Boolean).join("\n\n"));
    } catch (error) {
      setFailed(error instanceof Error ? error.message : String(error));
    } finally {
      setSending(false);
    }
  };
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
        {asked.options.map((option, index) => (
          <Option
            key={option.answer}
            name={letter(index)}
            option={option}
            on={pick.option === index}
            off={!waits}
            theme={theme}
            press={() => setPick(id, { ...pick, option: pick.option === index ? null : index })}
          />
        ))}
      </View>
      {waits ? (
        <View style={{ gap: 8 }}>
          <Heading icon="PenLine" title="Your answer" theme={theme} />
          <View
            style={{
              borderRadius: 8,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surface0,
            }}
          >
            <Growing
              theme={theme}
              compact={compact}
              least={44}
              label="Your answer, in your words"
              placeholder={chosen ? "Add something to it" : "Or answer in your words"}
              words={pick.words}
              change={(next) => setPick(id, { ...pick, words: next })}
            />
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
                <Text style={{ ...look.meta, flex: 1, color: inkColor(theme, "failed") }}>
                  {failed}
                </Text>
              ) : null}
              <Button
                strong
                theme={theme}
                tall={compact}
                off={sending || (!chosen && !words)}
                label={chosen ? `Answer ${letter(pick.option ?? 0)}` : "Answer"}
                onPress={() => void send()}
              />
            </View>
          </View>
        </View>
      ) : (
        <Text style={look.quiet}>This question is closed.</Text>
      )}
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
        borderColor: on ? colors.accent : colors.border,
        backgroundColor: on
          ? thin(colors.accent, 0.1)
          : hovered
            ? thin(colors.foreground, 0.04)
            : colors.surface0,
      })}
    >
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View
          style={{
            width: 26,
            height: 26,
            borderRadius: 7,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: on ? colors.accent : thin(colors.accent, 0.16),
          }}
        >
          <Text
            style={{
              color: on ? colors.accentForeground : colors.accent,
              fontFamily: MONO,
              fontSize: look.h3.fontSize,
              lineHeight: 20,
              fontWeight: "700",
            }}
          >
            {name}
          </Text>
        </View>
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
          {option.recommended ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 4,
                paddingHorizontal: 7,
                height: 20,
                borderRadius: 10,
                backgroundColor: thin(colors.accent, 0.16),
              }}
            >
              <Icon name="Star" size={11} color={colors.accent} />
              <Text style={{ ...look.meta, color: colors.accent, fontWeight: "600" }}>
                Recommended
              </Text>
            </View>
          ) : null}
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
        {option.recommended ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ paddingTop: 4 }}>
              <Icon name="Star" size={13} color={colors.accent} />
            </View>
            <Text style={{ ...look.quiet, flex: 1 }}>
              <Marks text={option.recommended} theme={theme} />
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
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
        backgroundColor: theme.colors.surface1,
        padding: 16,
      }}
    >
      <Smooth>{children}</Smooth>
    </View>
  );
}
