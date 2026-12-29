import { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { Gallery } from "./gallery.tsx";
import { accentInk, type Press, type } from "./look.ts";
import { shapeOf } from "./picture.ts";
import { type Props as Session, useFile, useReader } from "./report.tsx";
import { Smooth } from "./smooth.tsx";
import { TALL } from "./strip.tsx";

interface Shot {
  path: string;
  title: string;
}
/** Of the pictures of one message. A later turn can write a file of the same name: each message reads it once. */
type Many = Session & { pictures: readonly Shot[]; version: string };

interface Shown {
  shot: Shot;
  version: string;
}

/** The room of a picture: one or two are read where they stand, and more are small. */
const LARGE = 340;
const TALLEST = 260;
const WIDEST = 200;

/** What shows one of them large, with the others beside it. */
export function useGallery({ pictures, version, ...props }: Many) {
  const [at, setAt] = useState<number | null>(null);
  const read = useReader(props.agentId, true);
  const useUri = (id: string, name: string) => useFile(id, name, true, true, version);
  const names = pictures.map(({ path }) => path);
  const gallery = names.length ? (
    <Gallery {...props} names={names} at={at} go={setAt} read={read} useUri={useUri} inChat />
  ) : null;
  return { open: setAt, gallery };
}

/** One picture alone, whose name stands beside it. */
export function Look({ shot, version, room, ...props }: Session & Shown & { room: number }) {
  const { open, gallery } = useGallery({ pictures: [shot], version, ...props });
  return (
    <>
      <Picture shot={shot} version={version} room={room} press={() => open(0)} {...props} />
      {gallery}
    </>
  );
}

/** Pictures of a reply with their names: two side by side, such as before and after, and more in lines. */
export function Shots(props: Many) {
  const { pictures, version, ...session } = props;
  const { compact, theme } = session;
  const { open, gallery } = useGallery(props);
  const look = type(theme);
  const few = pictures.length < 3;
  return (
    <Smooth>
      <View
        style={{
          flexDirection: few && compact ? "column" : "row",
          flexWrap: few ? "nowrap" : "wrap",
          gap: 12,
        }}
      >
        {pictures.map((shot, index) => {
          // A large one is named before it is seen, and a small one like a file.
          const label = (
            <Text numberOfLines={2} style={few ? look.h3 : { ...look.meta, maxWidth: WIDEST }}>
              {nameOf(shot)}
            </Text>
          );
          return (
            <View
              key={`${index} ${shot.path}`}
              style={{ gap: 6, ...(few && !compact ? { flex: 1, minWidth: 0 } : {}) }}
            >
              {few ? label : null}
              <Picture
                shot={shot}
                version={version}
                // On a phone it keeps its height: what is read there never moves.
                {...(few ? (compact ? { room: TALLEST } : { most: LARGE }) : {})}
                press={() => open(index)}
                {...session}
              />
              {few ? null : label}
            </View>
          );
        })}
        {gallery}
      </View>
    </Smooth>
  );
}
const nameOf = ({ path, title }: Shot) => title || (path.split(/[\\/]/).at(-1) ?? "");

/**
 * One of them, which a press shows large. `most` is its height at most, and `room` one that it
 * always has, so that several are compared side by side. With neither, it is small.
 */
export function Picture({
  shot,
  version,
  most,
  room,
  press,
  agentId,
  theme,
}: Omit<Session, "compact"> &
  Shown & {
    most?: number;
    room?: number;
    press(): void;
  }) {
  // What is still written has no name yet: its file is read once it is whole.
  const uri = useFile(agentId, shot.path, version !== "", true, version);
  const [ratio, setRatio] = useState<number | null>(null);
  const isSmall = room === undefined && most === undefined;
  const size =
    room !== undefined
      ? { width: "100%" as const, height: room }
      : most !== undefined
        ? { width: "100%" as const, aspectRatio: ratio ?? 1.6, maxHeight: most }
        : { width: Math.min(WIDEST, TALL * (ratio ?? 1.6)), height: TALL };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Show ${nameOf(shot)} large`}
      disabled={!uri}
      onPress={press}
      style={({ hovered }: Press) => ({
        ...size,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: hovered ? accentInk(theme) : theme.colors.border,
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
      })}
    >
      {uri ? (
        <Image
          source={{ uri }}
          resizeMode={isSmall ? "cover" : "contain"}
          onLoad={(event) => shapeOf(event, uri, setRatio)}
          style={{ width: "100%", height: "100%", opacity: ratio === null ? 0 : 1 }}
        />
      ) : uri === null ? (
        <Text style={{ ...type(theme).meta, padding: 8, textAlign: "center" }}>
          {`${shot.path} is not there.`}
        </Text>
      ) : null}
    </Pressable>
  );
}
