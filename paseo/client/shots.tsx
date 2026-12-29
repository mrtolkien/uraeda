import { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { Gallery } from "./gallery.tsx";
import { accentInk, type Press, type } from "./look.ts";
import { shapeOf } from "./picture.ts";
import { type Props as Session, useFile, useReader } from "./report.tsx";
import { Smooth } from "./smooth.tsx";
import { TALL } from "./strip.tsx";

type Shot = { path: string; title?: string | undefined };

/** The room of a picture: one or two are read where they stand, and more are small. */
const LARGE = 340;
const TALLEST = 260;
const WIDEST = 200;

/** Pictures of a reply with their names: two side by side, such as before and after, and more in lines. */
export function Shots({
  pictures,
  version,
  ...props
}: Session & { pictures: readonly Shot[]; version: string }) {
  const { agentId, compact } = props;
  const [at, setAt] = useState<number | null>(null);
  const read = useReader(agentId, true);
  const few = pictures.length < 3;
  // A later turn can write a file of the same name.
  const useUri = (id: string, name: string) => useFile(id, name, true, true, version);
  return (
    <Smooth>
      <View
        style={{
          flexDirection: few && compact ? "column" : "row",
          flexWrap: few ? "nowrap" : "wrap",
          gap: 12,
        }}
      >
        {pictures.map((shot, index) => (
          <One
            key={`${index} ${shot.path}`}
            shot={shot}
            few={few}
            place={index + 1}
            version={version}
            press={() => setAt(index)}
            {...props}
          />
        ))}
        <Gallery
          {...props}
          names={pictures.map(({ path }) => path)}
          at={at}
          go={setAt}
          read={read}
          useUri={useUri}
          inChat
        />
      </View>
    </Smooth>
  );
}

function One({
  shot: { path, title },
  few,
  place,
  version,
  press,
  agentId,
  theme,
  compact,
}: Session & { shot: Shot; few: boolean; place: number; version: string; press(): void }) {
  const uri = useFile(agentId, path, true, true, version);
  const [ratio, setRatio] = useState<number | null>(null);
  const look = type(theme);
  const name = title ?? path.split(/[\\/]/).at(-1);
  // Its room is there before it is. On a phone it keeps its height: what is read there never moves.
  const size =
    few && compact
      ? { width: "100%" as const, height: TALLEST }
      : few
        ? { width: "100%" as const, aspectRatio: ratio ?? 1.6, maxHeight: LARGE }
        : { width: Math.min(WIDEST, TALL * (ratio ?? 1.6)), height: TALL };
  // A large one is named before it is seen, and a small one like a file.
  const label = (
    <Text numberOfLines={2} style={few ? look.h3 : { ...look.meta, maxWidth: WIDEST }}>
      {name}
    </Text>
  );
  return (
    <View style={{ gap: 6, ...(few && !compact ? { flex: 1, minWidth: 0 } : {}) }}>
      {few ? label : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Show ${name ?? `picture ${place}`} large`}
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
            resizeMode={few ? "contain" : "cover"}
            onLoad={(event) => shapeOf(event, uri, setRatio)}
            style={{ width: "100%", height: "100%", opacity: ratio === null ? 0 : 1 }}
          />
        ) : uri === null ? (
          <Text style={{ ...look.meta, padding: 8, textAlign: "center" }}>
            {`${path} is not there.`}
          </Text>
        ) : null}
      </Pressable>
      {few ? null : label}
    </View>
  );
}
