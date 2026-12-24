import {
  type PluginScreenProps,
  type ProjectRef,
  useProject,
  useProjects,
  useRpc,
} from "@getpaseo/plugin/client";
import { Icon, ProjectIcon, ScrollView } from "@getpaseo/plugin/client/ui";
import type { RpcOutput } from "@getpaseo/plugin";
import { useCallback, useEffect, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { findIcons, type MainState, pullMain, readMain, setIcon } from "../shared/project.ts";
import { Button } from "./controls.tsx";
import { Heading } from "./heading.tsx";
import { cardColor, accentInk, inkColor, pageColor, type Press, type Theme, type } from "./look.ts";
import { Smooth } from "./smooth.tsx";
import { choosePicture, picksPictures, squared } from "./web.ts";

interface Props {
  project: ProjectRef;
  theme: Theme;
  compact: boolean;
}

/** All that belongs to a project and not to one of its sessions. */
export function ProjectPage({ params, theme, layout: { compact } }: PluginScreenProps) {
  const [project] = useProjects({ where: ({ ref }) => ref.id === params.projectId });
  const pad = compact ? 16 : 24;
  if (!project) return null;
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: pageColor(theme) }}
      contentContainerStyle={{ padding: pad, paddingBottom: pad * 2, alignItems: "center" }}
    >
      <View style={{ width: "100%", maxWidth: 720, gap: 30 }}>
        <Head project={project} theme={theme} compact={compact} />
        <MainPart key={project.key} project={project} theme={theme} compact={compact} />
      </View>
    </ScrollView>
  );
}

