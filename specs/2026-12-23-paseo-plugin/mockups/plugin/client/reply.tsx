import type { PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { Icon, Markdown, TextInput } from "@getpaseo/plugin/client/ui";
import { useMemo, useState } from "react";
import {
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  Text,
  type TextInputKeyPressEventData,
  View,
} from "react-native";
import { z } from "zod";
import { type Block, blocks, plain } from "./blocks";
import { type Comment, type Draft, draftAt, setDraft, useComments, useDrafts } from "./comments";
import { type Press, size, thin, type Theme } from "./look";
import { Smooth } from "./smooth";

export const replySchema = z.object({ text: z.string(), phase: z.enum(["streaming", "complete"]) });
type Props = PluginTimelineItemProps<z.output<typeof replySchema>>;

const nameOf = (text: string) => {
  let hash = 0;
  for (let at = 0; at < text.length; at++) hash = (hash * 31 + text.charCodeAt(at)) | 0;
  return hash.toString(36);
};

export function Reply({ item, theme, agentId, layout }: Props) {
  const { text, phase } = item.data;
  return (
    <Paragraphs
      text={text}
      ready={phase === "complete"}
      theme={theme}
      agentId={agentId}
      compact={layout.compact}
    />
  );
}

interface ParagraphsProps {
  text: string;
  /** False while the text still grows: it takes comments once it is whole. */
  ready: boolean;
  theme: Theme;
  agentId: string;
  compact: boolean;
}

/** A text of the agent, each part of which takes comments. */
export function Paragraphs({ text, ready, theme, agentId, compact }: ParagraphsProps) {
  const parts = useMemo(() => blocks(text), [text]);
  const reply = useMemo(() => (ready ? nameOf(text) : ""), [ready, text]);
  const { comments, write } = useComments(agentId);
  const drafts = useDrafts();
  const [chosen, choose] = useState<number | null>(null);
  return (
    <View>
      {parts.map((part, index) => (
        <Part
          key={index}
          part={part}
          theme={theme}
          compact={compact}
          ready={ready}
          chosen={chosen === index}
          choose={(on) => choose(on ? index : null)}
          comments={
            reply
              ? comments.filter((comment) => comment.reply === reply && comment.block === index)
              : []
          }
          draft={reply ? draftAt(drafts, { agentId, reply, block: index }) : undefined}
          setDraft={(draft) => {
            const place = { agentId, reply, block: index };
            setDraft(place, draft && { ...place, passage: part.text, ...draft });
          }}
          save={(id, words) =>
            write((list) =>
              id
                ? list.flatMap((comment) =>
                    comment.id !== id ? [comment] : words ? [{ ...comment, text: words }] : [],
                  )
                : words
                  ? [
                      ...list,
                      {
                        id: `${Date.now()}`,
                        reply,
                        block: index,
                        passage: part.text,
                        text: words,
                        sentAt: null,
                      },
                    ]
                  : list,
            )
          }
        />
      ))}
    </View>
  );
}

interface PartProps {
  part: Block;
  theme: Theme;
  compact: boolean;
  ready: boolean;
  chosen: boolean;
  choose(on: boolean): void;
  comments: readonly Comment[];
  draft: Draft | undefined;
  setDraft(draft: Pick<Draft, "id" | "words" | "open"> | null): void;
  /** Adds a comment, changes one, or removes it when its words are empty. */
  save(id: string | null, words: string): Promise<void>;
}

/** With a mouse, the button shows on the part under the pointer. By touch, on the part tapped. */
function Part({
  part,
  theme,
  compact,
  ready,
  chosen,
  choose,
  comments,
  draft,
  setDraft,
  save,
}: PartProps) {
  const { colors } = theme;
  const [over, setOver] = useState(false);
  const [focused, setFocused] = useState(false);
  const editing = draft?.open ? (draft.id ?? "new") : null;
  const edit = (id: string | null, words: string) =>
    setDraft(draft?.id === id ? { ...draft, open: true } : { id, words, open: true });
  const marked = ready && (editing !== null || chosen || ((over || focused) && !compact));
  const noted = comments.some((comment) => !comment.sentAt);
  const text = <Markdown>{part.text}</Markdown>;
  const field = (id: string | null, start: string) => (
    <Field
      key={id ?? "new"}
      theme={theme}
      compact={compact}
      words={draft?.words ?? start}
      off={!draft?.words.trim() && !start}
      change={(words) => setDraft({ id, words, open: true })}
      close={(how) => {
        const words = draft?.words.trim() ?? "";
        if (how === "keep" && (words || start)) void save(id, words);
        // Esc hides the field: its words are there when it opens again.
        setDraft(how === "hide" && words && words !== start ? { id, words, open: false } : null);
        choose(false);
      }}
    />
  );
  return (
    <View
      style={{ paddingTop: part.gap }}
      onPointerEnter={() => setOver(true)}
      onPointerLeave={() => setOver(false)}
    >
      <View>
        <View
          style={{
            position: "absolute",
            left: -8,
            right: -8,
            top: -3,
            bottom: -3,
            borderRadius: 6,
            backgroundColor: marked
              ? thin(colors.foreground, 0.05)
              : noted
                ? thin(colors.statusWarning, 0.08)
                : "transparent",
          }}
        />
        {compact && ready ? (
          <Pressable accessibilityHint="Shows the comment button" onPress={() => choose(!chosen)}>
            {text}
          </Pressable>
        ) : (
          text
        )}
        {ready && !compact && editing === null ? (
          <Pressable
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            accessibilityRole="button"
            accessibilityLabel={`Comment on "${plain(part.text).slice(0, 60)}"`}
            onPress={() => edit(null, "")}
            style={({ hovered }: Press) => ({
              position: "absolute",
              right: -6,
              top: -5,
              width: 28,
              height: 28,
              borderRadius: 7,
              opacity: marked ? 1 : 0,
              alignItems: "center",
              justifyContent: "center",
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: hovered ? colors.surface2 : colors.surface1,
            })}
          >
            <Icon name="MessageSquarePlus" size={15} color={colors.foreground} />
          </Pressable>
        ) : null}
      </View>
      <Smooth>
        {compact && chosen && editing === null ? (
          <View style={{ paddingTop: 8, flexDirection: "row" }}>
            <Button
              label="Comment"
              icon="MessageSquarePlus"
              theme={theme}
              tall
              onPress={() => edit(null, "")}
            />
          </View>
        ) : null}
        {comments.map((comment) =>
          editing === comment.id ? (
            field(comment.id, comment.text)
          ) : (
            <Note
              key={comment.id}
              comment={comment}
              theme={theme}
              edit={() => edit(comment.id, comment.text)}
              remove={() => void save(comment.id, "")}
            />
          ),
        )}
        {editing === "new" ? field(null, "") : null}
      </Smooth>
    </View>
  );
}

function Note({
  comment,
  theme,
  edit,
  remove,
}: {
  comment: Comment;
  theme: Theme;
  edit(): void;
  remove(): void;
}) {
  const { colors } = theme;
  const sent = comment.sentAt !== null;
  const { small, base } = size(theme);
  return (
    <View style={{ paddingTop: 8 }}>
      <View
        style={{
          borderRadius: 8,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface1,
          paddingLeft: 12,
          paddingRight: 4,
          paddingVertical: 4,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 28 }}>
          <Icon
            name={sent ? "Check" : "MessageSquare"}
            size={13}
            color={sent ? colors.foregroundMuted : colors.statusWarning}
          />
          <Text style={{ flex: 1, color: colors.foregroundMuted, fontSize: small, lineHeight: 16 }}>
            {sent ? "Sent" : "Your comment, not sent"}
          </Text>
          {sent ? null : (
            <>
              <IconButton icon="Pencil" label="Change the comment" theme={theme} onPress={edit} />
              <IconButton icon="Trash2" label="Delete the comment" theme={theme} onPress={remove} />
            </>
          )}
        </View>
        <Text
          selectable
          style={{
            color: sent ? colors.foregroundMuted : colors.foreground,
            fontSize: base,
            lineHeight: 21,
            paddingRight: 8,
            paddingBottom: 6,
          }}
        >
          {comment.text}
        </Text>
      </View>
    </View>
  );
}

interface FieldProps {
  theme: Theme;
  compact: boolean;
  words: string;
  off: boolean;
  change(words: string): void;
  close(how: "keep" | "drop" | "hide"): void;
}

function Field({ theme, compact, words, off, change, close }: FieldProps) {
  const { colors } = theme;
  const press = (event: NativeSyntheticEvent<TextInputKeyPressEventData>) => {
    const { key, metaKey, ctrlKey } = event.nativeEvent as TextInputKeyPressEventData & {
      metaKey?: boolean;
      ctrlKey?: boolean;
    };
    if (key === "Escape") close("hide");
    if (key === "Enter" && (metaKey || ctrlKey)) {
      event.preventDefault();
      close("keep");
    }
  };
  const { small, base } = size(theme);
  const type = {
    padding: 12,
    paddingBottom: 4,
    fontSize: compact ? 16 : base,
    lineHeight: compact ? 23 : 21,
  };
  return (
    <View style={{ paddingTop: 8 }}>
      <View
        style={{
          borderRadius: 8,
          borderWidth: 1,
          borderColor: colors.accent,
          backgroundColor: colors.surface1,
        }}
      >
        <View style={{ minHeight: 64 }}>
          {/* The same words, unseen, give the field its height: it grows and never scrolls. */}
          <Text aria-hidden style={{ ...type, opacity: 0 }}>{`${words}\u200b`}</Text>
          <TextInput
            autoFocus
            multiline
            scrollEnabled={false}
            accessibilityLabel="Your comment"
            value={words}
            onChangeText={change}
            onKeyPress={press}
            placeholder="Write a comment"
            placeholderTextColor={colors.foregroundMuted}
            style={{
              ...type,
              position: "absolute",
              left: 0,
              right: 0,
              top: 0,
              bottom: 0,
              color: colors.foreground,
              textAlignVertical: "top",
              ...(Platform.OS === "web" ? { outlineWidth: 0, overflow: "hidden" } : {}),
            }}
          />
        </View>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "flex-end",
            gap: 8,
            padding: 8,
          }}
        >
          {compact ? null : (
            <Text
              style={{ flex: 1, paddingLeft: 4, color: colors.foregroundMuted, fontSize: small }}
            >
              ⌘↵ keeps it, esc closes
            </Text>
          )}
          <Button label="Cancel" theme={theme} tall={compact} onPress={() => close("drop")} />
          <Button
            label="Comment"
            theme={theme}
            tall={compact}
            strong
            off={off}
            onPress={() => close("keep")}
          />
        </View>
      </View>
    </View>
  );
}

