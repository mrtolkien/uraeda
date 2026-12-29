import { useComposers } from "@getpaseo/plugin/client";
import { Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import {
  Pressable,
  type ScrollView as RNScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { type Comment, isAnswer, newId, waiting, writtenFor } from "../shared/comment.ts";
import { inOneLine } from "../shared/answers.ts";
import { plainLines } from "./blocks.ts";
import { sendWith } from "./choice.ts";
import { nounOf, useComments } from "./comments.ts";
import { commentKeys, Growing, IconButton } from "./controls.tsx";
import { Docked } from "./docked.tsx";
import { finderOf } from "./find-card.ts";
import { accentInk, type Press, size, type Theme, thin, type } from "./look.ts";
import { Smooth } from "./smooth.tsx";
import { inTray } from "./web-dock.ts";

/** What the list takes of the window at most: the chat stays in sight above it. */
const MOST = 0.36;

/**
 * The comments that go with the next message, in the message box itself: each passage with the words
 * about it. A press unfolds one, to read all of it and to change it.
 */
export function Quotes({
  agentId,
  theme,
  compact,
}: {
  agentId: string;
  theme: Theme;
  compact: boolean;
}) {
  const { comments } = useComments(agentId);
  const { height } = useWindowDimensions();
  const [open, setOpen] = useState<string | null>(null);
  const list = waiting(comments);
  const most = Math.round(height * MOST);
  const [tall, setTall] = useState(false);
  const pane = useRef<RNScrollView>(null);
  const had = useRef(list.length);
  return (
    <Docked place={inTray}>
      <ScrollView
        ref={pane}
        keyboardShouldPersistTaps="handled"
        // A scroll bar takes room beside the comments, so there is one only when it has a use.
        scrollEnabled={tall}
        onContentSizeChange={(_, content) => {
          setTall(content > most);
          // The one that was just written is the last.
          if (list.length > had.current) pane.current?.scrollToEnd({ animated: true });
          had.current = list.length;
        }}
        style={{ flexShrink: 0, maxHeight: most, marginBottom: list.length ? 4 : 0 }}
      >
        {/* `Smooth` goes 4 under the last card: with no room there, the list would scroll by that. */}
        <View style={{ gap: 6, paddingBottom: 4 }}>
          {list.map((comment) => (
            <Quote
              key={comment.id}
              comment={comment}
              agentId={agentId}
              theme={theme}
              compact={compact}
              open={open === comment.id}
              turn={(on) => setOpen(on ? comment.id : null)}
            />
          ))}
        </View>
      </ScrollView>
    </Docked>
  );
}

interface QuoteProps {
  comment: Comment;
  agentId: string;
  theme: Theme;
  compact: boolean;
  open: boolean;
  turn(on: boolean): void;
}

function Quote({ comment, agentId, theme, compact, open, turn }: QuoteProps) {
  const { colors } = theme;
  const { act } = useComments(agentId);
  const find = open ? finderOf(agentId, comment) : null;
  const noun = nounOf(comment);
  return (
    <View
      style={{
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface2,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
        <Pressable
          accessibilityRole="button"
          aria-expanded={open}
          accessibilityLabel={`${open ? "Fold" : "Unfold"} your ${noun}: ${comment.text.slice(0, 60)}`}
          onPress={() => turn(!open)}
          style={({ hovered }: Press) => ({
            flex: 1,
            minWidth: 0,
            flexDirection: "row",
            gap: 8,
            paddingLeft: 8,
            paddingRight: 4,
            paddingVertical: 7,
            borderRadius: 7,
            backgroundColor: hovered ? thin(colors.foreground, 0.04) : "transparent",
          })}
        >
          <View style={{ paddingTop: 2 }}>
            <Icon
              name={open ? "ChevronDown" : "ChevronRight"}
              size={14}
              color={colors.foregroundMuted}
            />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <Passage comment={comment} theme={theme} open={open} />
            {open ? null : (
              <Text
                numberOfLines={1}
                style={{ color: colors.foreground, fontSize: size(theme).base, lineHeight: 20 }}
              >
                {isAnswer(comment) ? inOneLine(comment.text) : comment.text}
              </Text>
            )}
          </View>
        </Pressable>
        <View style={{ flexDirection: "row", padding: 4 }}>
          {find ? (
            <IconButton
              icon="LocateFixed"
              label="Show it in the chat"
              theme={theme}
              onPress={find}
            />
          ) : null}
          <IconButton
            icon="X"
            label={`Delete the ${noun}`}
            theme={theme}
            onPress={() => act("remove", [comment.id])}
          />
        </View>
      </View>
      <Smooth>
        {open ? (
          <Words
            comment={comment}
            agentId={agentId}
            theme={theme}
            compact={compact}
            done={() => turn(false)}
          />
        ) : null}
      </Smooth>
    </View>
  );
}

/** What the comment is about: one line, or all of it. */
function Passage({ comment, theme, open }: Pick<QuoteProps, "comment" | "theme" | "open">) {
  return (
    <Text
      {...(open ? {} : { numberOfLines: 1 })}
      style={{
        ...type(theme).quiet,
        fontSize: size(theme).small + 1,
        lineHeight: 18,
        paddingLeft: 8,
        borderLeftWidth: 2,
        borderLeftColor: thin(theme.colors.foreground, 0.3),
      }}
    >
      {open ? plainLines(comment.passage) : plainLines(comment.passage).split("\n")[0]}
    </Text>
  );
}

/** The words, in a field. They are the comment's as soon as the field is left, with no button. */
function Words({
  comment,
  agentId,
  theme,
  compact,
  done,
}: Pick<QuoteProps, "comment" | "agentId" | "theme" | "compact"> & { done(): void }) {
  const { comments, type: typed, close } = useComments(agentId);
  const [composer] = useComposers({ agentId });
  const left = writtenFor(comments, comment, comment.id);
  /** What was kept already: the field is also left when it goes away, and its comment may be sent by then. */
  const kept = useRef<string | null>(null);
  const keep = () => {
    if (!left || kept.current === left.id) return;
    kept.current = left.id;
    const text = left.text.trim();
    // A comment is taken away with its cross, and never by emptying its field.
    close({ ...left, text }, text && text !== comment.text ? "keep" : "drop");
  };
  const last = useRef(keep);
  useEffect(() => {
    last.current = keep;
  });
  useEffect(() => () => last.current(), []);
  const leave = () => {
    done();
    composer?.focus().catch(() => {});
  };
  const send = () => {
    keep();
    sendWith(agentId, comment.id);
    leave();
  };
  return (
    <View
      onBlur={keep}
      style={{
        marginLeft: 30,
        marginRight: 8,
        marginBottom: 8,
        borderRadius: 7,
        borderWidth: 1,
        borderColor: accentInk(theme),
        backgroundColor: theme.colors.surface0,
      }}
    >
      <Growing
        autoFocus
        theme={theme}
        compact={compact}
        label={`Your ${nounOf(comment)}`}
        placeholder={isAnswer(comment) ? "Write an answer" : "Write a comment"}
        least={44}
        words={left?.text ?? comment.text}
        change={(text) =>
          typed({
            ...(left ?? { ...comment, id: newId(), changes: comment.id }),
            text,
            open: "",
          })
        }
        press={commentKeys({ keep: leave, send, leave })}
      />
    </View>
  );
}
