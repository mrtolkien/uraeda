import type { PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { useAgent } from "@getpaseo/plugin/client";
import { Icon, Markdown } from "@getpaseo/plugin/client/ui";
import {
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Pressable, Text, View } from "react-native";
import { z } from "zod";
import { type Block, blocks, plain, plainLines } from "./blocks.ts";
import {
  type Comment,
  type Draft,
  draftAt,
  InView,
  type Place,
  place,
  setDraft,
  useComments,
  useDrafts,
} from "./comments.ts";
import { Button, Growing, hideKeyboard, IconButton, keys } from "./controls.tsx";
import { Diagram, mermaidIn } from "./diagram.tsx";
import { accentInk, type Press, size, type Theme, thin, type } from "./look.ts";
import { canPeek, Peek } from "./peek.tsx";
import { Sheet, useSheets } from "./sheet.tsx";
import { Smooth } from "./smooth.tsx";
import { RunInTerminal } from "./terminal.tsx";
import { type Named, namedUnder, selectedIn } from "./web.ts";

export const replySchema = z.object({
  text: z.string(),
  phase: z.enum(["streaming", "complete"]),
  /** Paseo's name of the message, or nothing when its agent gives none. */
  id: z.string(),
});
type Props = PluginTimelineItemProps<z.output<typeof replySchema>>;

const nameOf = (text: string) => {
  let hash = 0;
  for (let at = 0; at < text.length; at++) hash = (hash * 31 + text.charCodeAt(at)) | 0;
  return hash.toString(36);
};

export function Reply({ item, theme, agentId, layout }: Props) {
  const { text, phase, id } = item.data;
  return (
    <Paragraphs
      id={id}
      text={text}
      ready={phase === "complete"}
      theme={theme}
      agentId={agentId}
      compact={layout.compact}
    />
  );
}

interface ParagraphsProps {
  /** Keeps two replies with the same words apart. A message of the inbox has none: its comments show in the chat and in the inbox. */
  id?: string;
  text: string;
  /** False while the text still grows: it takes comments once it is whole. */
  ready: boolean;
  theme: Theme;
  agentId: string;
  compact: boolean;
}

/** A text of the agent, each part of which takes comments. */
export function Paragraphs({ id = "", text, ready, theme, agentId, compact }: ParagraphsProps) {
  const parts = useMemo(() => blocks(text), [text]);
  const reply = useMemo(() => (ready ? nameOf(id + text) : ""), [id, ready, text]);
  const { comments, save } = useComments(agentId);
  const drafts = useDrafts();
  const workspaceId = useAgent(agentId, (agent) => agent.workspaceId) ?? "";
  const [chosen, choose] = useState<number | null>(null);
  return (
    <View>
      {parts.map((part, index) => (
        <Part
          key={index}
          part={part}
          at={{ agentId, reply, block: index }}
          workspaceId={workspaceId}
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
            const at = { agentId, reply, block: index };
            setDraft(at, draft && { ...at, ...draft });
          }}
          save={(id, passage, words) => save({ id, reply, block: index, passage }, words)}
        />
      ))}
    </View>
  );
}

/** Where a part is on screen, for its comments' pills, and what ⌘⇧L does on words selected in it. */
function useSpot(at: Place, ready: boolean, body: RefObject<View | null>, comment: () => void) {
  const latest = useRef(comment);
  useEffect(() => {
    latest.current = comment;
  });
  const { agentId, reply, block } = at;
  useEffect(() => {
    if (!ready) return;
    const spot = { agentId, reply, block };
    place(spot, body.current);
    const leave = onComment(() => {
      if (!selectedIn(body.current)) return false;
      latest.current();
      return true;
    });
    return () => {
      place(spot, null);
      leave();
    };
  }, [agentId, block, body, ready, reply]);
}

/** The colour behind a part: one the pointer is on, or one that has a comment waiting. */
function Behind({ color }: { color: string }) {
  return (
    <View
      style={{
        position: "absolute",
        left: -8,
        right: -8,
        top: -3,
        bottom: -3,
        borderRadius: 6,
        backgroundColor: color,
      }}
    />
  );
}

/** The text itself, or its diagram. By touch, a press on it shows the comment button. */
function Written({
  text,
  agentId,
  workspaceId,
  theme,
  compact,
  ready,
  press,
}: {
  text: string;
  agentId: string;
  workspaceId: string;
  theme: Theme;
  compact: boolean;
  ready: boolean;
  press(): void;
}) {
  const source = ready ? mermaidIn(text) : null;
  const written =
    source === null ? (
      <Markdown>{text}</Markdown>
    ) : (
      <Diagram
        text={text}
        source={source}
        theme={theme}
        workspaceId={workspaceId}
        compact={compact}
      />
    );
  if (!ready) return written;
  if (compact)
    return (
      <Pressable accessibilityHint="Shows the comment button" onPress={press}>
        {written}
      </Pressable>
    );
  return source === null ? (
    <Peeking agentId={agentId} theme={theme}>
      {written}
    </Peeking>
  ) : (
    written
  );
}

