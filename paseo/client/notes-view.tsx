import { Modal } from "@getpaseo/plugin/client/ui";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Modal as Plain, Pressable, Text, View } from "react-native";
import { Button, IconButton } from "./controls.tsx";
import { boxFor, type Job, remember } from "./jobs.ts";
import { inkColor, MONO, size, type Theme, type } from "./look.ts";
import { AtPlace, howTo, NoteList } from "./note-list.tsx";
import { lineOf, type Noted, pinsWith } from "./pins.ts";
import { Stage, type StageState, useStage } from "./stage.tsx";
import { usePins, written } from "./use-pins.ts";
import {
  density,
  fillPage,
  keepKeys,
  type Keys,
  putInBox,
  sendAfter,
  toPage,
  underWindow,
  withPins,
} from "./web-annotate.ts";
import { hasKeyboard } from "./web.ts";

/** ⌘↵ sends, and Esc leaves. The field of a note has its own keys: see `commentKeys`. */
function useKeys(
  page: React.RefObject<View | null>,
  open: number | null,
  /** `where` it is drawn: another place has another view in it. */
  { where, send, leave }: { where: Place; send(): void; leave: (() => void) | null },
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
  useLayoutEffect(
    () => fillPage(page.current, where !== "tab", (event) => latest.current(event)),
    [page, where],
  );
  useEffect(() => keepKeys(page.current), [page, open]);
}
/** In its own tab, or over the page: in Paseo's dialog, or in a plain one on a narrow page. */
type Place = "tab" | "wide" | "narrow";

/** What a picture has already: notes that can be changed, or lines whose numbers are in the picture. */
function startOf({ noted, marked, had }: Job): Noted {
  if (had) return pinsWith(had, noted);
  return { pins: [], ...(noted ?? { first: marked + 1, lines: [] }) };
}

/** The other pictures of the same report. */
export interface Others {
  at: number;
  many: number;
  go(by: 1 | -1): void;
}

