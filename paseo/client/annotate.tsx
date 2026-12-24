import type { PluginClientContext, PluginComposerPillItemProps } from "@getpaseo/plugin/client";
import { Modal } from "@getpaseo/plugin/client/ui";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Image, Modal as Plain, Platform, Text, View } from "react-native";
import { Button, commentKeys, Growing, IconButton } from "./controls.tsx";
import { accentInk, inkColor, MONO, size, type Theme, type } from "./look.ts";
import {
  type Area,
  areaOf,
  cardAt,
  lineOf,
  type Noted,
  notesIn,
  type Pin,
  pinAt,
  pinsWith,
  type Point,
  radiusFor,
  type Size,
  type Spot,
} from "./pins.ts";
import {
  annotates,
  chatIsShown,
  comesTrue,
  Drawn,
  fillPage,
  holdPointer,
  keepKeys,
  type Keys,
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
  withPins,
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
  /** How many notes it came with, that can no longer be moved or taken out. */
  marked: number;
  /** The notes of a picture that was annotated here, to go on with. */
  had: Made | null;
}
interface Made extends Noted {
  picture: Picture;
  /** The picture with its numbers, as it was sent. */
  blob: Blob;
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
/** What was annotated since the app started: its notes can still be changed. */
const made: Made[] = [];
const KEPT = 10;

let reveal: (agentId: string) => Promise<void> = async () => {};

/** Opens a picture to write on, for the message box of a session. */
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
      console.error("The picture was not opened to write on", error),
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

const written = (pins: readonly Pin[]) => pins.filter(({ words }) => words.trim());

interface Drag {
  from: Point;
  /** The box, once it went far enough to be one. */
  area: Area | null;
}

/** The notes, and the one whose field is open. One without words goes when its field closes. */
function usePins(start: readonly Pin[]) {
  const [pins, setPins] = useState(start);
  const [open, setOpen] = useState<number | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const next = useRef(Math.max(0, ...start.map(({ id }) => id)) + 1);
  const only = (id: number | null) => {
    setPins((all) => all.filter((pin) => pin.id === id || pin.words.trim()));
    setOpen(id);
  };
  return {
    pins,
    open,
    changed: pins !== start,
    /** Opens the field of a note that is there. */
    edit: only,
    close: () => only(null),
    /** What the pointer that is down marks so far. */
    drag,
    setDrag,
    add(at: Area) {
      const id = next.current++;
      only(id);
      setPins((all) => [...all, { ...at, id, words: "" }]);
    },
    write: (id: number, words: string) =>
      setPins((all) => all.map((pin) => (pin.id === id ? { ...pin, words } : pin))),
    remove(id: number) {
      setPins((all) => all.filter((pin) => pin.id !== id));
      setOpen(null);
    },
  };
}

/** ⌘↵ sends, and Esc leaves. The field of a note has its own keys: see `commentKeys`. */
function useKeys(
  page: React.RefObject<View | null>,
  open: number | null,
  { send, leave }: { send(): void; leave: (() => void) | null },
) {
  const keys = (event: Keys) => {
    if (event.inField) return;
    if (event.key === "Escape" && leave) leave();
    else if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) send();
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
  useEffect(() => keepKeys(page.current), [page, open]);
}

/** What a picture has already: notes that can be changed, or lines whose numbers are in the picture. */
function startOf({ place, marked, had }: Job, box: ReturnType<typeof boxOf>): Noted {
  const noted = place === null ? null : notesIn(wordsIn(box), place);
  if (had) return pinsWith(had, noted);
  return { pins: [], ...(noted ?? { first: marked + 1, lines: [] }) };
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
  const { picture, place } = job;
  const [start] = useState(() => startOf(job, boxOf(home.current)));
  const notes = usePins(start.pins);
  const first = start.first + start.lines.length;
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState("");
  const page = useRef<View>(null);
  const pins = written(notes.pins);
  const leave = () => {
    if (busy) return;
    if (leaving || (notes.changed && pins.length)) return setLeaving(!leaving);
    show(null);
  };
  const finish = async (sends: boolean) => {
    if (busy || !pins.length) return;
    setBusy(true);
    setWrong("");
    try {
      const box = boxOf(home.current);
      if (!box) throw new Error("The message box is not on the page.");
      const blob = await withPins(picture, pins, first);
      const lines = [...start.lines, ...pins.map(lineOf)];
      await putInBox(box, blob, { size: picture, first: start.first, lines }, place);
      made.push({ picture, blob, pins, first: start.first, lines: start.lines });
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
  /** Closes the field, and gives the keys back to the page. */
  const keep = () => {
    toPage(page.current);
    notes.close();
  };
  const back = () => {
    if (notes.drag) notes.setDrag(null);
    else if (notes.open === null) leave();
    else keep();
  };
  // On a wide page, Paseo's dialog takes Esc: see `Over`.
  useKeys(page, notes.open, { send, leave: compact ? back : null });
  return (
    // Paseo's dialog takes Esc before the field of a note can.
    <Over compact={compact} leave={back}>
      <View ref={page} style={{ backgroundColor: theme.colors.surface0 }}>
        <Bar
          theme={theme}
          compact={compact}
          says={leaving ? "Leave without the notes?" : wrong || (notes.pins.length ? "" : HOW())}
          failed={Boolean(wrong) && !leaving}
          leaving={leaving}
          stay={() => setLeaving(false)}
          close={leaving ? () => show(null) : leave}
          finish={() => void finish(false)}
          send={send}
          off={busy || !pins.length}
        />
        <Sheet
          picture={picture}
          notes={notes}
          first={first}
          send={send}
          keep={keep}
          theme={theme}
          compact={compact}
        />
      </View>
    </Over>
  );
}

const HOW = () => `${hasKeyboard() ? "Click" : "Tap"} a place or drag a box to write a note`;

/**
 * Over all of Paseo, with the keys. On a narrow page, Paseo's dialog is a sheet that a drag moves,
 * under a finger: the plain one is used there.
 */
function Over({
  compact,
  leave,
  children,
}: {
  compact: boolean;
  leave(): void;
  children: React.ReactNode;
}) {
  if (compact)
    return (
      <Plain visible transparent animationType="none" onRequestClose={leave}>
        {children}
      </Plain>
    );
  return (
    <Modal title="Annotate the picture" open onOpenChange={(open) => (open ? undefined : leave())}>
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
  says,
  failed,
  leaving,
  stay,
  close,
  finish,
  send,
  off,
}: {
  theme: Theme;
  compact: boolean;
  says: string;
  /** What it says is why the picture did not go in the message box. */
  failed: boolean;
  leaving: boolean;
  stay(): void;
  close(): void;
  finish(): void;
  send(): void;
  off: boolean;
}) {
  const { colors } = theme;
  const words = type(theme);
  return (
    <View
      style={{
        // On a narrow page it has the room of two lines, so that the picture stays when they go.
        minHeight: compact ? 56 : 52,
        paddingVertical: 6,
        flexDirection: "row",
        alignItems: "center",
        gap: compact ? 6 : 10,
        paddingLeft: underWindow ? WINDOW : 16,
        paddingRight: compact ? 10 : 16,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
      }}
    >
      <Text
        accessibilityRole={failed ? "alert" : undefined}
        style={{
          ...(leaving ? words.h3 : words.quiet),
          ...(failed ? { color: inkColor(theme, "failed") } : {}),
          flex: 1,
        }}
      >
        {says}
      </Text>
      {leaving ? (
        <>
          <Button label="Stay" theme={theme} onPress={stay} />
          <Button label="Leave" strong theme={theme} onPress={close} />
        </>
      ) : (
        <>
          {compact ? (
            <IconButton icon="X" label="Cancel" theme={theme} onPress={close} />
          ) : (
            <Button label="Cancel" theme={theme} onPress={close} />
          )}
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

/** The least size of a number on the screen, where a large picture is shown small. */
const LEAST = 11;
/** How far a drag goes on the screen before it is a box: a finger that taps moves a little. */
const DRAG = 8;
const CARD = 300;

/** The picture as large as the room allows, its numbers, and the note that is open or under the pointer. */
function Sheet({
  picture,
  notes,
  first,
  send,
  keep,
  theme,
  compact,
}: {
  picture: Picture;
  notes: ReturnType<typeof usePins>;
  first: number;
  send(): void;
  keep(): void;
  theme: Theme;
  compact: boolean;
}) {
  const [room, setRoom] = useState<Size>({ width: 0, height: 0 });
  const [over, setOver] = useState<number | null>(null);
  const { width, height } = picture;
  const { open, drag } = notes;
  // A note without words goes when the next one is made, so the number of the box counts none.
  const pins = drag?.area
    ? [...written(notes.pins), { ...drag.area, id: 0, words: "" }]
    : notes.pins;
  const pad = compact ? 12 : 28;
  // A small picture is shown larger, and never so large that it is a blur.
  const fits = Math.min((room.width - pad * 2) / width, (room.height - pad * 2) / height, 2);
  const scale = Math.max(0, fits);
  // On a narrow page, the keyboard covers the lower half.
  const top = compact ? pad : (room.height - height * scale) / 2;
  const radius = Math.max(radiusFor(picture), LEAST / (scale || 1));
  const shown = drag?.area ? -1 : pins.findIndex(({ id }) => id === (open ?? over));
  const pin = pins[shown];
  const card = Math.min(CARD, room.width - 16);
  const inRoom = ({ x, y }: Point) => ({
    x: (room.width - width * scale) / 2 + x * scale,
    y: top + y * scale,
  });
  return (
    <View
      onLayout={({ nativeEvent }) => setRoom(nativeEvent.layout)}
      style={{ flex: 1, minHeight: 0, alignItems: "center", paddingTop: scale ? top : 0 }}
    >
      {scale ? (
        <Shot
          picture={picture}
          scale={scale}
          pointer={over !== null}
          under={(point) => pinAt(pins, point, picture, radius)?.id ?? null}
          hover={setOver}
          drag={drag}
          setDrag={notes.setDrag}
          press={(area, id) => {
            setOver(null);
            if (id === null) notes.add(area);
            else notes.edit(id);
          }}
          edge={theme.colors.border}
        >
          <Drawn
            picture={picture}
            width={width * scale}
            pins={pins}
            first={first}
            radius={radius}
          />
        </Shot>
      ) : null}
      {pin ? (
        <Card
          key={pin.id}
          pin={pin}
          number={first + shown}
          open={open === pin.id}
          at={cardAt(
            { ...inRoom(pin), far: pin.far && inRoom(pin.far) },
            room,
            card,
            radius * 2 * scale,
          )}
          width={card}
          change={(words) => notes.write(pin.id, words)}
          remove={() => notes.remove(pin.id)}
          keep={keep}
          send={send}
          theme={theme}
          compact={compact}
        />
      ) : null}
    </View>
  );
}

/** The picture itself: a press is at a place of it, or on a number, and a drag marks a box. */
function Shot({
  picture,
  scale,
  pointer,
  under,
  hover,
  drag,
  setDrag,
  press,
  edge,
  children,
}: {
  picture: Picture;
  scale: number;
  /** The pointer is on a number. */
  pointer: boolean;
  under(point: Point): number | null;
  hover(id: number | null): void;
  drag: Drag | null;
  setDrag(drag: Drag | null): void;
  press(area: Area, id: number | null): void;
  /** The colour of its edge: a white picture is seen on a white page. */
  edge: string;
  children: React.ReactNode;
}) {
  const view = useRef<View>(null);
  const at = (event: unknown) => pointOn(view.current, event, picture);
  const marked = (from: Point, event: unknown) => areaOf(from, at(event), picture, DRAG / scale);
  return (
    <View
      ref={view}
      accessibilityLabel="The picture"
      onPointerDown={({ nativeEvent }) => {
        const { button, isPrimary } = nativeEvent as { button?: number; isPrimary?: boolean };
        // A second finger marks nothing.
        if (button || !isPrimary) return;
        holdPointer(view.current, nativeEvent);
        setDrag({ from: at(nativeEvent), area: null });
      }}
      onPointerMove={({ nativeEvent }) => {
        const { pointerType, isPrimary } = nativeEvent as {
          pointerType?: string;
          isPrimary?: boolean;
        };
        if (drag && isPrimary) {
          const area = marked(drag.from, nativeEvent);
          setDrag({ from: drag.from, area: area.far ? area : null });
        } else if (pointerType === "mouse") hover(under(at(nativeEvent)));
      }}
      onPointerLeave={() => hover(null)}
      onPointerUp={({ nativeEvent }) => {
        if (!drag || !(nativeEvent as { isPrimary?: boolean }).isPrimary) return;
        setDrag(null);
        const area = marked(drag.from, nativeEvent);
        press(area, area.far ? null : under(at(nativeEvent)));
      }}
      onPointerCancel={() => setDrag(null)}
      style={{
        width: picture.width * scale,
        height: picture.height * scale,
        outlineWidth: 1,
        outlineStyle: "solid",
        outlineColor: edge,
        ...(Platform.OS === "web"
          ? ({
              cursor: pointer ? "pointer" : "crosshair",
              touchAction: "none",
              userSelect: "none",
            } as object)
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
      {children}
    </View>
  );
}

/** A note beside its place: its field when it is open, or its words under the pointer. */
function Card({
  pin,
  number,
  open,
  at,
  width,
  change,
  remove,
  keep,
  send,
  theme,
  compact,
}: {
  pin: Pin;
  number: number;
  open: boolean;
  at: Spot;
  width: number;
  change(words: string): void;
  remove(): void;
  keep(): void;
  send(): void;
  theme: Theme;
  compact: boolean;
}) {
  const { colors } = theme;
  const words = type(theme);
  return (
    <View
      pointerEvents={open ? "auto" : "none"}
      style={{
        position: "absolute",
        ...at,
        width,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: open ? accentInk(theme) : colors.border,
        backgroundColor: colors.surface1,
        boxShadow: "0 6px 24px rgba(0, 0, 0, 0.32)",
      }}
    >
      <View
        style={{
          minHeight: 36,
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          paddingLeft: 12,
          paddingRight: 4,
        }}
      >
        <Text style={words.h3}>{number}</Text>
        <Text
          style={{
            flex: 1,
            color: colors.foregroundMuted,
            fontFamily: MONO,
            fontSize: size(theme).small,
          }}
        >
          {pin.far ? `x ${pin.x}–${pin.far.x}  y ${pin.y}–${pin.far.y}` : `x ${pin.x}  y ${pin.y}`}
        </Text>
        {open ? (
          <IconButton
            icon="Trash2"
            label={`Delete note ${number}`}
            theme={theme}
            onPress={remove}
          />
        ) : null}
      </View>
      {open ? (
        <View style={{ marginTop: -8, paddingBottom: 8 }}>
          <Growing
            autoFocus
            label={`Note ${number}`}
            placeholder="Write a note"
            least={0}
            words={pin.words}
            change={change}
            press={commentKeys({ keep, send, leave: keep })}
            theme={theme}
            compact={compact}
          />
          {hasKeyboard() ? null : (
            <View style={{ flexDirection: "row", justifyContent: "flex-end", paddingRight: 8 }}>
              <Button label="Done" theme={theme} tall onPress={keep} />
            </View>
          )}
        </View>
      ) : (
        <Text style={{ ...words.body, paddingHorizontal: 12, paddingTop: 4, paddingBottom: 12 }}>
          {pin.words}
        </Text>
      )}
    </View>
  );
}