/** At the corner of a part, for a mouse and for the keyboard. */
function CommentButton({
  text,
  theme,
  shown,
  focus,
  press,
}: {
  text: string;
  theme: Theme;
  shown: boolean;
  focus(on: boolean): void;
  press(): void;
}) {
  const { colors } = theme;
  return (
    <Pressable
      onFocus={() => focus(true)}
      onBlur={() => focus(false)}
      accessibilityRole="button"
      accessibilityLabel={`Comment on "${plain(text).slice(0, 60)}"`}
      onPress={press}
      style={({ hovered }: Press) => ({
        position: "absolute",
        right: -6,
        top: -5,
        width: 28,
        height: 28,
        borderRadius: 7,
        opacity: shown ? 1 : 0,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: hovered ? colors.surface2 : colors.surface1,
      })}
    >
      <Icon name="MessageSquarePlus" size={15} color={colors.foreground} />
    </Pressable>
  );
}

interface PartProps {
  part: Block;
  at: Place;
  workspaceId: string;
  theme: Theme;
  compact: boolean;
  ready: boolean;
  chosen: boolean;
  choose(on: boolean): void;
  comments: readonly Comment[];
  draft: Draft | undefined;
  setDraft(draft: Pick<Draft, "id" | "passage" | "words" | "open"> | null): void;
  save(id: string | null, passage: string, words: string): Promise<void>;
}

/** The field of a part: whether it is open in this view, and what opens, fills, and closes it. */
function useField({ part: { text }, theme, compact, draft, setDraft, save, choose }: PartProps) {
  const here = useContext(InView);
  const editing = draft?.open === here ? (draft.id ?? "new") : null;
  const sheets = useSheets(compact);
  const edit = (id: string | null, passage: string, words: string) =>
    setDraft(
      draft?.id === id && draft.passage === passage
        ? { ...draft, open: here }
        : { id, passage, words, open: here },
    );
  const close = (how: Closing, id: string | null, passage: string, start: string) => {
    hideKeyboard();
    const words = draft?.words.trim() ?? "";
    if (how === "keep" && (words || start)) void save(id, passage, words);
    // Esc hides the field: its words are there when it opens again.
    setDraft(
      how === "hide" && words && words !== start ? { id, passage, words, open: null } : null,
    );
    choose(false);
  };
  const field = (id: string | null, passage: string, start: string) => (
    <Field
      key={id ?? "new"}
      theme={theme}
      compact={compact}
      words={draft?.words ?? start}
      about={passage === text && !sheets ? null : passage}
      off={!draft?.words.trim() && !start}
      change={(words) => setDraft({ id, passage, words, open: here })}
      close={(how) => close(how, id, passage, start)}
    />
  );
  return { editing, sheets, edit, close, field };
}

/** With a mouse, the button shows on the part under the pointer. By touch, on the part tapped. */
function Part(props: PartProps) {
  const { part, at, workspaceId, theme, compact, ready, chosen, choose, comments, draft, save } =
    props;
  const { colors } = theme;
  const [over, setOver] = useState(false);
  const [focused, setFocused] = useState(false);
  const body = useRef<View>(null);
  const { editing, sheets, edit, close, field } = useField(props);
  const inline = sheets ? null : editing;
  /** About the words that are selected in it, or else about the whole part. */
  const comment = () => {
    const words = selectedIn(body.current);
    edit(null, words ?? draft?.passage ?? part.text, "");
  };
  useSpot(at, ready, body, comment);
  const marked = ready && (editing !== null || chosen || ((over || focused) && !compact));
  const noted = comments.some((comment) => !comment.sentAt);
  const old = comments.find(({ id }) => id === editing);
  return (
    <View
      style={{ paddingTop: part.gap, zIndex: over ? 1 : 0 }}
      onPointerEnter={() => setOver(true)}
      onPointerLeave={() => setOver(false)}
    >
      <View ref={body} style={{ zIndex: over ? 1 : 0 }}>
        <Behind
          color={
            marked
              ? thin(colors.foreground, 0.05)
              : noted
                ? thin(colors.statusWarning, 0.08)
                : "transparent"
          }
        />
        <Written
          text={part.text}
          agentId={at.agentId}
          workspaceId={workspaceId}
          theme={theme}
          compact={compact}
          ready={ready}
          press={() => choose(!chosen)}
        />
        {ready && !compact && editing === null ? (
          <CommentButton
            text={part.text}
            theme={theme}
            shown={marked}
            focus={setFocused}
            press={comment}
          />
        ) : null}
      </View>
      {ready ? (
        <RunInTerminal text={part.text} theme={theme} workspaceId={workspaceId} compact={compact} />
      ) : null}
      <Smooth>
        {compact && chosen && editing === null ? (
          <View style={{ paddingTop: 8, flexDirection: "row" }}>
            <Button label="Comment" icon="MessageSquarePlus" theme={theme} tall onPress={comment} />
          </View>
        ) : null}
        {comments.map((comment) =>
          inline === comment.id ? (
            field(comment.id, comment.passage, comment.text)
          ) : (
            <Note
              key={comment.id}
              comment={comment}
              about={comment.passage === part.text ? null : comment.passage}
              theme={theme}
              edit={() => edit(comment.id, comment.passage, comment.text)}
              remove={() => void save(comment.id, comment.passage, "")}
            />
          ),
        )}
        {inline === "new" ? field(null, draft?.passage ?? part.text, "") : null}
      </Smooth>
      {sheets ? (
        <Sheet
          title="Your comment"
          open={editing !== null}
          close={() => close("hide", draft?.id ?? null, draft?.passage ?? "", old?.text ?? "")}
        >
          {editing !== null && draft ? field(draft.id, draft.passage, old?.text ?? "") : null}
        </Sheet>
      ) : null}
    </View>
  );
}

