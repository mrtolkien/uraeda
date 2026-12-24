import { ScrollView } from "@getpaseo/plugin/client/ui";
import { useRef, useState } from "react";
import {
  Image,
  PixelRatio,
  Pressable,
  type ScrollView as Scroller,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { IconButton } from "./controls.tsx";
import { accentInk, type Press, type Theme } from "./look.ts";
import type { ListedPicture } from "../shared/pictures.ts";
import { pinsIn } from "./pins.ts";
import { shapeOf, sizeOf } from "./picture.ts";
import { type Props, useFile, useReader } from "./report.tsx";
import { Sheet } from "./sheet.tsx";
import { Walk } from "./walking.tsx";
import { annotates } from "./web-annotate.ts";

/** Every picture has the same height, whatever its shape: a tall one takes no more room. */
const TALL = 96;
const NARROWEST = 64;
const WIDEST = 190;
const GAP = 8;

/**
 * The pictures in one line of small ones, which scrolls. A press shows one large, ready for notes
 * where they can be written. `listed` says that the names are paths of the chat's pictures, and what
 * is known of each, and `most` how many of the latest the line has: a tile before them opens the ones
 * before.
 */
export function Strip({
  names,
  listed,
  most = names.length,
  ...props
}: Props & {
  names: readonly string[];
  listed?: ReadonlyMap<string, ListedPicture>;
  most?: number;
}) {
  const { theme, compact } = props;
  const before = Math.max(0, names.length - most);
  const [at, setAt] = useState<number | null>(null);
  const [room, setRoom] = useState(0);
  const [length, setLength] = useState(0);
  const [from, setFrom] = useState(0);
  const line = useRef<Scroller>(null);
  const move = (by: 1 | -1) =>
    line.current?.scrollTo({ x: Math.max(0, from + by * room * 0.8), animated: true });
  // A finger scrolls the line, and a mouse needs something to press.
  const arrows = !compact && length > room + 1;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      {arrows ? (
        <Arrow
          icon="ChevronLeft"
          label="Earlier pictures"
          off={from <= 1}
          theme={theme}
          press={() => move(-1)}
        />
      ) : null}
      <ScrollView
        ref={line}
        horizontal
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={50}
        onScroll={(event) => setFrom(event.nativeEvent.contentOffset.x)}
        onLayout={(event) => setRoom(event.nativeEvent.layout.width)}
        onContentSizeChange={(width) => {
          setLength(width);
          // A line that has only the latest ones starts at its end, with the latest in sight.
          if (most < names.length) line.current?.scrollToEnd({ animated: false });
        }}
        style={{ flex: 1, height: TALL }}
        contentContainerStyle={{ gap: GAP }}
      >
        {before ? <Earlier many={before} theme={theme} press={() => setAt(before - 1)} /> : null}
        {names.slice(before).map((name, index) => (
          <Thumbnail
            key={name}
            {...props}
            name={name}
            chat={listed !== undefined}
            version={versionOf(listed?.get(name))}
            place={before + index + 1}
            press={() => setAt(before + index)}
          />
        ))}
      </ScrollView>
      {arrows ? (
        <Arrow
          icon="ChevronRight"
          label="More pictures"
          off={from + room >= length - 1}
          theme={theme}
          press={() => move(1)}
        />
      ) : null}
      <Opened {...props} names={names} listed={listed} at={at} go={setAt} />
    </View>
  );
}

/** What a picture of the chat is now: a file of its name can be written again. */
const versionOf = (file: ListedPicture | undefined) => (file ? `${file.at} ${file.size}` : "");

/**
 * The one that was pressed, large: over the page with its notes where they can be written, and in a
 * sheet where they cannot.
 */
function Opened({
  names,
  listed,
  at,
  go,
  ...props
}: Props & {
  names: readonly string[];
  listed: ReadonlyMap<string, ListedPicture> | undefined;
  at: number | null;
  go(at: number | null): void;
}) {
  const chat = listed !== undefined;
  const read = useReader(props.agentId, chat);
  if (annotates)
    return at === null ? null : (
      <Marked
        {...props}
        names={names}
        at={at}
        read={read}
        marked={(name) => pinsIn(listed?.get(name)?.name ?? "")}
        leave={() => go(null)}
      />
    );
  return (
    <Sheet
      title={names.length > 1 && at !== null ? `Picture ${at + 1} of ${names.length}` : "Picture"}
      open={at !== null}
      close={() => go(null)}
    >
      {at === null ? null : (
        <Large
          {...props}
          names={names}
          chat={chat}
          version={versionOf(listed?.get(names[at]!))}
          at={at}
          go={go}
        />
      )}
    </Sheet>
  );
}

