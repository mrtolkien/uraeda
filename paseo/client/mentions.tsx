import {
  type PluginClientContext,
  type PluginComposer,
  type PluginComposerItemProps,
  type PluginComposerPillItemProps,
  type PluginHostProps,
  useComposer,
  useComposers,
} from "@getpaseo/plugin/client";
import { ComposerPill, ScrollView } from "@getpaseo/plugin/client/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { type Item, itemOf, matching, mentions } from "../shared/mention.ts";
import { Docked } from "./docked.tsx";
import { Dot } from "./dot.tsx";
import { type Press, size, steady, type Theme, type } from "./look.ts";
import { type Option, useOptions } from "./mention-options.ts";
import {
  cursorAfter,
  namesIn,
  type Open,
  openMention,
  withMention,
  withoutMention,
} from "./mention-words.ts";
import { keepInSight, type PageNode } from "./web.ts";
import {
  takeKeys,
  watchMention,
  watchMentionChips,
  workspaceAround,
  writeMention,
} from "./web-mention.ts";

const WEB = Platform.OS === "web";

/** `[[` in a message box names a workspace, and the agent gets which one it is. */
export function addMentions(client: PluginClientContext) {
  client.addAttachmentSource(mentions);
  client.addComposerPillItem({ id: "mentions", title: "Workspace", Component: InSession });
  client.addComposerItem({ id: "mentions", Component: InNew });
  // Paseo leaves the app for the address of a chip. The session it names is in the app.
  return watchMentionChips((words) => {
    const own = client.composers({ focused: true })[0]?.attachments ?? [];
    const named = own.find(
      ({ sourceId, item }) => sourceId === mentions.id && item.title === words,
    );
    const [there] = named ? client.composers({ agentId: named.item.id }) : [];
    void there?.focus().catch((error) => console.error("The session does not open", error));
    return Boolean(there);
  });
}

function InSession({ agentId, workspaceId, ...props }: PluginComposerPillItemProps) {
  const [composer] = useComposers({ agentId });
  return composer ? <Mentions {...props} composer={composer} here={workspaceId} /> : null;
}

/** The message box of a session that does not exist yet has no pills, and takes a control instead. */
function InNew(props: PluginComposerItemProps) {
  const composer = useComposer();
  return composer.context === "agent" ? null : (
    <Mentions {...props} composer={composer} here={null} />
  );
}

interface Props extends PluginHostProps {
  composer: PluginComposer;
  here: string | null;
}

/** How long a send takes at most to clear the words and what goes with them, one after the other. */
const CLEARED = 600;

/**
 * The words lead: what is attached follows them, also when they are undone, pasted, or typed by
 * hand. Returns what each name stands for.
 */
function useFollowed(composer: PluginComposer): Map<string, Item> {
  const [known] = useState(() => new Map<string, Item>());
  const seen = useRef(new Set<string>());
  const last = useRef<string | null>(null);
  useEffect(() => {
    const { prompt } = composer;
    const own = composer.attachments.flatMap((one) =>
      one.sourceId === mentions.id ? [one.item] : [],
    );
    for (const item of own) known.set(item.title, item);
    const named = namesIn(prompt);
    const has = ({ id }: Item) => own.some((item) => item.id === id);
    const missing = [...named].flatMap((name) => known.get(name) ?? []).filter((one) => !has(one));
    if (prompt !== last.current)
      for (const item of missing) composer.addAttachment({ sourceId: mentions.id, item });
    last.current = prompt;
    for (const item of own) if (named.has(item.title)) seen.current.add(item.id);
    const without = own.filter(({ title }) => !named.has(title));
    if (!without.length && !missing.length) return;
    const timer = setTimeout(() => {
      for (const { id, title } of without)
        if (seen.current.delete(id))
          composer.removeAttachment({ sourceId: mentions.id, itemId: id });
        // It was picked in Paseo's own list of what can be attached.
        else composer.insertText(`[[${title}]] `);
      // Its cross was pressed: its words would name nothing.
      const crossed = missing.filter(({ id }) => seen.current.delete(id));
      if (crossed.length)
        composer.setPrompt(
          crossed.reduce((text, { title }) => withoutMention(text, title), prompt),
        );
    }, CLEARED);
    return () => clearTimeout(timer);
  }, [composer, known]);
  return known;
}

function Mentions({ composer, here, theme, host, layout }: Props) {
  const known = useFollowed(composer);
  const home = useRef<View>(null);
  const [open, setOpen] = useState<Open | null>(null);
  const [around, setAround] = useState(here);
  /** The one that esc closed stays closed. */
  const left = useRef<number | null>(null);
  const before = useRef(composer.prompt);
  useEffect(
    () =>
      watchMention(home.current, (next) => {
        if (next?.from !== left.current) left.current = null;
        setOpen(left.current === null ? next : null);
        setAround(here ?? workspaceAround(home.current));
      }),
    [here],
  );
  useEffect(() => {
    if (WEB || before.current === composer.prompt) return;
    setOpen(openMention(composer.prompt, cursorAfter(before.current, composer.prompt)));
    before.current = composer.prompt;
  }, [composer.prompt]);
  const pick = ({ label }: Option) => {
    if (!open) return;
    setOpen(null);
    if (WEB) return writeMention(home.current, open, label);
    const { text, cursor } = withMention(composer.prompt, open, label);
    before.current = text;
    composer.setPrompt(text);
    composer
      .focus({ selection: { start: cursor, end: cursor } })
      .catch((error) => console.error("The message box does not take the cursor", error));
  };
  const leave = () => {
    left.current = open?.from ?? null;
    setOpen(null);
  };
  const props = {
    query: open?.query ?? "",
    known,
    hostId: host.id,
    here: around,
    theme: steady(theme),
    pick,
  };
  if (!WEB) return open ? <Pills {...props} /> : null;
  return (
    <View ref={home} style={{ position: "absolute", width: 0, height: 0 }}>
      {open ? (
        <Docked place={atBox}>
          <List {...props} view={home} {...(layout.compact ? NARROW : WIDE)} leave={leave} />
        </Docked>
      ) : null}
    </View>
  );
}

