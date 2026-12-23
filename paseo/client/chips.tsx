import type {
  PluginComposerPillItemProps,
  PluginComposerPillPopoverProps,
} from "@getpaseo/plugin/client";
import { useAgent, useComposers, useRpc, useWorkspace } from "@getpaseo/plugin/client";
import { ScrollView } from "@getpaseo/plugin/client/ui";
import { type RefObject, useEffect, useRef, useState } from "react";
import { Platform, Text, useWindowDimensions, View } from "react-native";
import { comments as source, keepSent } from "../shared/comment.ts";
import { plain, plainLines } from "./blocks.ts";
import { attached, type Comment, setDraft, useComments, viewOf } from "./comments.ts";
import { Button, Growing, hideKeyboard, IconButton, keys } from "./controls.tsx";
import { Heading } from "./heading.tsx";
import { accentInk, thin, type } from "./look.ts";
import { bringInView, lineWith, watchChips } from "./web.ts";

/** How many letters a chip shows: fewer when several share the line, and never a few alone. */
const LONGEST = 28;
const SHORTEST = 8;
/** About what a letter takes, and the rest of a chip: its icon, its cross and its edges. */
const LETTER = 7.6;
const AROUND = 64;

type Composer = ReturnType<typeof useComposers>[number];

const wordsOf = ({ text }: Pick<Comment, "text">) => plain(text) || text.trim();
const cut = (line: string, most: number) =>
  line.length > most ? `${line.slice(0, most - 1).trimEnd()}…` : line;