function IconButton({
  icon,
  label,
  theme,
  onPress,
}: {
  icon: string;
  label: string;
  theme: Theme;
  onPress(): void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      style={({ hovered }: Press) => ({
        width: 28,
        height: 28,
        borderRadius: 6,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: hovered ? theme.colors.surface2 : "transparent",
      })}
    >
      <Icon name={icon} size={14} color={theme.colors.foregroundMuted} />
    </Pressable>
  );
}

export function Button({
  label,
  icon,
  theme,
  strong,
  tall,
  off,
  onPress,
}: {
  label: string;
  icon?: string;
  theme: Theme;
  strong?: boolean;
  tall?: boolean;
  off?: boolean;
  onPress(): void;
}) {
  const { colors } = theme;
  const ink = strong ? colors.accentForeground : colors.foreground;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={off}
      onPress={onPress}
      style={({ hovered }: Press) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        height: tall ? 40 : 28,
        paddingHorizontal: 12,
        borderRadius: 7,
        borderWidth: strong ? 0 : 1,
        borderColor: colors.border,
        opacity: off ? 0.45 : 1,
        backgroundColor: strong ? colors.accent : hovered ? colors.surface2 : "transparent",
      })}
    >
      {icon ? <Icon name={icon} size={15} color={ink} /> : null}
      <Text style={{ color: ink, fontSize: size(theme).small + 1, fontWeight: "500" }}>
        {label}
      </Text>
    </Pressable>
  );
}
