import { ScrollView } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";
import { commentKeys, Button, Growing, IconButton } from "./controls.tsx";
import { accentInk, MONO, size, type Theme, thin, type } from "./look.ts";
import {
  type Area,
  cardAt,
  type Noted,
  type Point,
  readLine,
  type Size,
  type Spot,
} from "./pins.ts";
import { radiusOn, type StageState } from "./stage.tsx";
import type { Notes } from "./use-pins.ts";
import { hasKeyboard } from "./web.ts";

export const howTo = () =>
  `${hasKeyboard() ? "Click" : "Tap"} a place or drag a box to write a note`;

interface Shared {
  notes: Notes;
  /** The number of the first note that can be changed. */
  first: number;
  keep(): void;
  send(): void;
  theme: Theme;
}

const SIDE = 320;

/** Every note of the picture, beside it, by its number. */
export function NoteList({ start, notes, first, keep, send, theme }: Shared & { start: Noted }) {
  const { colors } = theme;
  const empty = !start.lines.length && !notes.pins.length;
  return (
    <View
      style={{
        width: SIDE,
        borderLeftWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface0,
      }}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 12, gap: 8 }}
      >
        {empty ? <Text style={{ ...type(theme).quiet, padding: 4 }}>{howTo()}</Text> : null}
        {start.lines.map((line, index) => (
          // Its number is in the picture for good.
          <Note
            key={`had-${index}`}
            number={start.first + index}
            {...readLine(line)}
            theme={theme}
          />
        ))}
        {notes.pins.map((pin, index) => (
          <Note
            key={pin.id}
            number={first + index}
            place={pin}
            words={pin.words}
            lit={notes.over === pin.id}
            field={
              notes.open === pin.id
                ? { change: (words) => notes.write(pin.id, words), keep, send }
                : undefined
            }
            edit={() => notes.edit(pin.id)}
            remove={() => notes.remove(pin.id)}
            theme={theme}
          />
        ))}
      </ScrollView>
    </View>
  );
}

const CARD = 300;

/** On a narrow page no list fits beside the picture: a note is at its place while it is open. */
export function AtPlace({
  picture,
  stage,
  notes,
  first,
  keep,
  send,
  theme,
}: Shared & { picture: Size; stage: StageState }) {
  const { room, scale, scroll, gap } = stage;
  const shown = notes.drag?.area
    ? -1
    : notes.pins.findIndex(({ id }) => id === (notes.open ?? notes.over));
  const pin = notes.pins[shown];
  if (!pin) return null;
  const width = Math.min(CARD, room.width - 16);
  const inRoom = ({ x, y }: Point) => ({
    x: gap.x - scroll.x + x * scale,
    y: gap.above - scroll.y + y * scale,
  });
  const place = { ...inRoom(pin), ...(pin.far ? { far: inRoom(pin.far) } : {}) };
  const isOpen = notes.open === pin.id;
  return (
    <Note
      key={pin.id}
      number={first + shown}
      place={pin}
      words={pin.words}
      field={isOpen ? { change: (words) => notes.write(pin.id, words), keep, send } : undefined}
      remove={isOpen ? () => notes.remove(pin.id) : undefined}
      over={{ ...cardAt(place, room, width, radiusOn(picture, scale) * 2 * scale), width }}
      theme={theme}
    />
  );
}

/** One note: its field when it is open, or its words. */
function Note({
  number,
  place,
  words,
  lit = false,
  field,
  edit,
  remove,
  over,
  theme,
}: {
  number: number;
  place: Area | null;
  words: string;
  /** The pointer is on its number. */
  lit?: boolean;
  field?: { change(words: string): void; keep(): void; send(): void } | undefined;
  edit?: () => void;
  remove?: (() => void) | undefined;
  /** Where it lies over the picture. It is in the list otherwise. */
  over?: Spot & { width: number };
  theme: Theme;
}) {
  const { colors } = theme;
  const compact = over !== undefined;
  const accent = accentInk(theme);
  const edge = field ? accent : lit ? thin(accent, 0.6) : colors.border;
  return (
    <View
      pointerEvents={compact && !field ? "none" : "auto"}
      style={{
        borderRadius: 10,
        borderWidth: 1,
        borderColor: edge,
        backgroundColor: colors.surface1,
        ...(over
          ? { position: "absolute", ...over, boxShadow: "0 6px 24px rgba(0, 0, 0, 0.32)" }
          : {}),
      }}
    >
      <Pressable
        accessibilityRole={edit ? "button" : undefined}
        accessibilityLabel={edit ? `Edit note ${number}` : undefined}
        disabled={!edit || field !== undefined}
        onPress={edit}
      >
        <Head number={number} place={place} theme={theme} />
        {field ? null : (
          <Text
            style={{ ...type(theme).body, paddingHorizontal: 12, paddingTop: 4, paddingBottom: 12 }}
          >
            {words}
          </Text>
        )}
      </Pressable>
      {field ? (
        <View style={{ marginTop: -8, paddingBottom: 8 }}>
          <Growing
            autoFocus
            label={`Note ${number}`}
            placeholder="Write a note"
            least={0}
            words={words}
            change={field.change}
            press={commentKeys({ keep: field.keep, send: field.send, leave: field.keep })}
            theme={theme}
            compact={compact}
          />
          {hasKeyboard() ? null : (
            <View style={{ flexDirection: "row", justifyContent: "flex-end", paddingRight: 8 }}>
              <Button label="Done" theme={theme} tall onPress={field.keep} />
            </View>
          )}
        </View>
      ) : null}
      {remove ? (
        <View style={{ position: "absolute", top: 4, right: 4 }}>
          <IconButton
            icon="Trash2"
            label={`Delete note ${number}`}
            theme={theme}
            onPress={remove}
          />
        </View>
      ) : null}
    </View>
  );
}

/** The number of a note, and its place in the picture's own pixels. */
function Head({ number, place, theme }: { number: number; place: Area | null; theme: Theme }) {
  const span = (from: number, to: number | undefined) =>
    to === undefined ? `${from}` : `${from}–${to}`;
  return (
    <View
      style={{
        minHeight: 36,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingLeft: 12,
        paddingRight: 36,
      }}
    >
      <Text style={type(theme).h3}>{number}</Text>
      {place ? (
        <Text
          style={{
            color: theme.colors.foregroundMuted,
            fontFamily: MONO,
            fontSize: size(theme).small,
          }}
        >
          {`x ${span(place.x, place.far?.x)}  y ${span(place.y, place.far?.y)}`}
        </Text>
      ) : null}
    </View>
  );
}
