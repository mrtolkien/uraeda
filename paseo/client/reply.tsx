import type { PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { useAgent, useComposers } from "@getpaseo/plugin/client";
import { Icon, Markdown } from "@getpaseo/plugin/client/ui";
import {
  memo,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Pressable, Text, View } from "react-native";
import { z } from "zod";
import {
  type Comment,
  isWritten,
  nameOf,
  newId,
  versionOf,
  writtenFor,
} from "../shared/comment.ts";
import { partOf, type Part as Read } from "../shared/reply.ts";
import { blocks, isTable, mermaidIn, plainLines } from "./blocks.ts";
import { Bubble } from "./bubble.tsx";
import {
  cameByKeys,
  choosePart,
  commentOnChoice,
  holdField,
  sendWith,
  useChoice,
} from "./choice.ts";
import { atChat, InView, keyOf, nounOf, type Place, place, useComments } from "./comments.ts";
import { Button, commentKeys, Growing, hideKeyboard, IconButton } from "./controls.tsx";
import { Diagram } from "./diagram.tsx";
import { Drawn } from "./drawn.tsx";
import { openField } from "./fields.ts";
import { flush } from "./kept.ts";
import { accentInk, cardColor, size, steady, type Theme, thin, type } from "./look.ts";
import { canPeek, Peek } from "./peek.tsx";
import { SentAfter } from "./sent.tsx";
import type { Asked } from "./pick.tsx";
import { Sheet, useSheets } from "./sheet.tsx";
import { Smooth } from "./smooth.tsx";
import { Table, Wide } from "./table.tsx";
import { RunInTerminal } from "./terminal.tsx";
import { bringInView, followsPage, hasKeyboard, type Named, namedUnder } from "./web.ts";
import { followEnd, goOn, holdPart, PART, toBox, unmark } from "./web-choice.ts";
import { holdWriting } from "./web-place.ts";

export const replySchema = z.object({
  text: z.string(),
  phase: z.enum(["streaming", "complete"]),
  /** Paseo's name of the message, or nothing when its agent gives none. */
  id: z.string(),
});
type Props = PluginTimelineItemProps<z.output<typeof replySchema>>;

export function Reply({ item, theme, agentId, layout }: Props) {
  const { text, phase, id } = item.data;
  const ready = phase === "complete";
  const look = steady(theme);
  return (
    <>
      <Paragraphs
        id={id}
        text={text}
        ready={ready}
        theme={look}
        agentId={agentId}
        compact={layout.compact}
        wide={!layout.compact}
      />
      {ready ? <SentAfter reply={nameOf(id, text)} agentId={agentId} theme={look} /> : null}
    </>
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
  /** Whether its tables can be wider than the text: nothing stands around it. */
  wide?: boolean;
}

/** A text of the agent, each part of which takes comments. */
export function Paragraphs({
  id = "",
  text,
  ready,
  theme,
  agentId,
  compact,
  wide = false,
}: ParagraphsProps) {
  const { parts, many } = useMemo(() => readIn(text, ready), [ready, text]);
  const own = useMemo(() => (ready ? nameOf(id, text) : ""), [id, ready, text]);
  const name = useMemo(() => (ready ? versionOf(id, text) : ""), [id, ready, text]);
  // Each part of a long reply gets its button when it ends: the scroll goes on meanwhile.
  const reply = useDeferredValue(name);
  const kept = useComments(agentId);
  const workspaceId = useAgent(agentId, (agent) => agent.workspaceId) ?? "";
  return (
    <View>
      {parts.map((part, index) => (
        <Part
          key={index}
          text={part.text}
          gap={part.gap}
          block={index}
          drawn={part.drawn}
          own={own}
          place={part.place}
          many={many}
          reply={reply}
          agentId={agentId}
          workspaceId={workspaceId}
          theme={theme}
          compact={compact}
          wide={wide}
          kept={kept}
        />
      ))}
    </View>
  );
}

/** The beginning of a line that opens or closes a block, while it is written. */
const HALF = /(^|\n) {0,3}:{1,3}$/;

/** The parts of a message, each with what is drawn in its place, and how many questions it asks. */
function readIn(text: string, isWhole: boolean) {
  let many = 0;
  const parts = blocks(isWhole ? text : text.replace(HALF, "$1"), isWhole).map((one) => {
    const drawn = partOf(one.text);
    return { ...one, drawn, place: drawn?.is === "ask" ? many++ : 0 };
  });
  return { parts, many };
}

/** Where a part is on screen, for the pointer and the keys that choose it, and for its comments. */
function useSpot(
  { agentId, reply, block, compact }: PartProps,
  body: RefObject<View | null>,
  comment: (words: string | null, first: string) => void,
) {
  const here = useContext(InView);
  const latest = useRef(comment);
  useEffect(() => {
    latest.current = comment;
  });
  useEffect(() => {
    // A reply has its name once it is whole.
    if (!reply) return;
    return place({
      agentId,
      reply,
      block,
      here,
      view: body.current,
      compact,
      comment: (words, first) => latest.current(words, first),
    });
  }, [agentId, block, body, compact, here, reply]);
  return keyOf({ agentId, reply, block, here });
}

/** The colour behind a part: one the pointer is on, or one that has a comment waiting. A bar marks the chosen one. */
function Behind({ color, bar }: { color: string; bar: string | null }) {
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
        overflow: "hidden",
      }}
    >
      {bar ? (
        <View
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            bottom: 0,
            width: 3,
            backgroundColor: bar,
          }}
        />
      ) : null}
    </View>
  );
}