/** The notes of a picture, and what puts them in the message box or leaves them. */
function useNotes(job: Job, done: () => void) {
  const { picture, place } = job;
  const [start] = useState(() => startOf(job));
  const notes = usePins(start.pins, job.kept);
  const first = start.first + start.lines.length;
  /** Where it goes once the user says that the notes can be lost. */
  const [leaving, setLeaving] = useState<(() => void) | null>(null);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState("");
  const page = useRef<View>(null);
  const pins = written(notes.pins);
  useEffect(() => {
    job.kept = notes.pins;
  }, [job, notes.pins]);
  const leave = (to = done) => {
    if (busy) return;
    if (leaving) setLeaving(null);
    else if (notes.changed && pins.length) setLeaving(() => to);
    else to();
  };
  const finish = async (sends: boolean) => {
    if (busy || !pins.length) return;
    setBusy(true);
    setWrong("");
    try {
      const blob = await withPins(picture, pins, first);
      const box = await boxFor(job);
      const lines = [...start.lines, ...pins.map(lineOf)];
      await putInBox(box, blob, { size: picture, first: start.first, lines }, place);
      remember({ picture, blob, pins, first: start.first, lines: start.lines });
      const editor = page.current;
      done();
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
  /** A press beside the picture, as in Paseo's own view of one, unless notes would be lost. */
  const beside = () => {
    if (notes.open !== null) keep();
    else if (!notes.changed || !pins.length) leave();
  };
  return {
    ...{ page, start, notes, first, busy, wrong, leaving },
    ...{ leave, keep, back, beside, send },
    add: () => void finish(false),
    stay: () => setLeaving(null),
    empty: !pins.length,
  };
}

/** A picture with its notes. `leave` comes once they are in the message box too. */
export function Editor({
  job,
  theme,
  compact,
  inTab = false,
  others,
  leave: done,
}: {
  job: Job;
  theme: Theme;
  compact: boolean;
  /** It stays where it is: there is nothing to close. */
  inTab?: boolean;
  others?: Others | undefined;
  leave(): void;
}) {
  const { picture } = job;
  const work = useNotes(job, done);
  const { page, start, notes, first, wrong, leaving, leave, keep, back, send } = work;
  const stage = useStage(picture, compact ? 12 : 28, compact);
  const where = inTab ? "tab" : compact ? "narrow" : "wide";
  // On a wide page, Paseo's dialog takes Esc: see `Over`.
  useKeys(page, notes.open, { where, send, leave: where === "narrow" ? back : null });
  const hint = compact && !notes.pins.length ? howTo() : "";
  const shared = { notes, first, keep, send, theme };
  const arrows = others && others.many > 1 ? { ...others, go: goWith(others, leave) } : undefined;
  return (
    // Paseo's dialog takes Esc before the field of a note can.
    <Over where={where} leave={back}>
      <View ref={page} style={{ backgroundColor: theme.colors.surface0 }}>
        <Bar
          theme={theme}
          compact={compact}
          stage={stage}
          others={compact ? undefined : arrows}
          says={leaving ? "Leave without the notes?" : wrong || hint}
          failed={Boolean(wrong) && !leaving}
          leaving={leaving !== null}
          stay={work.stay}
          close={leaving ?? (inTab ? undefined : () => leave())}
          finish={work.add}
          send={send}
          empty={work.empty}
          busy={work.busy}
        />
        <View style={{ flex: 1, minHeight: 0, flexDirection: "row" }}>
          <Stage
            picture={picture}
            stage={stage}
            notes={notes}
            first={first}
            beside={inTab ? keep : work.beside}
            edge={theme.colors.border}
          >
            {compact ? <AtPlace {...shared} picture={picture} stage={stage} /> : null}
          </Stage>
          {compact ? null : <NoteList {...shared} start={start} />}
        </View>
        {compact && arrows ? (
          <View style={{ alignItems: "center", paddingVertical: 6 }}>
            <Arrows {...arrows} theme={theme} />
          </View>
        ) : null}
      </View>
    </Over>
  );
}

/** Another picture leaves the notes of this one. */
const goWith =
  ({ go }: Others, leave: (to: () => void) => void): Others["go"] =>
  (by) =>
    leave(() => go(by));

/**
 * Over all of Paseo, with the keys. On a narrow page, Paseo's dialog is a sheet that a drag moves,
 * under a finger: the plain one is used there.
 */
function Over({
  where,
  leave,
  children,
}: {
  where: Place;
  leave(): void;
  children: React.ReactNode;
}) {
  if (where === "tab") return children;
  if (where === "narrow")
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

/** From one picture of a report to the next. */
function Arrows({ at, many, go, theme }: Others & { theme: Theme }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
      <IconButton
        icon="ChevronLeft"
        label="The picture before"
        theme={theme}
        onPress={() => go(-1)}
      />
      <Text style={{ ...figure(theme), minWidth: 44 }}>{`${at + 1} / ${many}`}</Text>
      <IconButton
        icon="ChevronRight"
        label="The next picture"
        theme={theme}
        onPress={() => go(1)}
      />
    </View>
  );
}
const figure = (theme: Theme) =>
  ({
    color: theme.colors.foregroundMuted,
    fontFamily: MONO,
    fontSize: size(theme).small,
    textAlign: "center",
  }) as const;

/** How large the picture is shown: a press on the figure makes it whole again. Fingers pinch. */
function Zoom({ stage, theme }: { stage: StageState; theme: Theme }) {
  const { scale, fit, most, zoom, whole } = stage;
  const step = (icon: string, label: string, by: number, ends: boolean) => (
    <View style={{ opacity: ends ? 0.35 : 1 }} pointerEvents={ends ? "none" : "auto"}>
      <IconButton icon={icon} label={label} theme={theme} onPress={() => zoom(by)} />
    </View>
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 2, marginLeft: -6 }}>
      {step("ZoomOut", "Zoom out", 1 / STEP, scale <= fit)}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Show the whole picture"
        onPress={whole}
      >
        <Text style={{ ...figure(theme), minWidth: 44 }}>
          {`${Math.round(scale * density() * 100)}%`}
        </Text>
      </Pressable>
      {step("ZoomIn", "Zoom in", STEP, scale >= most)}
    </View>
  );
}
const STEP = 1.25;

/** The room of the window's own buttons. */
const WINDOW = 88;

function Bar({
  theme,
  compact,
  stage,
  others,
  says,
  failed,
  leaving,
  stay,
  close,
  finish,
  send,
  empty,
  busy,
}: {
  theme: Theme;
  compact: boolean;
  stage: StageState;
  others: Others | undefined;
  says: string;
  /** What it says is why the picture did not go in the message box. */
  failed: boolean;
  leaving: boolean;
  stay(): void;
  /** None for a picture that has its own tab. */
  close: (() => void) | undefined;
  finish(): void;
  send(): void;
  /** Nothing is written: there is only a picture to look at. */
  empty: boolean;
  busy: boolean;
}) {
  const { colors } = theme;
  const words = type(theme);
  const off = empty || busy;
  const cancel = empty ? "Close" : "Cancel";
  return (
    <View
      style={{
        // On a narrow page it has the room of two lines, so that the picture stays when they go.
        minHeight: compact ? 56 : 52,
        paddingVertical: 6,
        flexDirection: "row",
        alignItems: "center",
        gap: compact ? 6 : 10,
        paddingLeft: underWindow && close ? WINDOW : 16,
        paddingRight: compact ? 10 : 16,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
      }}
    >
      {compact ? null : <Zoom stage={stage} theme={theme} />}
      {others ? <Arrows {...others} theme={theme} /> : null}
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
          <Button label="Leave" strong theme={theme} onPress={() => close?.()} />
        </>
      ) : (
        <>
          {close ? (
            compact ? (
              <IconButton icon="X" label={cancel} theme={theme} onPress={close} />
            ) : (
              <Button label={cancel} theme={theme} onPress={close} />
            )
          ) : null}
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
