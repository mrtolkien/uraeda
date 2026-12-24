import type { PluginClientContext, PluginComposerPillItemProps } from "@getpaseo/plugin/client";
import { Icon, Modal, ScrollView } from "@getpaseo/plugin/client/ui";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  Image,
  Modal as Plain,
  Platform,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Button, commentKeys, Growing, IconButton } from "./controls.tsx";
import { accentInk, inkColor, type Press, size, type Theme, thin, type } from "./look.ts";
import { inside, type Mark, markOf, notesIn, type Point, type Tool } from "./marks-drawn.ts";
import {
  annotates,
  chatIsShown,
  comesTrue,
  Drawn,
  fillPage,
  holdPointer,
  keepKeys,
  type Keys,
  leaveNote,
  nearest,
  type Picture,
  pointOn,
  putInBox,
  readPicture,
  sameBytes,
  sendAfter,
  type Shown,
  toPage,
  underWindow,
  watchPictures,
  withMarks,
  wordsIn,
  workspaceShown,
} from "./web-annotate.ts";
import { hasKeyboard } from "./web.ts";
import { boxOf } from "./web-dock.ts";

interface Job {
  agentId: string;
  picture: Picture;
  /** Its place in the message box, when it is taken from there. */
  place: number | null;
  /** How many marks it came with, that can no longer be changed. */
  marked: number;
  /** The marks of a picture that was annotated here, to go on with. */
  had: Made | null;
}
interface Made {
  picture: Picture;
  /** The picture with its marks, as it was sent. */
  blob: Blob;
  marks: readonly Mark[];
  notes: ReadonlyMap<number, string>;
}

let job: Job | null = null;
const listeners = new Set<() => void>();
function show(next: Job | null) {
  job = next;
  listeners.forEach((listener) => listener());
}
const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
/** The chats on the page, by the place of their pills: an editor opens in the one of its picture. */
const chats = new Map<string, unknown>();
/** What was annotated since the app started: its marks can still be changed. */
const made: Made[] = [];
const KEPT = 10;

let reveal: (agentId: string) => Promise<void> = async () => {};

/** Opens a picture to draw on, for the message box of a session. */
export async function annotate(
  agentId: string,
  uri: string,
  { place = null, marked = 0, leave }: Pick<Shown, "leave"> & Partial<Shown>,
) {
  const read = await readPicture(uri);
  let had: Made | null = null;
  for (const one of made) if (await sameBytes(one.blob, read.blob)) had = one;
  // Two dialogs at once close each other, and one of a covered chat does not open.
  leave();
  const isShown = () => chatIsShown(chats.get(agentId));
  if (!isShown()) {
    await reveal(agentId);
    await comesTrue(isShown);
  }
  show({ agentId, picture: had?.picture ?? read, place, marked, had });
}

/** The first chat that has a tab in the workspace, for a picture whose own tab covers them. */
function chatInTabs(client: PluginClientContext) {
  const workspaceId = workspaceShown();
  const tabs = workspaceId ? client.workspaceLayout(workspaceId).get().tabs : [];
  const chat = tabs.find(({ panelId }) => panelId === "paseo/agent");
  return chat ? String(chat.params.agentId) : null;
}

/** From the views in which Paseo shows a picture large. */
export function startAnnotating(client: PluginClientContext) {
  reveal = async (agentId) => client.composers({ agentId })[0]?.focus();
  return watchPictures(({ uri, from, place, marked, leave }: Shown) => {
    const agentId = nearest(chats, from) ?? chatInTabs(client);
    if (!agentId) return false;
    annotate(agentId, uri, { place, marked, leave }).catch((error) =>
      console.error("The picture was not opened to draw on", error),
    );
    return true;
  });
}

/** The editor of a session's pictures. It draws nothing until one is opened. */
export function Annotator({ agentId, theme, layout }: PluginComposerPillItemProps) {
  const home = useRef<View>(null);
  const now = useSyncExternalStore(listen, () => job);
  useEffect(() => {
    chats.set(agentId, home.current);
    return () => void chats.delete(agentId);
  }, [agentId]);
  if (!annotates) return null;
  return (
    <View ref={home} style={{ position: "absolute" }}>
      {now?.agentId === agentId ? (
        <Editor
          key={now.picture.uri}
          job={now}
          home={home}
          theme={theme}
          compact={layout.compact}
        />
      ) : null}
    </View>
  );
}