/** The text itself, or its diagram. In a phone's app, a press on it chooses it: a page has its own way. */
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
      isTable(text) ? (
        <Table text={text} theme={theme} />
      ) : (
        <Markdown>{text}</Markdown>
      )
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
  if (!followsPage)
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

interface PartProps extends Place, Partial<Omit<Asked, "reply">> {
  text: string;
  gap: number;
  /** What the text is drawn as, when it is a block. */
  drawn?: Read | null;
  /** What the plugin calls the message of a block. */
  own?: string;
  workspaceId: string;
  theme: Theme;
  compact: boolean;
  wide: boolean;
  kept: ReturnType<typeof useComments>;
  /** Draws a block of the plugin's own in place of the words, with what a paragraph has behind it. */
  face?: ((shade: Shade) => ReactNode) | undefined;
}

/** What lies behind a part: its tint, and the bar of one that is chosen or has its field open. */
export interface Shade {
  tint: string;
  bar: string | null;
}

/** What draws the open field of a comment, and what closes it: in its paragraph, or in a sheet. */
export function useCommentField({
  agentId,
  theme,
  compact,
  kept,
  field,
  view,
}: Pick<PartProps, "agentId" | "theme" | "compact" | "kept"> & {
  field: Comment | undefined;
  /** Its paragraph, while the chat keeps it loaded. */
  view(): unknown;
}) {
  const { comments, type, close: end } = kept;
  const old = comments.find(({ id }) => id === field?.changes);
  // The paragraph can leave the screen while its field is open: its words are stored first.
  useEffect(() => () => flush(agentId), [agentId]);
  /** The field that has just closed: its sheet says once more that it closes, before it is drawn again. */
  const closed = useRef<string | null>(null);
  const isOpen = field !== undefined;
  useEffect(() => {
    if (isOpen) closed.current = null;
  }, [isOpen]);
  /** The words of the field are a comment: its name. */
  const keep = (words: string): string | null => {
    if (!field) return null;
    const kept = words && words !== old?.text;
    end({ ...field, text: words }, kept ? "keep" : "drop");
    unmark();
    return old?.id ?? (words ? field.id : null);
  };
  const close = (how: Closing) => {
    if (!field || closed.current === field.id) return false;
    closed.current = field.id;
    hideKeyboard();
    if (!compact) holdPart(view());
    const words = field.text.trim();
    // Esc hides the field: its words are there when it opens again.
    if (how === "hide" && words !== (old?.text ?? "")) end({ ...field, text: words }, "hide");
    else if (how === "drop") end(field, "drop");
    else {
      const id = keep(words);
      if (how === "send" && id) sendWith(agentId, id);
    }
    unmark();
    if (how === "leave" || how === "send" || (compact && !hasKeyboard())) return Boolean(words);
    // The keys go on: a comment leads to the next part, and any other end to where they were.
    if (how === "keep") goOn(view());
    else if (compact) return Boolean(words);
    else if (cameByKeys()) choosePart(keyOf({ ...field, agentId, here: field.open ?? "" }));
    else toBox(view());
    return Boolean(words);
  };
  const draw = (look: Pick<FieldProps, "inline" | "above" | "about">) =>
    field ? (
      <Field
        key={field.id}
        agentId={agentId}
        theme={theme}
        compact={compact}
        words={field.text}
        off={!field.text.trim() && !old}
        change={(words) => type({ ...field, text: words })}
        close={close}
        {...look}
      />
    ) : null;
  return { close, closed, draw };
}

