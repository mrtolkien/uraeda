import type {
  PluginComposerPillItemProps,
  PluginComposerPillPopoverProps,
} from "@getpaseo/plugin/client";
import { useAgent, useComposers, usePaseo, useRpc, useWorkspace } from "@getpaseo/plugin/client";
import { ScrollView } from "@getpaseo/plugin/client/ui";
import { type RefObject, useEffect, useRef } from "react";
import { Platform, Text, useWindowDimensions, View } from "react-native";
import {
  attached,
  type Comment,
  comments as source,
  isQueued,
  isWritten,
  keepSent,
  newId,
  waiting as waitingOf,
  writtenFor,
} from "../shared/comment.ts";
import { plain, plainLines } from "./blocks.ts";
import { sendWith, takeSend } from "./choice.ts";
import { nounOf, useComments } from "./comments.ts";
import {
  Button,
  commentKeys,
  Growing,
  hideKeyboard,
  IconButton,
  useKeyboardLeaving,
} from "./controls.tsx";
import { finderOf } from "./find-card.ts";
import { Heading } from "./heading.tsx";
import { flush } from "./kept.ts";
import { comeBack, isSend, isUnsure, leave, leaveAlone, leftHere, wasQueued } from "./leaving.ts";
import { accentInk, type Theme, thin, type, wellColor } from "./look.ts";
import { Quotes } from "./quotes.tsx";
import { followsPage, watchChips } from "./web.ts";
import { NAME, OURS, pressSend } from "./web-dock.ts";

/** How many letters a chip shows: fewer when several share the line, and never a few alone. */
const LONGEST = 28;
const SHORTEST = 8;
/** About what a letter takes, and the rest of a chip: its icon, its cross and its edges. */
const LETTER = 7.6;
const AROUND = 64;

type Composer = ReturnType<typeof useComposers>[number];

/** The workspaces that the message names have chips too, which are not this file's. */
const ownIn = (composer: Composer | undefined) =>
  (composer?.attachments ?? []).flatMap(({ sourceId, item }) =>
    sourceId === source.id ? [item] : [],
  );
const wordsOf = ({ text }: Pick<Comment, "text">) => plain(text) || text.trim();
const cut = (line: string, most: number) =>
  (line.length > most ? `${line.slice(0, most - 1).trimEnd()}…` : line) + OURS;

/** Paseo folds the chips into "4 attachments" when they do not fit: shorter ones still do. */
function lettersFor(list: readonly Comment[], room: number): number {
  const lengths = list.map((comment) => wordsOf(comment).length);
  for (let most = LONGEST; most >= SHORTEST; most--) {
    const width = lengths.reduce((sum, one) => sum + AROUND + Math.min(one, most) * LETTER, 0);
    if (width <= room) return most;
  }
  // They fold whatever is done: Paseo's list has the place for longer ones.
  return LONGEST;
}

/** How long Paseo takes at most to clear the words of a message box that is sent. */
const CLEARED = 300;
/** A phone's app tells no plugin of a press on a cross: a message that arrives says it was a send. */
const ARRIVED = 4000;
/** When a message that has to wait is in Paseo's queue. */
const QUEUED = 1000;
/** What a phone's screen leaves beside the line of chips. */
const EDGES = 56;
/** The longest passage kept with a sent comment, which shows it in one line. */
const PASSAGE = 300;
/** The comment whose chip was pressed. */
let opened: string | null = null;

const notShown = (error: unknown) => console.error("The chat does not show the comments", error);

type Shown = { composer: Composer | undefined; comments: readonly Comment[] };

const queueHas = async (
  paseo: ReturnType<typeof usePaseo>,
  agentId: string,
  list: readonly Comment[],
) => {
  const state = await paseo.agents
    .ref(agentId)
    .queue.list()
    .catch(() => null);
  return isQueued(state?.items ?? [], list);
};

/** Opens a comment from its chip, and remembers the chips whose cross was pressed. */
function useChipPresses(
  last: RefObject<Shown>,
  openPopover: PluginComposerPillItemProps["openPopover"],
) {
  const crossed = useRef(new Set<string>());
  useEffect(() => {
    // In the list of a folded line, the kind of the attachment follows its words.
    const chipOf = (words: string, place: number) => {
      const own = ownIn(last.current.composer);
      const same = own.filter(({ title }) => words.trim() === title);
      return (same.length ? same : own.filter(({ title }) => words.startsWith(title)))[place]?.id;
    };
    return watchChips(
      (words, place) => {
        const id = chipOf(words, place);
        if (!last.current.comments.some((comment) => comment.id === id)) return false;
        opened = id ?? null;
        openPopover(CommentPopover);
        return true;
      },
      (words, place) => {
        const id = chipOf(words, place);
        if (id) crossed.current.add(id);
      },
    );
  }, [last, openPopover]);
  return crossed;
}

