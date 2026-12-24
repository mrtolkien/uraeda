import { ScrollView, useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import {
  Image,
  PixelRatio,
  Pressable,
  type ScrollView as Scroller,
  useWindowDimensions,
  View,
} from "react-native";
import { IconButton } from "./controls.tsx";
import { type Job, jobOf } from "./jobs.ts";
import { accentInk, type Press, type Theme } from "./look.ts";
import { Editor } from "./notes-view.tsx";
import { shapeOf, sizeOf } from "./picture.ts";
import { type Props, useFile } from "./report.tsx";
import { Sheet } from "./sheet.tsx";
import { annotates } from "./web-annotate.ts";

/** Every picture has the same height, whatever its shape: a tall one takes no more room. */
const TALL = 96;
const NARROWEST = 64;
const WIDEST = 190;
const GAP = 8;

/**
 * The pictures in one line of small ones, which scrolls. A press shows one large, ready for notes
 * where they can be written.
 */
export function Strip({ names, ...props }: Props & { names: readonly string[] }) {
  const { theme, compact } = props;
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
        onContentSizeChange={setLength}
        style={{ flex: 1, height: TALL }}
        contentContainerStyle={{ gap: GAP }}
      >
        {names.map((name, index) => (
          <Thumbnail
            key={name}
            {...props}
            name={name}
            place={index + 1}
            press={() => setAt(index)}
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
      {annotates ? (
        at === null ? null : (
          <Marked {...props} names={names} at={at} go={setAt} leave={() => setAt(null)} />
        )
      ) : (
        <Sheet
          title={
            names.length > 1 && at !== null ? `Picture ${at + 1} of ${names.length}` : "Picture"
          }
          open={at !== null}
          close={() => setAt(null)}
        >
          {at === null ? null : <Large {...props} names={names} at={at} go={setAt} />}
        </Sheet>
      )}
    </View>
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
  place,
  press,
}: Props & { name: string; place: number; press(): void }) {
  const uri = useFile(agentId, name);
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
  at: number;
  go(at: number): void;
}

/** One picture over the page, with its notes. The one before stays until the next is read. */
function Marked({ agentId, theme, compact, names, at, go, leave }: Shown & { leave(): void }) {
  const uri = useFile(agentId, names[at]!);
  const [shown, setShown] = useState<{ job: Job; at: number } | null>(null);
  const toast = useToast();
  const failed = useRef(() => {});
  failed.current = () => {
    toast.error("The picture cannot be shown.");
    leave();
  };
  useEffect(() => {
    if (!uri) return undefined;
    let left = false;
    jobOf(uri, () => agentId).then(
      (job) => left || setShown({ job, at }),
      () => left || failed.current(),
    );
    return () => void (left = true);
  }, [agentId, at, uri]);
  if (!shown) return null;
  const many = names.length;
  return (
    <Editor
      key={shown.job.id}
      job={shown.job}
      theme={theme}
      compact={compact}
      others={{ at: shown.at, many, go: (by) => go((shown.at + many + by) % many) }}
      leave={leave}
    />
  );
}

/** On a phone, the sheet opens on this part of the window, and has its head and the arrows too. */
const SHEET = { part: 0.65, rest: 180 };

/** One picture, whole, in the room of the window. */
function Large({ agentId, theme, compact, names, at, go }: Shown) {
  const { height } = useWindowDimensions();
  const uri = useFile(agentId, names[at]!);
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
