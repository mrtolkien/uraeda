import { Icon } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Question as Asked } from "../shared/inbox";
import { unmarked } from "./blocks";
import { Button, Growing } from "./controls";
import { type Entry, setPick, usePick } from "./inbox";
import { dotColor, inkColor, type Press, size, thin, type Theme } from "./look";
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
  const { small, base } = size(theme);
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
  const note = { color: colors.foregroundMuted, fontSize: small, lineHeight: 16 };
  return (
    <View style={{ gap: 14 }}>
      <Paragraphs text={asked.context} ready theme={theme} agentId={agentId} compact={compact} />
      <View style={{ gap: 2 }}>
        <Text style={note}>Why it matters</Text>
        <Text selectable style={{ color: colors.foreground, fontSize: base, lineHeight: 21 }}>
          <Marks text={asked.why} theme={theme} />
        </Text>
      </View>
      <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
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
              <Text style={{ ...note, flex: 1, color: inkColor(theme, "failed") }}>{failed}</Text>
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
      ) : (
        <Text style={note}>This question is closed.</Text>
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
  const { small, base } = size(theme);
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
        flexDirection: "row",
        gap: 10,
        padding: 12,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: on ? colors.accent : colors.border,
        backgroundColor: on
          ? thin(colors.accent, 0.1)
          : hovered
            ? thin(colors.foreground, 0.04)
            : colors.surface0,
      })}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 11,
          alignItems: "center",
          justifyContent: "center",
          borderWidth: on ? 0 : 1,
          borderColor: thin(colors.foreground, 0.25),
          backgroundColor: on ? colors.accent : "transparent",
        }}
      >
        <Text
          style={{
            color: on ? colors.accentForeground : colors.foregroundMuted,
            fontSize: small,
            lineHeight: 16,
            fontWeight: "600",
          }}
        >
          {name}
        </Text>
      </View>
      <View style={{ flex: 1, gap: 6 }}>
        <View style={{ gap: 2 }}>
          <Text
            style={{
              color: colors.foreground,
              fontSize: base,
              lineHeight: 21,
              fontWeight: "600",
            }}
          >
            <Marks text={option.answer} theme={theme} />
          </Text>
          <Text style={{ color: colors.foregroundMuted, fontSize: base, lineHeight: 20 }}>
            <Marks text={option.effect} theme={theme} />
          </Text>
        </View>
        <View style={{ gap: 3 }}>
          {facts.map((fact) => (
            <View key={fact.text} style={{ flexDirection: "row", gap: 7 }}>
              <View style={{ paddingTop: 4 }}>
                <Icon name={fact.icon} size={12} color={fact.color} />
              </View>
              <Text style={{ flex: 1, color: colors.foreground, fontSize: base, lineHeight: 20 }}>
                <Marks text={fact.text} theme={theme} />
              </Text>
            </View>
          ))}
        </View>
        {option.recommended ? (
          <Text style={{ color: colors.foregroundMuted, fontSize: base, lineHeight: 20 }}>
            <Text style={{ color: colors.accent, fontWeight: "600" }}>Recommended. </Text>
            <Marks text={option.recommended} theme={theme} />
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

function Answered({ words, theme }: { words: string; theme: Theme }) {
  const { colors } = theme;
  const { small, base } = size(theme);
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Icon name="Check" size={13} color={colors.foregroundMuted} />
        <Text style={{ color: colors.foregroundMuted, fontSize: small, lineHeight: 16 }}>
          You answered
        </Text>
      </View>
      <Text selectable style={{ color: colors.foreground, fontSize: base, lineHeight: 21 }}>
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
        padding: 14,
      }}
    >
      <Smooth>{children}</Smooth>
    </View>
  );
}