/** Gives each comment that waits its chip. */
function fill(
  composer: Composer,
  waiting: readonly Comment[],
  { agentId, hostId, screen }: { agentId: string; hostId: string; screen: number },
) {
  const chips = new Map(ownIn(composer).map((item) => [item.id, item]));
  // In a page the chips are not shown: see `NAME`.
  const letters = lettersFor(waiting, screen - EDGES);
  const titleOf = (comment: Comment) => (followsPage ? NAME : cut(wordsOf(comment), letters));
  // A changed chip is a new one, put last: those after it follow, so that the order stays.
  const changed = waiting.findIndex((comment) => {
    const chip = chips.get(comment.id);
    return (
      chip?.text !== attached(comment) ||
      chip.title !== titleOf(comment) ||
      chip.identifier !== OURS
    );
  });
  for (const comment of changed < 0 ? [] : waiting.slice(changed)) {
    if (chips.has(comment.id))
      composer.removeAttachment({ sourceId: source.id, itemId: comment.id });
    composer.addAttachment({
      sourceId: source.id,
      item: {
        id: comment.id,
        identifier: OURS,
        title: titleOf(comment),
        subtitle: plain(comment.passage),
        url: `paseo://h/${encodeURIComponent(hostId)}/agent/${encodeURIComponent(agentId)}`,
        text: attached(comment),
        resourceType: "comment",
      },
    });
  }
}

const shortened = ({ passage, text }: Comment) => ({ passage: passage.slice(0, PASSAGE), text });

/** Takes away the chips of comments that wait no more, but for those whose message came back. */
function cameBack(
  composer: Composer,
  chips: ReadonlyMap<string, unknown>,
  comments: readonly Comment[],
): string[] {
  const back: string[] = [];
  for (const id of chips.keys()) {
    const comment = comments.find((one) => one.id === id);
    if (comment && !comment.sentAt && !isWritten(comment)) continue;
    if (comment && leftHere(id)) back.push(id);
    else composer.removeAttachment({ sourceId: source.id, itemId: id });
  }
  return back;
}

/** Sends the message once a comment that ⌘↵ ended is in it, with its last words. */
function goAlong(
  composer: Composer,
  chips: ReadonlyMap<string, { text?: string | null }>,
  waiting: Comment[],
  agentId: string,
) {
  const inBox = (id: string) => {
    const comment = waiting.find((one) => one.id === id);
    return comment !== undefined && chips.get(id)?.text === attached(comment);
  };
  if (!takeSend(agentId, inBox)) return;
  composer
    .focus()
    .then(() => pressSend())
    .catch((error) => console.error("The message was not sent", error));
}

/**
 * Keeps one chip in the message box for each comment that waits. The normal send takes them along,
 * and the cross of a chip removes its comment. In a page, the message box shows each comment whole in
 * place of its chip. A phone's app has no way in there: the chip stays, and opens the comment.
 */
export function CommentChips({
  agentId,
  workspaceId,
  openPopover,
  theme,
  layout,
}: PluginComposerPillItemProps) {
  const { comments, act, leave: left } = useComments(agentId);
  const hostId = useAgent(agentId, (agent) => agent.hostId);
  const [composer] = useComposers({ agentId });
  const keep = useRpc(keepSent);
  const paseo = usePaseo();
  const { width: screen } = useWindowDimensions();
  const prompted = useWorkspace(workspaceId, (workspace) => workspace.lastPromptAt) ?? null;
  const promptedBefore = useRef(prompted);
  const had = useRef<ReadonlySet<string>>(new Set());
  const arrival = useRef<{ before: string | null; add(): void } | null>(null);
  const last = useRef({ composer, comments });
  /** What was typed while the chips were all there: a send clears both, one after the other or at once. */
  const words = useRef("");
  useEffect(() => {
    last.current = { composer, comments };
  });

  const crossed = useChipPresses(last, openPopover);
  const leaving = useKeyboardLeaving();

  useEffect(() => {
    if (arrival.current && arrival.current.before !== prompted) arrival.current.add();
  }, [prompted]);

  useEffect(() => {
    if (!composer || !hostId || leaving) return;
    const chips = new Map(ownIn(composer).map((item) => [item.id, item]));
    const waiting = waitingOf(comments);
    const gone = waiting.filter((comment) => had.current.has(comment.id) && !chips.has(comment.id));
    if (gone.length) {
      const typed = composer.prompt.trim();
      const ids = gone.map(({ id }) => id);
      const arrived = prompted !== promptedBefore.current;
      const look = {
        others: chips.size,
        typed: Boolean(typed),
        crossed: ids.some((id) => crossed.current.has(id)),
        touch: Platform.OS !== "web",
        gone: ids.length,
        arrived,
      };
      const settle = (queued = false) => {
        had.current = new Set([...had.current].filter((id) => !ids.includes(id)));
        // A comment keeps its name when it is written again: this cross was not about that one.
        for (const id of ids) crossed.current.delete(id);
        if (!queued && !isSend(look)) return act("cross", ids);
        const at = new Date().toISOString();
        const noteQueued = async () => {
          if (await queueHas(paseo, agentId, gone)) wasQueued(ids);
        };
        if (!words.current) {
          leaveAlone(ids);
          setTimeout(() => void noteQueued(), QUEUED);
          return left(gone, at, true);
        }
        const list = gone.map(shortened);
        const show = (row: string) => {
          arrival.current = null;
          noteQueued()
            .then(() => keep({ agentId, id: row, ids, comments: list }))
            .catch(notShown);
        };
        const add = leave(ids, show, ARRIVED);
        arrival.current = { before: promptedBefore.current, add };
        if (arrived) add();
        left(gone, at);
      };
      const unsure = isUnsure(look);
      if (!typed && !unsure) return settle();
      let over = false;
      const later = async () => {
        // A message that waits behind a turn arrives with it: until then it is in Paseo's queue.
        const queued = unsure && (await queueHas(paseo, agentId, gone));
        if (!over) settle(queued);
      };
      const timer = setTimeout(() => void later(), unsure ? ARRIVED : CLEARED);
      return () => {
        over = true;
        clearTimeout(timer);
      };
    }
    promptedBefore.current = prompted;
    had.current = new Set(chips.keys());
    words.current = composer.prompt.trim();
    const back = cameBack(composer, chips, comments);
    if (back.length) {
      comeBack(back, (row) => keep({ agentId, id: row, ids: [], comments: [] }).catch(notShown));
      left(
        comments.filter(({ id }) => back.includes(id)),
        null,
      );
    }
    fill(composer, waiting, { agentId, hostId, screen });
    goAlong(composer, chips, waiting, agentId);
  }, [agentId, comments, composer, hostId, keep, leaving, paseo, prompted, screen, act, left]);
  if (!followsPage || !waitingOf(comments).length) return null;
  return <Quotes agentId={agentId} theme={theme} compact={layout.compact} />;
}