/** The field of a part: whether it is open in this view, and what opens, fills, and closes it. */
function useField(props: PartProps, body: RefObject<View | null>) {
  const { text, agentId, reply, block, theme, compact, kept } = props;
  const here = useContext(InView);
  const sheets = useSheets(compact);
  const { comments, type } = kept;
  const mine = (one: Comment) => one.reply === reply && one.block === block;
  const field = comments.findLast((one) => mine(one) && one.open === here);
  const writing = useCommentField({
    agentId,
    theme,
    compact,
    kept,
    field,
    view: () => body.current,
  });
  const { close, closed } = writing;
  const isInline = field !== undefined && !sheets;
  useLayoutEffect(() => (isInline ? holdWriting(body.current) : undefined), [body, isInline]);
  /** On a phone, the chat draws the sheet: this paragraph can be folded away while it is open. */
  const inSheet = sheets && atChat(here) ? field?.id : undefined;
  useEffect(() => {
    if (inSheet) openField(agentId, { kind: "comment", id: inSheet });
  }, [agentId, inSheet]);
  /** About a passage, or a comment that waits. Words that were left there come back. */
  const edit = (passage: string | null, first = "", comment?: Comment) => {
    closed.current = null;
    const left = writtenFor(comments, { reply, block }, comment?.id);
    const again = left && (passage === null || left.passage === passage);
    const start = {
      id: newId(),
      reply,
      block,
      passage: passage ?? comment?.passage ?? text,
      text: comment?.text ?? first,
      sentAt: null,
      ...(comment ? { changes: comment.id } : {}),
    };
    type({ ...(again ? left : start), open: here });
  };
  // A sheet covers the block that it is about: one of the plugin's own comes along, whole.
  const above = sheets ? props.face?.({ tint: "transparent", bar: null }) : undefined;
  const isKnown = field?.passage === text && (!sheets || above);
  const draw = () =>
    writing.draw({ inline: !sheets, above, about: isKnown ? null : (field?.passage ?? null) });
  const shown = comments.filter((one) => mine(one) && !isWritten(one));
  return { field, shown, sheets, own: sheets && !atChat(here), edit, close, draw };
}

/**
 * A part that is chosen, by a press or with the keys, takes a comment, and so do words that are
 * selected in it. While a reply grows, only the parts that change are drawn again.
 */