/** Paseo folds the chips into "4 attachments" when they do not fit: shorter ones still do. */
function lettersFor(list: readonly Comment[], room: number | null): number {
  if (!room) return LONGEST;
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
/** What a phone's screen leaves beside the line of chips. */
const EDGES = 56;
/** The longest passage kept with a sent comment, which shows it in one line. */
const PASSAGE = 300;
/** The comments this device sent, with their row: one that comes back with its message waits again. */
const sentHere = new Map<string, string>();
/** The comment whose chip was pressed. */
let opened: string | null = null;

type Shown = { composer: Composer | undefined; comments: readonly Comment[] };

/** Opens a comment from its chip, and remembers the chips whose cross was pressed. */
function useChipPresses(
  last: RefObject<Shown>,
  openPopover: PluginComposerPillItemProps["openPopover"],
) {
  const crossed = useRef(new Set<string>());
  useEffect(() => {
    // In the list of a folded line, the kind of the attachment follows its words.
    const chipOf = (words: string, place: number) => {
      const own = (last.current.composer?.attachments ?? []).map(({ item }) => item);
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

/** Gives each comment that waits its chip. The room of their line, once it is known. */
function fill(
  composer: Composer,
  waiting: readonly Comment[],
  { agentId, hostId, screen }: { agentId: string; hostId: string; screen: number },
) {
  const chips = new Map(composer.attachments.map(({ item }) => [item.id, item]));
  // A changed chip is a new one, put last: those after it follow, so that the order stays.
  const shown = waiting.flatMap(({ id }) => chips.get(id)?.title ?? [])[0];
  const line = Platform.OS === "web" ? (shown ? lineWith(shown) : null) : screen - EDGES;
  const letters = lettersFor(waiting, line);
  const changed = waiting.findIndex((comment) => {
    const chip = chips.get(comment.id);
    return chip?.text !== attached(comment) || chip.title !== cut(wordsOf(comment), letters);
  });
  for (const comment of changed < 0 ? [] : waiting.slice(changed)) {
    if (chips.has(comment.id))
      composer.removeAttachment({ sourceId: source.id, itemId: comment.id });
    composer.addAttachment({
      sourceId: source.id,
      item: {
        id: comment.id,
        identifier: "",
        title: cut(wordsOf(comment), letters),
        subtitle: plain(comment.passage),
        url: `paseo://h/${encodeURIComponent(hostId)}/agent/${encodeURIComponent(agentId)}`,
        text: attached(comment),
        resourceType: "comment",
      },
    });
  }
  return line;
}

/**
 * Keeps one chip in the message box for each comment that waits. The normal send takes them along,
 * and the cross of a chip removes its comment. It draws nothing of its own.
 */
export function CommentChips({ agentId, workspaceId, openPopover }: PluginComposerPillItemProps) {
  const { comments, write } = useComments(agentId);
  const hostId = useAgent(agentId, (agent) => agent.hostId);
  const [composer] = useComposers({ agentId });
  const keep = useRpc(keepSent);
  const { width: screen } = useWindowDimensions();
  const [drawn, setDrawn] = useState(0);
  const prompted = useWorkspace(workspaceId, (workspace) => workspace.lastPromptAt) ?? null;
  const promptedBefore = useRef(prompted);
  const had = useRef<ReadonlySet<string>>(new Set());
  const arrival = useRef<{ before: string | null; add(): void } | null>(null);
  const last = useRef({ composer, comments });
  useEffect(() => {
    last.current = { composer, comments };
  });

  const crossed = useChipPresses(last, openPopover);

  useEffect(() => {
    if (arrival.current && arrival.current.before !== prompted) arrival.current.add();
  }, [prompted]);

  useEffect(() => {
    if (!composer || !hostId) return;
    const chips = new Map(composer.attachments.map(({ item }) => [item.id, item]));
    const waiting = comments.filter((comment) => !comment.sentAt);
    const gone = waiting.filter((comment) => had.current.has(comment.id) && !chips.has(comment.id));
    if (gone.length) {
      const typed = composer.prompt.trim();
      const crossedOne = gone.some(({ id }) => crossed.current.has(id));
      const blind = Platform.OS !== "web" && gone.length === 1 && chips.size === 0 && !typed;
      const arrived = prompted !== promptedBefore.current;
      const settle = () => {
        const ids = new Set(gone.map((comment) => comment.id));
        // A send takes every chip and the words. A cross takes one chip, and leaves the words.
        const removed = chips.size > 0 || Boolean(typed) || crossedOne || (blind && !arrived);
        had.current = new Set([...had.current].filter((id) => !ids.has(id)));
        if (removed) {
          for (const { reply, block, passage, text } of gone) {
            // Its words come back when the paragraph is commented again.
            const at = { agentId, reply, block };
            setDraft(at, { ...at, passage, id: null, words: text, open: null });
          }
          void write((list) => list.filter((comment) => !ids.has(comment.id)));
          return;
        }
        const row = `sent-${gone[0]?.id}`;
        for (const id of ids) sentHere.set(id, row);
        const list = gone.map(({ passage, text }) => ({
          passage: passage.slice(0, PASSAGE),
          text,
        }));
        // The row goes under the message, so it waits until Paseo has that one. A message that is
        // queued behind a turn comes much later: its row does not wait for it.
        const add = () => {
          clearTimeout(late);
          arrival.current = null;
          void keep({ agentId, id: row, comments: list });
        };
        const late = setTimeout(add, ARRIVED);
        arrival.current = { before: promptedBefore.current, add };
        if (arrived) add();
        const sentAt = new Date().toISOString();
        void write((list) =>
          list.map((comment) => (ids.has(comment.id) ? { ...comment, sentAt } : comment)),
        );
      };
      const wait = typed ? CLEARED : blind && !arrived ? ARRIVED : 0;
      if (!wait) return settle();
      const timer = setTimeout(settle, wait);
      return () => clearTimeout(timer);
    }
    promptedBefore.current = prompted;
    had.current = new Set(chips.keys());
    const back: string[] = [];
    for (const id of chips.keys()) {
      const comment = comments.find((one) => one.id === id);
      if (comment && !comment.sentAt) continue;
      if (comment && sentHere.has(id)) back.push(id);
      else composer.removeAttachment({ sourceId: source.id, itemId: id });
    }
    if (back.length) {
      for (const row of new Set(back.map((id) => sentHere.get(id))))
        if (row) void keep({ agentId, id: row, comments: [] });
      for (const id of back) sentHere.delete(id);
      void write((list) =>
        list.map((comment) => (back.includes(comment.id) ? { ...comment, sentAt: null } : comment)),
      );
    }
    const line = fill(composer, waiting, { agentId, hostId, screen });
    if (!waiting.length || line) return;
    // The line of chips is measured once it is on the page.
    const timer = setTimeout(() => setDrawn((times) => times + 1), 200);
    return () => clearTimeout(timer);
  }, [agentId, comments, composer, hostId, keep, prompted, screen, write, drawn]);
  return null;
}

/** One comment, opened from its chip: what it is about, and its words to change. */
function CommentPopover({ agentId, theme, layout, close }: PluginComposerPillPopoverProps) {
  const { comments, write } = useComments(agentId);
  const comment = comments.find((one) => one.id === opened);
  const [words, setWords] = useState(comment?.text ?? "");
  const missing = !comment;
  useEffect(() => {
    if (missing) close();
  }, [close, missing]);
  if (!comment) return null;
  const { colors } = theme;
  const text = words.trim();
  const save = () => {
    hideKeyboard();
    if (text)
      void write((list) => list.map((one) => (one.id === comment.id ? { ...one, text } : one)));
    close();
  };
  const remove = () => {
    hideKeyboard();
    void write((list) => list.filter((one) => one.id !== comment.id));
    close();
  };
  const view = viewOf({ agentId, reply: comment.reply, block: comment.block });
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1 }}
      contentContainerStyle={{ padding: 14, gap: 12 }}
    >
      {layout.compact ? null : (
        <Heading icon="MessageSquare" title="Your comment" theme={theme}>
          {view ? (
            <IconButton
              icon="LocateFixed"
              label="Show it in the chat"
              theme={theme}
              onPress={() => {
                close();
                bringInView(view);
              }}
            />
          ) : null}
          <IconButton icon="Trash2" label="Delete the comment" theme={theme} onPress={remove} />
        </Heading>
      )}
      <Text
        numberOfLines={5}
        style={{
          ...type(theme).quiet,
          paddingLeft: 10,
          borderLeftWidth: 2,
          borderLeftColor: thin(colors.foreground, 0.25),
        }}
      >
        {plainLines(comment.passage)}
      </Text>
      <View
        style={{
          borderRadius: 8,
          borderWidth: 1,
          borderColor: accentInk(theme),
          backgroundColor: colors.surface0,
        }}
      >
        <Growing
          autoFocus
          theme={theme}
          compact={layout.compact}
          label="Your comment"
          placeholder="Write a comment"
          words={words}
          change={setWords}
          press={keys({ keep: save, leave: close })}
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