const TOOLS: readonly { tool: Tool; icon: string; label: string }[] = [
  { tool: "box", icon: "Square", label: "Box" },
  { tool: "arrow", icon: "MoveUpRight", label: "Arrow" },
  { tool: "pen", icon: "Pencil", label: "Pen" },
];

/** The marks, with each state before the last one to go back to. */
function useMarks(had: Made | null) {
  const [states, setStates] = useState<readonly (readonly Mark[])[]>([had?.marks ?? []]);
  const [notes, setNotes] = useState<ReadonlyMap<number, string>>(had?.notes ?? new Map());
  const marks = states.at(-1)!;
  const next = useRef(Math.max(0, ...marks.map(({ id }) => id)) + 1);
  return {
    marks,
    notes,
    changed: states.length > 1 || notes !== (had?.notes ?? notes),
    id: () => next.current++,
    add: (mark: Mark) => setStates((all) => [...all, [...all.at(-1)!, mark]]),
    remove: (id: number) =>
      setStates((all) => [...all, all.at(-1)!.filter((mark) => mark.id !== id)]),
    undo: () => setStates((all) => (all.length > 1 ? all.slice(0, -1) : all)),
    back: states.length > 1,
    note: (id: number, words: string) => setNotes((all) => new Map(all).set(id, words)),
  };
}

/** ⌘↵ sends and ⌘Z takes the last mark back. A note has its own ↵ and Esc: see `commentKeys`. */
function useKeys(
  page: React.RefObject<View | null>,
  marks: readonly Mark[],
  { send, undo, leave }: { send(): void; undo(): void; leave: (() => void) | null },
) {
  const keys = (event: Keys) => {
    if (event.inField && (event.key === "Enter" || event.key === "Escape")) return;
    if (event.key === "Escape" && leave) leave();
    else if (!event.metaKey && !event.ctrlKey) return;
    else if (event.key === "Enter") send();
    // In the words of a note, it takes back what was typed.
    else if (event.key === "z" && !event.inWords) undo();
    else return;
    event.take();
  };
  const latest = useRef(keys);
  useEffect(() => {
    latest.current = keys;
  });
  // A window that gets wider or narrower has the other dialog, with another view in it.
  const wide = leave === null;
  useLayoutEffect(() => fillPage(page.current, (event) => latest.current(event)), [page, wide]);
  useEffect(() => keepKeys(page.current), [page, marks]);
}

/** Marks that are in the picture itself keep their numbers and their notes. */
function numbered({ place, marked, had }: Job, box: ReturnType<typeof boxOf>) {
  if (had) return { first: 1, notes: had.marks.map(({ id }) => had.notes.get(id) ?? "") };
  const noted = place === null ? null : notesIn(wordsIn(box), place);
  return noted ?? { first: marked + 1, notes: [] };
}

