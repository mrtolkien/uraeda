import { useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import { Image, PixelRatio, useWindowDimensions, View } from "react-native";
import { IconButton } from "./controls.tsx";
import { walkOver } from "./over.ts";
import { sizeOf } from "./picture.ts";
import type { Props } from "./report.tsx";
import { Sheet } from "./sheet.tsx";
import { type Pictures, Walk } from "./walking.tsx";
import { annotates } from "./web-annotate.ts";

interface Several extends Props {
  names: readonly string[];
  /** Which one is shown, or none. */
  at: number | null;
  go(at: number | null): void;
  /** A hook that reads one of them: nothing while it is read, and null when it cannot be shown. */
  useUri(agentId: string, name: string): string | null | undefined;
  /** Reads one of them as the arrows reach it, where notes can be written. */
  read(name: string): Promise<string | null>;
  /** How many numbers one has in it already, when it was sent with notes. */
  marked?(name: string): number;
  /** What to do with one that cannot be shown here, in place of saying so. */
  otherwise?(name: string): void;
  /** They stand in the chat, which can take them away while one is open. */
  inChat?: boolean;
}
type Shown = Several & { at: number };

/** Pictures of the overview, one of them large: ready for notes, where they can be written. */
export function Gallery({ at, inChat = false, ...props }: Several) {
  const { agentId, names, go } = props;
  const goes = annotates && inChat && at !== null;
  useEffect(() => {
    if (!goes) return;
    walkOver(agentId, walkOf(props, at));
    go(null);
    // Once for each press.
  }, [goes]);
  if (goes) return null;
  if (annotates) return at === null ? null : <Marked {...props} at={at} />;
  return (
    <Sheet
      title={names.length > 1 && at !== null ? `Picture ${at + 1} of ${names.length}` : "Picture"}
      open={at !== null}
      close={() => go(null)}
    >
      {at === null ? null : <Large {...props} at={at} />}
    </Sheet>
  );
}

/** Leaves a picture that cannot be shown. */
function useFailed({ names, at, go, otherwise }: Shown, uri: string | null | undefined) {
  const toast = useToast();
  const failed = useRef(() => {});
  failed.current = () => {
    go(null);
    if (otherwise) otherwise(names[at]!);
    else toast.error("The picture cannot be shown.");
  };
  useEffect(() => {
    if (uri === null) failed.current();
  }, [uri]);
  return failed;
}

const walkOf = (
  {
    names,
    read,
    marked,
  }: Pick<Several, "names" | "read"> & { marked?: Several["marked"] | undefined },
  at: number,
): Pictures => {
  const had = [...names];
  return {
    at,
    many: had.length,
    read: (place) => read(had[place]!),
    marked: (place) => marked?.(had[place]!) ?? 0,
  };
};

/** One picture over the page, with its notes, and the arrows to the others. */
function Marked({ agentId, theme, compact, names, at, go, read, marked, otherwise }: Shown) {
  // The line can get more pictures meanwhile: these are the ones it had.
  const [pictures] = useState(() => walkOf({ names, read, marked }, at));
  return (
    <Walk
      agentId={agentId}
      pictures={pictures}
      theme={theme}
      compact={compact}
      leave={() => go(null)}
      otherwise={otherwise && (() => otherwise(names[at]!))}
    />
  );
}

/** On a phone, the sheet opens on this part of the window, and has its head and the arrows too. */
const SHEET = { part: 0.65, rest: 180 };

/** One picture, whole, in the room of the window. */
function Large(props: Shown) {
  const { agentId, theme, compact, names, at, go, useUri } = props;
  const { height } = useWindowDimensions();
  const uri = useUri(agentId, names[at]!);
  useFailed(props, uri);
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