const atBox = (box: PageNode) => box;

interface Shown {
  query: string;
  known: Map<string, Item>;
  hostId: string;
  here: string | null;
  theme: Theme;
  pick(option: Option): void;
}

/** What the words name, the best first. Every name can then be typed by hand too. */
function useMatches({ query, known, hostId, here }: Shown): Option[] {
  const [taken] = useState(() => new Map([...known].map(([label, { id }]) => [label, id])));
  const options = useOptions({ hostId, here }, taken);
  useEffect(() => {
    for (const option of options) known.set(option.label, itemOf(option, hostId));
  }, [hostId, known, options]);
  return useMemo(() => {
    const found = matching(options, query);
    return [...found.filter(({ settled }) => !settled), ...found.filter(({ settled }) => settled)];
  }, [options, query]);
}

/** How many fit above the keyboard of a phone. */
const FEW = 6;

/** Paseo's own app on a phone has no page to draw a list on: they stand above the message box. */
function Pills(props: Shown) {
  return useMatches(props)
    .slice(0, FEW)
    .map((option) => (
      <ComposerPill
        key={option.label}
        icon={mentions.icon}
        label={option.label}
        title={`Mention ${option.label}`}
        onPress={() => props.pick(option)}
      />
    ));
}

/** The height of a row, and how many show at once: a phone's keyboard leaves room for few. */
const WIDE = { tall: 36, most: 8 };
const NARROW = { tall: 44, most: 5 };

interface ListProps extends Shown {
  view: React.RefObject<View | null>;
  tall: number;
  most: number;
  leave(): void;
}

/** Over the message box, as Paseo's own list of files: the best is next to the words. */
function List(props: ListProps) {
  const { query, theme, tall, most, pick, leave, view } = props;
  const matches = useMatches(props);
  const [chosen, setChosen] = useState({ query, at: 0 });
  // Other words have another best one.
  const at = chosen.query === query ? Math.min(chosen.at, matches.length - 1) : 0;
  const press = useRef<(key: string) => boolean>(() => false);
  useEffect(() => {
    press.current = (key) => {
      if (!matches.length) return false;
      const move = (by: number) =>
        setChosen({ query, at: (at + by + matches.length) % matches.length });
      if (key === "ArrowUp") move(1);
      else if (key === "ArrowDown") move(-1);
      else if (key === "Escape") leave();
      else if (key === "Enter" || key === "Tab") pick(matches[at]!);
      else return false;
      return true;
    };
  });
  useEffect(() => takeKeys(view.current, (key) => press.current(key)), [view]);
  if (!matches.length) return null;
  const { colors } = theme;
  const first = matches.findIndex(({ settled }) => settled);
  return (
    <View
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        // Paseo's pills are under it: a wider gap shows their edge.
        bottom: 8,
        maxHeight: tall * most + 10,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface1,
        overflow: "hidden",
        boxShadow: "0 4px 12px rgba(0, 0, 0, 0.18)",
      }}
    >
      {/* It opens at its end, next to the words. */}
      <ScrollView
        keyboardShouldPersistTaps="always"
        style={{ flexDirection: "column-reverse" }}
        contentContainerStyle={{ paddingVertical: 4 }}
      >
        {matches
          .map((option, index) => (
            <View key={option.agentId ?? option.workspaceId}>
              {option.settled && index === matches.length - 1 ? <Head theme={theme} /> : null}
              <Row
                option={option}
                theme={theme}
                tall={tall}
                chosen={index === at}
                press={() => pick(option)}
              />
              {index === first && first > 0 ? (
                <View style={{ height: 1, marginVertical: 4, backgroundColor: colors.border }} />
              ) : null}
            </View>
          ))
          .reverse()}
      </ScrollView>
    </View>
  );
}

const Head = ({ theme }: { theme: Theme }) => (
  <Text style={{ ...type(theme).meta, paddingHorizontal: 12, paddingTop: 6, paddingBottom: 2 }}>
    Settled
  </Text>
);

function Row({
  option,
  theme,
  tall,
  chosen,
  press,
}: {
  option: Option;
  theme: Theme;
  tall: number;
  chosen: boolean;
  press(): void;
}) {
  const { colors } = theme;
  const row = useRef<View>(null);
  useEffect(() => {
    if (chosen) keepInSight(row.current);
  }, [chosen]);
  const { project, branch, settled, state, label } = option;
  return (
    <Pressable
      ref={row}
      accessibilityRole="button"
      accessibilityLabel={`Mention ${label}`}
      onPress={press}
      style={({ hovered }: Press) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        minHeight: tall,
        paddingHorizontal: 12,
        backgroundColor: chosen || hovered ? colors.surface2 : "transparent",
      })}
    >
      <Dot state={settled ? "quiet" : state} theme={theme} />
      <Text
        numberOfLines={1}
        style={{
          flex: 1,
          color: settled ? colors.foregroundMuted : colors.foreground,
          fontSize: size(theme).base,
        }}
      >
        {label}
      </Text>
      <Text numberOfLines={1} style={{ ...type(theme).meta, maxWidth: "35%" }}>
        {project ?? branch ?? ""}
      </Text>
    </Pressable>
  );
}