function Editor({
  job,
  home,
  theme,
  compact,
}: {
  job: Job;
  home: React.RefObject<View | null>;
  theme: Theme;
  compact: boolean;
}) {
  const { picture, place, had } = job;
  const work = useMarks(had);
  const { marks, notes } = work;
  const [old] = useState(() => numbered(job, boxOf(home.current)));
  const first = had ? 1 : old.first + old.notes.length;
  const [tool, setTool] = useState<Tool>("box");
  const [active, setActive] = useState<number | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState("");
  const page = useRef<View>(null);
  const leave = () => {
    if (busy) return;
    if (leaving || (work.changed && marks.length)) return setLeaving(!leaving);
    show(null);
  };
  const finish = async (sends: boolean) => {
    if (busy || !marks.length) return;
    setBusy(true);
    setWrong("");
    try {
      const box = boxOf(home.current);
      if (!box) throw new Error("The message box is not on the page.");
      const blob = await withMarks(picture, marks, first);
      const now = marks.map(({ id }) => notes.get(id) ?? "");
      const all = { first: old.first, notes: had ? now : [...old.notes, ...now] };
      await putInBox(box, blob, all, place === null ? undefined : { place, notes: old.notes });
      // Marks that were in the picture already cannot be taken apart.
      if (first === 1) made.push({ picture, blob, marks, notes });
      made.splice(0, made.length - KEPT);
      const editor = page.current;
      show(null);
      if (sends) await sendAfter(editor, box);
    } catch (error) {
      setWrong(error instanceof Error ? error.message : String(error));
      setBusy(false);
    }
  };
  const send = () => void finish(true);
  // On a wide page, Paseo's dialog takes Esc: see `Over`.
  useKeys(page, marks, { send, undo: work.undo, leave: compact ? leave : null });
  return (
    <Over compact={compact} page={page} leave={leave}>
      <View ref={page} style={{ backgroundColor: theme.colors.surface0 }}>
        <Bar
          theme={theme}
          compact={compact}
          tool={tool}
          setTool={setTool}
          undo={work.back ? work.undo : null}
          leaving={leaving}
          stay={() => setLeaving(false)}
          close={leaving ? () => show(null) : leave}
          finish={() => void finish(false)}
          send={send}
          off={busy || !marks.length}
        />
        <View style={{ flex: 1, minHeight: 0, flexDirection: compact ? "column" : "row" }}>
          <Canvas
            picture={picture}
            marks={marks}
            first={first}
            active={active}
            tool={tool}
            id={work.id}
            pad={compact ? 12 : 28}
            edge={theme.colors.border}
            add={(mark) => {
              work.add(mark);
              setActive(mark.id);
            }}
          />
          <Notes
            marks={marks}
            first={first}
            notes={notes}
            active={active}
            setActive={setActive}
            note={work.note}
            remove={work.remove}
            send={send}
            leave={() => toPage(page.current)}
            wrong={wrong}
            theme={theme}
            compact={compact}
          />
        </View>
      </View>
    </Over>
  );
}

/**
 * Over all of Paseo, with the keys. On a narrow page, Paseo's dialog is a sheet that a drag moves,
 * so the picture could not be drawn on: the plain one is used there.
 */
function Over({
  compact,
  page,
  leave,
  children,
}: {
  compact: boolean;
  page: React.RefObject<View | null>;
  leave(): void;
  children: React.ReactNode;
}) {
  // Paseo's dialog takes Esc before a note can.
  const escape = () => leaveNote(page.current) || leave();
  if (compact)
    return (
      <Plain visible transparent animationType="none" onRequestClose={escape}>
        {children}
      </Plain>
    );
  return (
    <Modal title="Annotate the picture" open onOpenChange={(open) => (open ? undefined : escape())}>
      <Modal.Content scrollable={false} contentContainerStyle={{ padding: 0, gap: 0 }}>
        {children}
      </Modal.Content>
    </Modal>
  );
}

/** The room of the window's own buttons. */
const WINDOW = 88;

