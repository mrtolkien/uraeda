import { ScrollView } from "@getpaseo/plugin/client/ui";
import { useRef, useState } from "react";
import { Image, Pressable, type ScrollView as Scroller, Text, View } from "react-native";
import type { ListedPicture } from "../shared/pictures.ts";
import { IconButton } from "./controls.tsx";
import { Gallery } from "./gallery.tsx";
import { accentInk, type Press, type Theme } from "./look.ts";
import { shapeOf } from "./picture.ts";
import { pinsIn } from "./pins.ts";
import { type Props, useFile, useReader } from "./report.tsx";

/** Every picture has the same height, whatever its shape: a tall one takes no more room. */
export const TALL = 96;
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
  inChat = false,
  ...props
}: Props & {
  names: readonly string[];
  listed?: ReadonlyMap<string, ListedPicture>;
  most?: number;
  inChat?: boolean;
}) {
  const { theme, compact } = props;
  const chat = listed !== undefined;
  const read = useReader(props.agentId, chat);
  const useUri = (agentId: string, name: string) =>
    useFile(agentId, name, true, chat, versionOf(listed?.get(name)));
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
            chat={chat}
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
      <Gallery
        {...props}
        names={names}
        at={at}
        go={setAt}
        read={read}
        marked={(name) => pinsIn(listed?.get(name)?.name ?? "")}
        useUri={useUri}
        inChat={inChat}
      />
    </View>
  );
}

/** What a picture of the chat is now: a file of its name can be written again. */
const versionOf = (file: ListedPicture | undefined) => (file ? `${file.at} ${file.size}` : "");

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
  return uri ? <Small uri={uri} place={place} theme={theme} press={press} /> : null;
}

/** One small picture, which a press shows large. */
export function Small({
  uri,
  place,
  theme,
  press,
}: {
  uri: string;
  place: number;
  theme: Theme;
  press(): void;
}) {
  const [ratio, setRatio] = useState<number | null>(null);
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