const Part = memo(function Part(props: PartProps) {
  const { text, gap, reply, workspaceId, theme, compact, kept } = props;
  const ready = reply !== "";
  const { colors } = theme;
  const [over, setOver] = useState(false);
  const [room, setRoom] = useState(0);
  const body = useRef<View>(null);
  const { field, shown, sheets, own, edit, close, draw } = useField(props, body);
  const key = useSpot(props, body, edit);
  const choice = useChoice(key);
  const whole = choice !== null && choice.words === null;
  const comment = () => void commentOnChoice(false);
  const noted = shown.some((one) => !one.sentAt);
  const tint = !ready
    ? "transparent"
    : field || whole
      ? thin(colors.foreground, 0.06)
      : noted
        ? thin(colors.statusWarning, 0.08)
        : over && !compact
          ? thin(colors.foreground, 0.035)
          : "transparent";
  const above = over || choice ? 1 : 0;
  const bar = field || whole ? accentInk(theme) : null;
  return (
    <View
      testID={PART}
      style={{ paddingTop: gap, zIndex: choice ? 2 : above }}
      onPointerEnter={() => setOver(true)}
      onPointerLeave={() => setOver(false)}
    >
      <Wide on={props.wide && isTable(text)}>
        <View
          ref={body}
          style={{ zIndex: above }}
          onLayout={(event) => setRoom(event.nativeEvent.layout.width)}
        >
          {props.face ? (
            <Own press={() => choosePart(key)}>{props.face({ tint, bar })}</Own>
          ) : (
            <>
              <Behind color={tint} bar={bar} />
              <Inside {...props} press={() => choosePart(key)} />
            </>
          )}
          {choice && !field && !(whole && compact) ? (
            <Bubble
              at={choice.at}
              part={body}
              room={room}
              framed={Boolean(props.face)}
              theme={theme}
              onPress={comment}
            />
          ) : null}
        </View>
      </Wide>
      {ready && !props.face && !props.drawn ? (
        <RunInTerminal text={text} theme={theme} workspaceId={workspaceId} compact={compact} />
      ) : null}
      <Smooth>
        {compact && whole && !field ? (
          <View style={{ paddingTop: 8, flexDirection: "row" }}>
            <Button label="Comment" icon="MessageSquarePlus" theme={theme} tall onPress={comment} />
          </View>
        ) : null}
        {shown.map((one) =>
          !sheets && field?.changes === one.id ? (
            draw()
          ) : (
            <Note
              key={one.id}
              comment={one}
              about={one.passage === text ? null : one.passage}
              theme={theme}
              edit={() => edit(null, "", one)}
              remove={() => kept.act("remove", [one.id])}
            />
          ),
        )}
        {!sheets && field && !shown.some(({ id }) => id === field.changes) ? draw() : null}
      </Smooth>
      {own ? (
        <Sheet title="Your comment" open={Boolean(field)} close={() => close("hide")}>
          {draw()}
        </Sheet>
      ) : null}
    </View>
  );
});

/** What a part of a reply has in it: its words, or what is drawn from its block. */
function Inside({ press, ...props }: PartProps & { press(): void }) {
  const { text, drawn, own = "", place: at = 0, many = 0, reply } = props;
  const { agentId, workspaceId, theme, compact } = props;
  const shared = { agentId, workspaceId, theme, compact };
  if (!drawn) return <Written text={text} ready={reply !== ""} press={press} {...shared} />;
  // One with controls of its own leaves each of them to a screen reader.
  const hasOwn = drawn.is === "ask" || drawn.is === "show" || drawn.is === "run";
  return (
    <Own {...(reply ? { press } : {})} whole={!hasOwn}>
      <Drawn part={drawn} asked={{ reply: own, place: at, many }} version={reply} {...shared} />
    </Own>
  );
}

/** A block of the plugin's own, on screen. In a phone's app, a press on it chooses it, as on words. */
function Own({
  children,
  press,
  whole = true,
}: {
  children: ReactNode;
  /** Nothing takes a comment while it is still written. */
  press?(): void;
  /** Whether a screen reader reads it as one. */
  whole?: boolean;
}) {
  if (followsPage) return children;
  return (
    <Pressable accessible={whole} accessibilityHint="Shows the comment button" onPress={press}>
      {children}
    </Pressable>
  );
}