function Bar({
  theme,
  compact,
  tool,
  setTool,
  undo,
  leaving,
  stay,
  close,
  finish,
  send,
  off,
}: {
  theme: Theme;
  compact: boolean;
  tool: Tool;
  setTool(tool: Tool): void;
  undo: (() => void) | null;
  leaving: boolean;
  stay(): void;
  close(): void;
  finish(): void;
  send(): void;
  off: boolean;
}) {
  const { colors } = theme;
  return (
    <View
      style={{
        height: 52,
        flexDirection: "row",
        alignItems: "center",
        gap: compact ? 6 : 10,
        paddingLeft: underWindow ? WINDOW : compact ? 10 : 16,
        paddingRight: compact ? 10 : 16,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
      }}
    >
      {leaving ? (
        <Text style={{ ...type(theme).h3, flex: 1 }}>Leave without the marks?</Text>
      ) : (
        <>
          <View style={{ flexDirection: "row", gap: 2 }}>
            {TOOLS.map((one) => (
              <ToolButton
                key={one.tool}
                {...one}
                on={tool === one.tool}
                theme={theme}
                compact={compact}
                press={() => setTool(one.tool)}
              />
            ))}
          </View>
          <View style={{ opacity: undo ? 1 : 0.35 }} pointerEvents={undo ? "auto" : "none"}>
            <IconButton icon="Undo2" label="Undo" theme={theme} onPress={() => undo?.()} />
          </View>
          <View style={{ flex: 1 }} />
        </>
      )}
      {leaving ? (
        <Button label="Keep drawing" theme={theme} onPress={stay} />
      ) : compact ? null : (
        <Button label="Cancel" theme={theme} onPress={close} />
      )}
      {leaving ? (
        <Button label="Leave" strong theme={theme} onPress={close} />
      ) : (
        <>
          {compact ? <IconButton icon="X" label="Cancel" theme={theme} onPress={close} /> : null}
          <Button
            label="Send"
            hint={!compact && hasKeyboard() ? "⌘↵" : undefined}
            theme={theme}
            off={off}
            onPress={send}
          />
          <Button
            label={compact ? "Add" : "Add to message"}
            strong
            theme={theme}
            off={off}
            onPress={finish}
          />
        </>
      )}
    </View>
  );
}