/** The pictures that the line leaves out. */
function Earlier({ many, theme, press }: { many: number; theme: Theme; press(): void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Show the ${many} pictures before`}
      onPress={press}
      style={({ hovered }: Press) => ({
        width: NARROWEST,
        height: TALL,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: hovered ? accentInk(theme) : theme.colors.border,
        alignItems: "center",
        justifyContent: "center",
      })}
    >
      <Text style={{ color: theme.colors.foregroundMuted }}>{`+${many}`}</Text>
    </Pressable>
  );
}

function Arrow({
  off,
  press,
  ...button
}: {
  icon: string;
  label: string;
  off: boolean;
  theme: Theme;
  press(): void;
}) {
  return (
    <View style={{ opacity: off ? 0.3 : 1 }} pointerEvents={off ? "none" : "auto"}>
      <IconButton {...button} onPress={press} />
    </View>
  );
}

function Thumbnail({
  agentId,
  name,
  theme,
  chat,
  version,
  place,
  press,
}: Props & { name: string; chat: boolean; version: string; place: number; press(): void }) {
  const uri = useFile(agentId, name, true, chat, version);
  const [ratio, setRatio] = useState<number | null>(null);
  if (!uri) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Show picture ${place} large`}
      onPress={press}
      style={({ hovered }: Press) => ({
        width: Math.min(WIDEST, Math.max(NARROWEST, TALL * (ratio ?? 1))),
        height: TALL,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: hovered ? accentInk(theme) : theme.colors.border,
        overflow: "hidden",
        opacity: ratio === null ? 0 : 1,
      })}
    >
      <Image
        source={{ uri }}
        resizeMode="cover"
        onLoad={(event) => shapeOf(event, uri, setRatio)}
        style={{ width: "100%", height: "100%" }}
      />
    </Pressable>
  );
}

interface Shown extends Props {
  names: readonly string[];
  chat: boolean;
  version: string;
  at: number;
  go(at: number): void;
}

/** One picture over the page, with its notes, and the arrows to the others of the line. */
function Marked({
  agentId,
  theme,
  compact,
  names,
  at,
  read,
  marked,
  leave,
}: Props & {
  names: readonly string[];
  at: number;
  read(name: string): Promise<string | null>;
  marked(name: string): number;
  leave(): void;
}) {
  // The line can get more pictures meanwhile: these are the ones it had.
  const [pictures] = useState(() => ({
    at,
    many: names.length,
    read: (place: number) => read(names[place]!),
    marked: (place: number) => marked(names[place]!),
  }));
  return (
    <Walk agentId={agentId} pictures={pictures} theme={theme} compact={compact} leave={leave} />
  );
}

/** On a phone, the sheet opens on this part of the window, and has its head and the arrows too. */
const SHEET = { part: 0.65, rest: 180 };

/** One picture, whole, in the room of the window. */
function Large({ agentId, theme, compact, names, chat, version, at, go }: Shown) {
  const { height } = useWindowDimensions();
  const uri = useFile(agentId, names[at]!, true, chat, version);
  const many = names.length;
  const [pixels, setPixels] = useState<{ uri: string; width: number; height: number } | null>(null);
  // Never over 100%, where each of its pixels is one of the screen.
  const most =
    pixels?.uri === uri && pixels?.width && pixels.height
      ? {
          maxWidth: pixels.width / PixelRatio.get(),
          maxHeight: pixels.height / PixelRatio.get(),
        }
      : { opacity: 0 };
  return (
    <View style={{ gap: 12 }}>
      <View
        style={{
          height: compact ? height * SHEET.part - SHEET.rest : height * 0.62,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {uri ? (
          <Image
            accessibilityLabel={`Picture ${at + 1}`}
            source={{ uri }}
            resizeMode="contain"
            onLoad={(event) =>
              sizeOf(event, uri, (width, tall) => setPixels({ uri, width, height: tall }))
            }
            style={{ width: "100%", height: "100%", ...most }}
          />
        ) : null}
      </View>
      <View
        style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12 }}
      >
        {many > 1 ? (
          <IconButton
            icon="ChevronLeft"
            label="The picture before"
            theme={theme}
            onPress={() => go((at + many - 1) % many)}
          />
        ) : null}
        {many > 1 ? (
          <IconButton
            icon="ChevronRight"
            label="The next picture"
            theme={theme}
            onPress={() => go((at + 1) % many)}
          />
        ) : null}
      </View>
    </View>
  );
}