/** The icon, which a press changes, beside the name. */
function Head({ project, theme, compact }: Props) {
  const { displayName = "", rootPath = "", iconRevision } = useProject(project) ?? {};
  const send = useRpc(setIcon);
  const [refused, setRefused] = useState("");
  const look = type(theme);
  // One that Paseo found by itself says so. Any other was given.
  const own = Boolean(iconRevision) && !iconRevision?.startsWith("automatic:");
  const give = async (data: string | null) => {
    setRefused("");
    try {
      setRefused((await send({ projectId: project.id, data })).refused ?? "");
    } catch (error) {
      setRefused(wordsOf(error));
    }
  };
  /** Any picture becomes a small square. A phone cannot draw one, and gives only those that fit. */
  const take = async (uri: string) => {
    try {
      const small = picksPictures ? await squared(uri) : uri;
      await give(small.slice(small.indexOf(",") + 1));
    } catch {
      setRefused("This file is not a picture that can be shown.");
    }
  };
  const choose = async () => {
    const uri = await choosePicture();
    if (uri) await take(uri);
  };
  return (
    <View style={{ gap: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
        <ProjectIcon project={project} size={56} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text accessibilityRole="header" style={look.h1}>
            {displayName}
          </Text>
          <Text selectable style={look.fact}>
            {rootPath}
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
        {picksPictures ? (
          <Button
            label="Choose an icon"
            icon="ImagePlus"
            theme={theme}
            tall={compact}
            onPress={() => void choose()}
          />
        ) : null}
        <Found project={project} theme={theme} take={(uri) => void take(uri)} />
        {own ? (
          <Button
            label="Remove the icon"
            icon="X"
            theme={theme}
            tall={compact}
            onPress={() => void give(null)}
          />
        ) : null}
      </View>
      {refused ? <Refused words={refused} theme={theme} /> : null}
    </View>
  );
}

const wordsOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

function Refused({ words, theme }: { words: string; theme: Theme }) {
  return (
    <Text selectable style={{ ...type(theme).body, color: inkColor(theme, "failed") }}>
      {words}
    </Text>
  );
}

const THUMB = 40;

/** The pictures of the project itself that look like its icon: one press takes one. */
function Found({
  project,
  theme,
  take,
}: Pick<Props, "project" | "theme"> & { take(uri: string): void }) {
  const find = useRpc(findIcons);
  const [icons, setIcons] = useState<RpcOutput<typeof findIcons>>([]);
  useEffect(() => {
    let gone = false;
    find({ projectId: project.id }).then(
      (found) => void (gone || setIcons(found)),
      (error) => console.error("The project's pictures were not found", error),
    );
    return () => {
      gone = true;
    };
  }, [find, project.id]);
  return icons
    .filter(({ fits }) => fits || picksPictures)
    .map(({ path, uri }) => (
      <Pressable
        key={path}
        accessibilityRole="button"
        accessibilityLabel={`Use ${path}`}
        onPress={() => take(uri)}
        style={({ hovered }: Press) => ({
          width: THUMB,
          height: THUMB,
          padding: 4,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: hovered ? accentInk(theme) : theme.colors.border,
        })}
      >
        <Image source={{ uri }} resizeMode="contain" style={{ width: "100%", height: "100%" }} />
      </Pressable>
    ));
}

const commits = (many: number) => `${many} commit${many === 1 ? "" : "s"}`;

/** The main branch of this computer, next to the remote's. */
function MainPart({ project, theme, compact }: Props) {
  const read = useRpc(readMain);
  const send = useRpc(pullMain);
  const { id: projectId } = project;
  const [state, setState] = useState<MainState | null>(null);
  const [busy, setBusy] = useState<"asks" | "pulls" | null>("asks");
  const [refused, setRefused] = useState("");
  const ask = useCallback(async () => {
    try {
      // What this computer knows comes at once, and the remote's answer after it.
      setState(await read({ projectId, ask: false }));
      setState(await read({ projectId, ask: true }));
    } catch (error) {
      setRefused(wordsOf(error));
    }
    setBusy(null);
  }, [projectId, read]);
  useEffect(() => void ask(), [ask]);
  const pull = async () => {
    setBusy("pulls");
    setRefused("");
    try {
      const { state: now, refused: why = "" } = await send({ projectId });
      setState(now);
      setRefused(why);
    } catch (error) {
      setRefused(wordsOf(error));
    }
    setBusy(null);
  };
  if (!state) return refused ? <Refused words={refused} theme={theme} /> : null;
  const { branch, behind, ahead, coming, unreached } = state;
  const look = type(theme);
  return (
    <View style={{ gap: 14 }}>
      <Heading icon="GitBranch" title={branch} theme={theme}>
        {behind ? (
          <Button
            strong
            label={busy === "pulls" ? "Pulling" : "Pull"}
            icon="ArrowDownToLine"
            theme={theme}
            tall={compact}
            off={busy === "pulls"}
            onPress={() => void pull()}
          />
        ) : null}
      </Heading>
      <Smooth>
        <View
          style={{
            padding: 14,
            gap: 10,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: theme.colors.border,
            backgroundColor: cardColor(theme),
          }}
        >
          <Stands behind={behind} asks={busy === "asks"} unreached={unreached} theme={theme} />
          {coming.map(({ hash, title }) => (
            <View key={hash} style={{ flexDirection: "row", gap: 10 }}>
              <Text style={{ ...look.fact, lineHeight: 21 }}>{hash}</Text>
              <Text numberOfLines={compact ? 2 : 1} style={{ ...look.body, flex: 1 }}>
                {title}
              </Text>
            </View>
          ))}
          {behind > coming.length ? (
            <Text style={look.meta}>{`${behind - coming.length} more`}</Text>
          ) : null}
          {ahead ? <Text style={look.meta}>{`${commits(ahead)} not pushed`}</Text> : null}
          {unreached ? <Refused words={unreached} theme={theme} /> : null}
          {refused ? <Refused words={refused} theme={theme} /> : null}
        </View>
      </Smooth>
    </View>
  );
}

function Stands({
  behind,
  asks,
  unreached,
  theme,
}: {
  behind: number;
  asks: boolean;
  unreached: string | undefined;
  theme: Theme;
}) {
  const look = type(theme);
  if (behind) return <Text style={look.h3}>{`${commits(behind)} to pull`}</Text>;
  if (unreached) return null;
  if (asks) return <Text style={look.quiet}>Asking the remote</Text>;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Icon name="Check" size={15} color={inkColor(theme, "ready")} />
      <Text style={look.body}>Up to date</Text>
    </View>
  );
}