/** The parts that can take a comment on the words that are selected in them. */
const parts = new Set<() => boolean>();
function onComment(take: () => boolean) {
  parts.add(take);
  return () => void parts.delete(take);
}
export const commentOnSelection = () => [...parts].some((take) => take());

const REST = 350;

/** A pointer that rests on a file or a pull request shows some of it, beside the word. */
function Peeking({
  agentId,
  theme,
  children,
}: {
  agentId: string;
  theme: Theme;
  children: React.ReactNode;
}) {
  const view = useRef<View>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [named, setNamed] = useState<Named | null>(null);
  const [room, setRoom] = useState(0);
  const under = useRef<string | null>(null);
  const later = useCallback((next: Named | null) => {
    if (under.current === (next?.text ?? null)) return;
    under.current = next?.text ?? null;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNamed(next), REST);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <View
      ref={view}
      onLayout={(event) => setRoom(event.nativeEvent.layout.width)}
      onPointerMove={(event) => {
        const next = namedUnder(event, view.current);
        later(next && canPeek(next.text) ? next : null);
      }}
      onPointerLeave={() => {
        under.current = null;
        clearTimeout(timer.current);
        setNamed(null);
      }}
    >
      {children}
      {named ? <Peek named={named} agentId={agentId} room={room} theme={theme} /> : null}
    </View>
  );
}

/** The words of a comment on less than a whole part. */
function About({ passage, theme }: { passage: string; theme: Theme }) {
  return (
    <Text
      numberOfLines={2}
      style={{
        ...type(theme).quiet,
        fontSize: size(theme).small + 1,
        lineHeight: 18,
        paddingLeft: 8,
        borderLeftWidth: 2,
        borderLeftColor: thin(theme.colors.foreground, 0.25),
      }}
    >
      {plainLines(passage)}
    </Text>
  );
}

function Note({
  comment,
  about,
  theme,
  edit,
  remove,
}: {
  comment: Comment;
  about: string | null;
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
            {sent ? "Sent" : "Goes with your next message"}
          </Text>
          {sent ? null : (
            <>
              <IconButton icon="Pencil" label="Change the comment" theme={theme} onPress={edit} />
              <IconButton icon="Trash2" label="Delete the comment" theme={theme} onPress={remove} />
            </>
          )}
        </View>
        {about ? (
          <View style={{ paddingRight: 8, paddingBottom: 6 }}>
            <About passage={about} theme={theme} />
          </View>
        ) : null}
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

type Closing = "keep" | "drop" | "hide";

interface FieldProps {
  theme: Theme;
  compact: boolean;
  words: string;
  about: string | null;
  off: boolean;
  change(words: string): void;
  close(how: Closing): void;
}

function Field({ theme, compact, words, about, off, change, close }: FieldProps) {
  const { colors } = theme;
  const { small } = size(theme);
  return (
    <View style={{ paddingTop: 8 }}>
      <View
        style={{
          borderRadius: 8,
          borderWidth: 1,
          borderColor: accentInk(theme),
          backgroundColor: colors.surface1,
        }}
      >
        {about ? (
          <View style={{ paddingHorizontal: 12, paddingTop: 10 }}>
            <About passage={about} theme={theme} />
          </View>
        ) : null}
        <Growing
          autoFocus
          theme={theme}
          compact={compact}
          label="Your comment"
          placeholder="Write a comment"
          words={words}
          change={change}
          press={keys({ keep: () => close("keep"), leave: () => close("hide") })}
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
          {compact ? null : (
            <Text
              style={{ flex: 1, paddingLeft: 4, color: colors.foregroundMuted, fontSize: small }}
            >
              ⌘↵ adds it to your message, esc closes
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