function ToolButton({
  icon,
  label,
  on,
  theme,
  compact,
  press,
}: {
  icon: string;
  label: string;
  on: boolean;
  theme: Theme;
  compact: boolean;
  press(): void;
}) {
  const { colors } = theme;
  const ink = on ? accentInk(theme) : colors.foregroundMuted;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-pressed={on}
      onPress={press}
      style={({ hovered }: Press) => ({
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        height: compact ? 36 : 30,
        minWidth: compact ? 38 : 0,
        paddingHorizontal: compact ? 0 : 10,
        borderRadius: 7,
        backgroundColor: on
          ? thin(colors.foreground, 0.1)
          : hovered
            ? thin(colors.foreground, 0.05)
            : "transparent",
      })}
    >
      <Icon name={icon} size={15} color={ink} />
      {compact ? null : (
        <Text style={{ color: on ? colors.foreground : ink, fontSize: size(theme).small + 1 }}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

/** How far a pointer goes on the screen before it drags. */
const LEAST = 5;

/** The picture as large as the room allows, and what is drawn on it. */
function Canvas({
  picture,
  marks,
  first,
  active,
  tool,
  pad,
  edge,
  id,
  add,
}: {
  picture: Picture;
  marks: readonly Mark[];
  first: number;
  active: number | null;
  tool: Tool;
  pad: number;
  /** The colour of its edge: a white picture is seen on a white page. */
  edge: string;
  id(): number;
  add(mark: Mark): void;
}) {
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const [drag, setDrag] = useState<readonly Point[]>([]);
  const view = useRef<View>(null);
  const { width, height } = picture;
  const scale = Math.max(
    0,
    // A small picture is shown larger, to draw on it, and never so large that it is a blur.
    Math.min((room.width - pad * 2) / width, (room.height - pad * 2) / height, 2),
  );
  const least = LEAST / (scale || 1);
  const going = markOf(-1, tool, drag, least);
  const at = (event: unknown) => inside(pointOn(view.current, event, picture), picture);
  const end = () => {
    const mark = markOf(id(), tool, drag, least);
    setDrag([]);
    if (mark) add(mark);
  };
  return (
    <View
      onLayout={({ nativeEvent }) => setRoom(nativeEvent.layout)}
      style={{ flex: 1, minHeight: 0, alignItems: "center", justifyContent: "center" }}
    >
      {scale ? (
        <View
          ref={view}
          accessibilityLabel="The picture: drag to mark it"
          onPointerDown={(event) => {
            const { button } = event.nativeEvent as { button?: number };
            if (button) return;
            holdPointer(view.current, event.nativeEvent);
            setDrag([at(event.nativeEvent)]);
          }}
          onPointerMove={(event) => {
            const point = at(event.nativeEvent);
            setDrag((all) => (all.length ? [...all, point] : all));
          }}
          onPointerUp={end}
          onPointerCancel={() => setDrag([])}
          style={{
            width: width * scale,
            height: height * scale,
            outlineWidth: 1,
            outlineStyle: "solid",
            outlineColor: edge,
            ...(Platform.OS === "web"
              ? ({ cursor: "crosshair", touchAction: "none", userSelect: "none" } as object)
              : {}),
          }}
        >
          <View pointerEvents="none" style={{ width: "100%", height: "100%" }}>
            <Image
              source={{ uri: picture.uri }}
              resizeMode="stretch"
              style={{ width: "100%", height: "100%" }}
            />
          </View>
          <Drawn
            picture={picture}
            width={width * scale}
            marks={going ? [...marks, going] : marks}
            first={first}
            active={active}
          />
        </View>
      ) : null}
    </View>
  );
}

const SIDE = 300;

/** One short note for each mark, by its number. */
function Notes({
  marks,
  first,
  notes,
  active,
  setActive,
  note,
  remove,
  send,
  leave,
  wrong,
  theme,
  compact,
}: {
  marks: readonly Mark[];
  first: number;
  notes: ReadonlyMap<number, string>;
  active: number | null;
  setActive(id: number | null): void;
  note(id: number, words: string): void;
  remove(id: number): void;
  send(): void;
  /** Gives the keys back to the page, for the next mark. */
  leave(): void;
  /** Why the picture did not go in the message box. */
  wrong: string;
  theme: Theme;
  compact: boolean;
}) {
  const { colors } = theme;
  const { height } = useWindowDimensions();
  return (
    <View
      style={{
        ...(compact
          ? { height: Math.min(260, height * 0.36), borderTopWidth: 1 }
          : { width: SIDE, borderLeftWidth: 1 }),
        borderColor: colors.border,
        backgroundColor: colors.surface1,
      }}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 12, gap: 8 }}
      >
        {wrong ? (
          <Text
            accessibilityRole="alert"
            style={{ ...type(theme).body, color: inkColor(theme, "failed"), padding: 4 }}
          >
            {wrong}
          </Text>
        ) : null}
        {marks.length ? null : (
          <Text style={{ ...type(theme).quiet, padding: 4 }}>Drag on the picture to mark it.</Text>
        )}
        {marks.map(({ id }, index) => (
          <Note
            key={id}
            number={first + index}
            words={notes.get(id)}
            active={active === id}
            turn={(on) => setActive(on ? id : null)}
            change={(words) => note(id, words)}
            press={commentKeys({ keep: leave, send, leave })}
            remove={() => remove(id)}
            theme={theme}
            compact={compact}
          />
        ))}
      </ScrollView>
    </View>
  );
}

function Note({
  number,
  words,
  active,
  turn,
  change,
  press,
  remove,
  theme,
  compact,
}: {
  number: number;
  /** Nothing until something was written. */
  words: string | undefined;
  active: boolean;
  turn(on: boolean): void;
  change(words: string): void;
  press: ReturnType<typeof commentKeys>;
  remove(): void;
  theme: Theme;
  compact: boolean;
}) {
  const { colors } = theme;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        paddingLeft: 12,
        paddingRight: 4,
        minHeight: 44,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: active ? accentInk(theme) : colors.border,
        backgroundColor: colors.surface0,
      }}
    >
      <Text style={{ ...type(theme).h3, minWidth: 14, textAlign: "center" }}>{number}</Text>
      <View
        // The field has more room above its words than under them.
        style={{ flex: 1, minWidth: 0, marginTop: -2, paddingBottom: 6 }}
        {...({ onFocus: () => turn(true), onBlur: () => turn(false) } as object)}
      >
        <Growing
          // A mark that was just drawn: a press in a note puts the cursor where it is.
          autoFocus={active && words === undefined}
          label={`Note ${number}`}
          placeholder="Write a note"
          least={0}
          words={words ?? ""}
          change={change}
          press={press}
          theme={theme}
          compact={compact}
        />
      </View>
      <IconButton icon="Trash2" label={`Delete mark ${number}`} theme={theme} onPress={remove} />
    </View>
  );
}
