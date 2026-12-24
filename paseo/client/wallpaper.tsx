import type { PluginClientContext } from "@getpaseo/plugin/client";
import { type PluginSurfaceProps, useRpc } from "@getpaseo/plugin/client";
import {
  SettingsAction,
  SettingsCard,
  SettingsSection,
  useToast,
} from "@getpaseo/plugin/client/ui";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Image, View } from "react-native";
import { readWall } from "../shared/wallpaper.ts";
import { ours, type Theme } from "./look.ts";
import { type Own, ownSheet, wallSheet } from "./skin.ts";
import { addSheet, asWallpaper, choosePicture, picksPictures, shelf } from "./web.ts";

const LOOK = "wallpaper";
/** Every window of this device, and the plugin of every host in one window, share the picture. */
const kept = shelf<Own>("uraeda-wallpaper");

let own: Own | null = null;
let undress = () => {};
const watchers = new Set<() => void>();
const watch = (tell: () => void) => {
  watchers.add(tell);
  return () => void watchers.delete(tell);
};

function show(next: Own | null) {
  own = next;
  undress();
  undress = next ? addSheet(ownSheet(next)) : () => {};
  for (const tell of watchers) tell();
}

async function choose(): Promise<boolean> {
  const uri = await choosePicture();
  if (!uri) return false;
  const next = await asWallpaper(uri);
  await kept.put(next);
  show(next);
  return true;
}

async function drop() {
  await kept.put(null);
  show(null);
}

/** The sheets of the wallpapers that were read, one for each theme that was in use. */
const walls = new Map<string, () => void>();

/** Reads the wallpaper of the theme in use, once. Its blurred copy is there until it comes. */
export function useWall(theme: Theme) {
  const read = useRpc(readWall);
  const mine = useSyncExternalStore(watch, () => own);
  const palette = picksPictures ? ours(theme) : undefined;
  useEffect(() => {
    if (!palette || mine || walls.has(palette.id)) return;
    walls.set(palette.id, () => {});
    read({ theme: palette.id })
      .then(({ uri }) => uri && walls.set(palette.id, addSheet(wallSheet(palette, uri))))
      .catch((error) => {
        walls.delete(palette.id);
        console.error("The wallpaper was not read", error);
      });
  }, [read, palette, mine]);
}

const WORDS = {
  hint: "It takes the place of the theme's wallpaper, on this device. The glass gets thicker when the words need it.",
  other: "Pick a theme of Uraeda first, under Appearance: the others have no glass.",
};

function Look({ theme }: PluginSurfaceProps) {
  const mine = useSyncExternalStore(watch, () => own);
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const act = (work: () => Promise<unknown>) => async () => {
    setBusy(true);
    await work()
      .catch(() => toast.error("This picture cannot be read. Try a PNG, a JPEG, or a WebP."))
      .finally(() => setBusy(false));
  };
  return (
    <SettingsSection title="Wallpaper">
      <SettingsCard>
        {mine ? (
          <View style={{ padding: 16 }}>
            <Image
              accessibilityLabel="Your wallpaper"
              source={{ uri: mine.uri }}
              style={{ width: "100%", maxWidth: 360, aspectRatio: 16 / 10, borderRadius: 8 }}
            />
          </View>
        ) : null}
        <SettingsAction
          label="Your own picture"
          hint={ours(theme) ? WORDS.hint : `${WORDS.hint} ${WORDS.other}`}
          actionLabel={mine ? "Change…" : "Choose…"}
          disabled={busy}
          onPress={act(choose)}
        />
        {mine ? (
          <SettingsAction
            label="The theme's wallpaper"
            actionLabel="Use it again"
            disabled={busy}
            onPress={act(drop)}
          />
        ) : null}
      </SettingsCard>
    </SettingsSection>
  );
}

/** Only a page can draw it: Paseo's own app on a phone shows the flat colours of a theme. */
export function hangWallpaper(client: PluginClientContext) {
  if (!picksPictures) return () => {};
  const read = () =>
    void kept.get().then(show, (error) => console.error("The wallpaper was not read", error));
  read();
  const deafen = kept.watch(read);
  client.addSettingsScreen({ id: LOOK, title: "Wallpaper", icon: "Image", Component: Look });
  client.addAction({
    id: LOOK,
    title: "Change the wallpaper",
    icon: "Image",
    context: "global",
    run: () => client.openSettings(LOOK),
  });
  client.addCommandCenterItem({
    id: LOOK,
    action: LOOK,
    keywords: ["background", "theme", "picture"],
  });
  return () => {
    deafen();
    undress();
    for (const remove of walls.values()) remove();
    walls.clear();
  };
}