/** A block of the plugin's own that takes comments as a paragraph of a reply does. */
export function Commentable({
  agentId,
  reply,
  passage,
  theme,
  compact,
  face,
}: {
  agentId: string;
  /** What its comments call it, as they call a reply by its name. */
  reply: string;
  /** What a comment on all of it is about. */
  passage: string;
  theme: Theme;
  compact: boolean;
  face(shade: Shade): ReactNode;
}) {
  const kept = useComments(agentId);
  return (
    <Part
      text={passage}
      gap={0}
      block={0}
      reply={reply}
      agentId={agentId}
      workspaceId=""
      theme={steady(theme)}
      compact={compact}
      wide={false}
      kept={kept}
      face={face}
    />
  );
}

const REST = 350;

/** A pointer that rests on a file or a pull request shows some of it, beside the word. */
function Peeking({
  agentId,
  theme,
  children,
}: {
  agentId: string;
  theme: Theme;
  children: ReactNode;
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

/** What goes with the next message, or went, where it was written. */
export function Note({
  comment,
  about,
  theme,
  edit,
  remove,
}: {
  comment: Pick<Comment, "text" | "sentAt" | "question">;
  about: string | null;
  theme: Theme;
  edit(): void;
  remove(): void;
}) {
  const { colors } = theme;
  const sent = comment.sentAt !== null;
  const noun = nounOf(comment);
  const { small, base } = size(theme);
  return (
    <View style={{ paddingTop: 8 }}>
      <View
        style={{
          borderRadius: 8,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: cardColor(theme),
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
              <IconButton icon="Pencil" label={`Change the ${noun}`} theme={theme} onPress={edit} />
              <IconButton
                icon="Trash2"
                label={`Delete the ${noun}`}
                theme={theme}
                onPress={remove}
              />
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

/** `leave`: the user pressed elsewhere. */
type Closing = "keep" | "send" | "drop" | "hide" | "leave";

interface FieldProps {
  agentId: string;
  theme: Theme;
  compact: boolean;
  words: string;
  /** Under its part, and not in a sheet of its own. */
  inline: boolean;
  /** What it is about, drawn whole: a press on it leaves the field as it is. */
  above?: ReactNode;
  about: string | null;
  off: boolean;
  change(words: string): void;
  /** True when it had words. */
  close(how: Closing): boolean;
}

function Field(props: FieldProps) {
  const { agentId, theme, compact, words, inline, above, about, off, change, close } = props;
  const [composer] = useComposers({ agentId });
  const view = useRef<View>(null);
  const last = useRef(close);
  useEffect(() => {
    last.current = close;
  });
  useEffect(() => holdField({ view: view.current, leave: () => last.current("leave") }), []);
  useEffect(() => {
    if (!compact) return followEnd(view.current);
    // In a popover on a phone, the field can open under the bottom of its sheet.
    if (inline) bringInView(view.current);
    return undefined;
  }, [compact, inline]);
  const send = () => {
    if (off) return;
    close("send");
    // The message box takes the comment once it is on screen, and then goes: see `CommentChips`.
    composer?.focus().catch((error) => console.error("The message was not sent", error));
  };
  const byKeys = !compact && hasKeyboard();
  return (
    <View ref={view} style={{ paddingTop: 8, gap: 12 }}>
      {above}
      <View
        testID="uraeda-field"
        style={{
          borderRadius: 8,
          borderWidth: 1,
          borderColor: accentInk(theme),
          backgroundColor: cardColor(theme),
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
          least={compact ? 64 : 40}
          change={change}
          press={commentKeys({ keep: () => close("keep"), send, leave: () => close("hide") })}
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
          {byKeys ? null : (
            <Button label="Cancel" theme={theme} tall={compact} onPress={() => close("drop")} />
          )}
          {followsPage ? (
            <Button
              label="Send"
              hint={byKeys ? "⌘↵" : undefined}
              theme={theme}
              tall={compact}
              off={off}
              onPress={send}
            />
          ) : null}
          <Button
            label="Comment"
            hint={byKeys ? "↵" : undefined}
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