const About = ({ passage, theme }: Pick<Comment, "passage"> & { theme: Theme }) => (
  <Text
    style={{
      ...type(theme).quiet,
      paddingLeft: 10,
      borderLeftWidth: 2,
      borderLeftColor: thin(theme.colors.foreground, 0.25),
    }}
  >
    {plainLines(passage)}
  </Text>
);

/** One comment, opened from its chip: what it is about, and its words to change. */
function CommentPopover({ agentId, theme, layout, close }: PluginComposerPillPopoverProps) {
  const { comments, act, type: typed, close: end } = useComments(agentId);
  const comment = comments.find((one) => one.id === opened);
  const missing = !comment;
  useEffect(() => {
    if (missing) close();
  }, [close, missing]);
  useEffect(() => () => flush(agentId), [agentId]);
  if (!comment) return null;
  // Words that were left here before they were done come back.
  const left = writtenFor(comments, comment, comment.id);
  const words = left?.text ?? comment.text;
  const text = words.trim();
  const save = () => {
    hideKeyboard();
    if (left && text) end({ ...left, text }, "keep");
    close();
  };
  const send = () => {
    save();
    sendWith(agentId, comment.id);
  };
  const remove = () => {
    hideKeyboard();
    act("remove", [comment.id, ...(left ? [left.id] : [])]);
    close();
  };
  const find = finderOf(agentId, comment);
  const noun = nounOf(comment);
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1 }}
      contentContainerStyle={{ padding: 14, gap: 12 }}
    >
      {layout.compact ? null : (
        <Heading icon="MessageSquare" title={`Your ${noun}`} theme={theme}>
          {find ? (
            <IconButton
              icon="LocateFixed"
              label="Show it in the chat"
              theme={theme}
              onPress={() => {
                close();
                find();
              }}
            />
          ) : null}
          <IconButton icon="Trash2" label={`Delete the ${noun}`} theme={theme} onPress={remove} />
        </Heading>
      )}
      <About passage={comment.passage} theme={theme} />
      <View
        testID="uraeda-field"
        style={{
          borderRadius: 8,
          borderWidth: 1,
          borderColor: accentInk(theme),
          backgroundColor: wellColor(theme),
        }}
      >
        <Growing
          autoFocus
          theme={theme}
          compact={layout.compact}
          label={`Your ${noun}`}
          placeholder={noun === "answer" ? "Write an answer" : "Write a comment"}
          words={words}
          change={(next) =>
            typed({
              ...(left ?? { ...comment, id: newId(), changes: comment.id }),
              text: next,
              open: "",
            })
          }
          press={commentKeys({ keep: save, send, leave: close })}
        />
        <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8, padding: 8 }}>
          {/* On a phone, the sheet has its own title, with no place for a button beside it. */}
          {layout.compact ? (
            <Button icon="Trash2" label="Delete" theme={theme} tall onPress={remove} />
          ) : null}
          <Button
            label="Done"
            theme={theme}
            tall={layout.compact}
            strong
            off={!text}
            onPress={save}
          />
        </View>
      </View>
    </ScrollView>
  );
}
