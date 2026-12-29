import { unmarked } from "../shared/answers.ts";
import type { PluginSidebarViewProps, WorkspaceRef } from "@getpaseo/plugin/client";
import { useAgents, usePaseo } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { type ReactNode, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Kind, Progress } from "../shared/progress.ts";
import { Button } from "./controls.tsx";
import { Dot } from "./dot.tsx";
import { LIFT } from "./glass.ts";
import { allOver, KIND } from "./kinds.ts";
import { SideButton } from "./lines.tsx";
import { accentInk, dotColor, glowOf, hushed, inkColor, MONO, size, thin, under } from "./look.ts";
import { PartLights } from "./parts.tsx";
import { PullMark } from "./pull-mark.tsx";
import { type Pull, wordsOfPull } from "./pulls.ts";
import { NumberKey } from "./row-numbers.tsx";
import { Severity } from "./severity.tsx";
import { Smooth } from "./smooth.tsx";
import { isShown, type State, WORDS } from "./state.ts";
import { usePull } from "./use-pull.ts";

type Props = PluginSidebarViewProps;

interface RowProps {
  view: Props;
  state: State;
  title: string;
  now: string;
  quiet?: boolean;
  live?: boolean;
  glows?: boolean;
  done?: number;
  total?: number;
  kind?: Kind;
  progress?: Progress;
  /**
   * The row is out of its project, among others that ask for nothing: it is quieter.
   * The logo of its project is beside the first row alone, for those under it too.
   */
  project?: { logo: ReactNode; name: string };
  active: boolean;
  onPress(): void;
  /** A second press opens it. Without a session, there is none, and nothing to settle. */
  overview?(): void;
  settle?(): void;
  /** Its turn runs, so it was not settled. */
  works?: boolean;
  workspace: WorkspaceRef;
}

function useArchive(workspace: WorkspaceRef) {
  const paseo = usePaseo();
  const [refused, setRefused] = useState<string | null>(null);
  /** Paseo refuses when work would be lost, and says what: the user then decides. */
  const archive = async (force: boolean) => {
    try {
      const { warnings, error } = await paseo.workspaces.ref(workspace).archive({ force });
      setRefused(warnings?.map((warning) => warning.message).join("\n") || error);
    } catch (error) {
      setRefused(error instanceof Error ? error.message : String(error));
    }
  };
  return { archive, refused, keep: () => setRefused(null) };
}

/** The box of a row, around its press. */
export const BOX = {
  flexDirection: "row",
  gap: 8,
  padding: 8,
  paddingLeft: 6,
  borderRadius: 8,
} as const;

/** On the row that is open. Our themes light it. */
function Bar({ theme }: Pick<Props, "theme">) {
  return (
    <View
      testID="uraeda-bar"
      style={{
        position: "absolute",
        left: 0,
        top: 9,
        bottom: 9,
        width: 3,
        borderRadius: 2,
        backgroundColor: accentInk(theme),
      }}
    />
  );
}

/** Where the words of the sidebar start, after the column of the dots and the logos. */
const WORDS_AT = 36;
/** The space beside a row. */
const SIDES = 6;

/** Among those of other projects, the words start where they do elsewhere, and a build's bar stands clear. */
const inPlace = (building: boolean) => ({
  paddingLeft: WORDS_AT - SIDES,
  paddingBottom: building ? 14 : 8,
});

/** As long as a computer waits for the second press of a double click. */
const TWICE = 400;

/** The first press acts at once, and never waits to see whether a second one comes. */
function useTwice(once: () => void, twice: (() => void) | undefined) {
  const last = useRef(0);
  return () => {
    const second = twice && Date.now() - last.current < TWICE;
    last.current = second ? 0 : Date.now();
    (second ? twice : once)();
  };
}

/**
 * The title, and one line under it when there is something to say. A release has a third one with
 * its platforms, until all of them are out.
 */
export function Row({
  view,
  state,
  title,
  now,
  quiet,
  live = false,
  glows = false,
  done = 0,
  total = 0,
  kind,
  progress: { where, severity, parts = [] } = {},
  project,
  active,
  onPress,
  overview,
  settle,
  works = false,
  workspace,
}: RowProps) {
  const { colors } = view.theme;
  const [over, setOver] = useState(false);
  const [room, setRoom] = useState(260);
  const [menu, setMenu] = useState(false);
  const words = project && !active ? { ...view, theme: hushed(view.theme) } : view;
  const facts = project ? { ...view, theme: under(words.theme, !over && !active) } : view;
  const building = total > 0 && done < total;
  const { compact } = view.layout;
  const press = useTwice(onPress, compact ? undefined : overview);
  const pull = usePull(workspace);
  return (
    <View
      onPointerEnter={() => setOver(true)}
      onPointerLeave={() => setOver(false)}
      style={{ paddingHorizontal: SIDES, paddingBottom: project ? 4 : 2 }}
    >
      <Pressable
        accessibilityRole="button"
        testID={state === "needs" && !active ? "uraeda-row-needs" : undefined}
        accessibilityLabel={`${title}. ${project?.name ? `${project.name}. ` : ""}${WORDS[state]}${now ? `: ${now}` : ""}${pull ? `. ${wordsOfPull(pull)}` : ""}`}
        aria-selected={active}
        onPress={press}
        onLongPress={compact ? () => setMenu(!menu) : undefined}
        style={{
          ...BOX,
          ...(project ? inPlace(building) : null),
          backgroundColor: thin(colors.foreground, active ? LIFT.open : over ? LIFT.over : 0),
        }}
      >
        {active ? <Bar theme={view.theme} /> : null}
        {project ? null : <Side view={view} state={state} glows={glows} kind={kind} />}
        <View
          onLayout={(event) => setRoom(event.nativeEvent.layout.width)}
          style={{ flex: 1, minWidth: 0 }}
        >
          <Name
            view={words}
            title={title}
            strong={state !== "quiet" || active}
            fontWeight={glows ? "700" : quiet ? "400" : "500"}
            buttons={over && !compact ? (settle ? 2 : 1) : 0}
          />
          <Facts
            view={facts}
            state={state}
            now={now}
            where={where}
            severity={severity}
            count={building ? `${done}/${total}` : null}
            bare={room < 200}
            pull={pull}
          />
          <Lights parts={parts} view={words} />
          <Track done={done} total={total} live={live} view={view} below={project ? 7 : 5} />
        </View>
      </Pressable>
      {over && !compact ? (
        <Buttons view={view} title={title} settle={settle} more={() => setMenu(!menu)} />
      ) : null}
      <Beside logo={project?.logo} />
      <Menu
        view={view}
        open={menu}
        close={() => setMenu(false)}
        overview={overview}
        settle={settle}
        works={works}
        workspace={workspace}
      />
    </View>
  );
}

/** The platforms of a release, until all of them are out. */
function Lights({ parts, view }: { parts: NonNullable<Progress["parts"]>; view: Props }) {
  if (!parts.length || allOver(parts)) return null;
  return <PartLights parts={parts} theme={view.theme} compact={view.layout.compact} />;
}

/** In the column of the logos, level with the title of the row. */
function Beside({ logo }: { logo: ReactNode }) {
  if (!logo) return null;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 12, top: 10 }}>
      {logo}
    </View>
  );
}

/** Left of the words: its state and its kind. */
function Side({
  view: { theme, layout },
  state,
  glows,
  kind,
}: Pick<RowProps, "view" | "state" | "glows" | "kind">) {
  return (
    <View style={{ paddingTop: 2, alignItems: "center", gap: 3 }}>
      <Dot state={state} theme={theme} glows={glows} />
      {kind ? (
        <View accessibilityLabel={KIND[kind].word}>
          <Icon
            name={KIND[kind].icon}
            size={12 + (layout.compact ? 1 : 0)}
            color={theme.colors.foregroundMuted}
          />
        </View>
      ) : null}
    </View>
  );
}

/** Over the row, where the pointer is. */
function Buttons({
  view,
  title,
  settle,
  more,
}: Pick<RowProps, "view" | "title" | "settle"> & { more(): void }) {
  return (
    <View style={{ position: "absolute", right: 10, top: 4, flexDirection: "row" }}>
      {settle ? (
        <SideButton icon="Check" label={`Settle ${title}`} view={view} onPress={settle} />
      ) : null}
      <SideButton icon="Ellipsis" label={`More for ${title}`} view={view} onPress={more} />
    </View>
  );
}

/** Under the row: a phone has no pointer, so it has the row's first button here too. */
function Menu({
  view,
  open,
  close,
  overview,
  settle,
  works,
  workspace,
}: Pick<RowProps, "view" | "overview" | "settle" | "works" | "workspace"> & {
  open: boolean;
  close(): void;
}) {
  const { archive, refused, keep } = useArchive(workspace);
  const { theme } = view;
  const many = useAgents({
    where: (agent) => isShown(agent) && agent.workspace.key === workspace.key,
  }).length;
  const { compact: tall } = view.layout;
  const act = (run: () => void) => () => {
    close();
    run();
  };
  return (
    <Smooth>
      {works ? <Under view={view} words="Still working. Settle it once its turn ends." /> : null}
      {open ? (
        <Under
          view={view}
          words={
            many > 1
              ? `Archive takes all ${many} sessions of this workspace, stops its terminals, and frees its folder.`
              : "Archive stops its terminals and frees its folder."
          }
        >
          {overview ? (
            <Button
              label="Overview"
              icon="ListChecks"
              tall={tall}
              theme={theme}
              onPress={act(overview)}
            />
          ) : null}
          {settle && tall ? (
            <Button label="Settle" icon="Check" tall theme={theme} onPress={act(settle)} />
          ) : null}
          <Button
            label="Archive"
            icon="Archive"
            tall={tall}
            theme={theme}
            onPress={act(() => void archive(false))}
          />
        </Under>
      ) : null}
      {refused ? (
        <Under view={view} words={refused}>
          <Button label="Keep" tall={tall} theme={theme} onPress={keep} />
          <Button
            label="Archive anyway"
            tall={tall}
            theme={theme}
            onPress={() => void archive(true)}
          />
        </Under>
      ) : null}
    </Smooth>
  );
}

/** The title. It makes room for the buttons of the pointer, and for the number of the row. */
export function Name({
  view,
  title,
  strong,
  fontWeight,
  buttons,
}: {
  view: Props;
  title: string;
  strong: boolean;
  fontWeight: "400" | "500" | "700";
  buttons: number;
}) {
  const { theme, layout } = view;
  const more = layout.compact ? 1 : 0;
  return (
    <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
      <Text
        numberOfLines={1}
        style={{
          flex: 1,
          color: strong ? theme.colors.foreground : theme.colors.foregroundMuted,
          fontSize: size(theme).base - 1 + more * 2,
          lineHeight: 20 + more,
          fontWeight,
        }}
      >
        {title}
      </Text>
      <NumberKey theme={theme} />
      {buttons ? <View style={{ width: buttons * 24 - 4 }} /> : null}
    </View>
  );
}

/** Under the title: where, how bad, what it does now, how far it is, and its pull request. */
function Facts({
  view,
  state,
  now,
  where,
  severity,
  count,
  bare,
  pull,
}: Pick<RowProps, "view" | "state" | "now"> &
  Pick<Progress, "where" | "severity"> & {
    count: string | null;
    bare: boolean;
    pull: Pull | null;
  }) {
  const { theme, layout } = view;
  const { line, fact } = small(view);
  const calls = state === "needs" || state === "ready" || state === "failed";
  if (!now && !where && !severity && !count && !pull) return null;
  return (
    <View style={{ flexDirection: "row", gap: 8, alignItems: "center", height: line.lineHeight }}>
      {where ? (
        <Text style={{ ...line, color: theme.colors.foreground, fontWeight: "600" }}>{where}</Text>
      ) : null}
      {severity ? (
        <Severity severity={severity} theme={theme} more={layout.compact ? 1 : 0} bare={bare} />
      ) : null}
      <Text
        numberOfLines={1}
        style={{ ...line, flex: 1, color: inkColor(theme, calls ? state : "quiet") }}
      >
        {unmarked(now)}
      </Text>
      {count ? <Text style={fact}>{count}</Text> : null}
      {pull ? <PullMark pull={pull} theme={theme} style={fact} /> : null}
    </View>
  );
}

function small({ theme, layout }: Props) {
  const more = layout.compact ? 1 : 0;
  const line = {
    fontSize: size(theme).small + more,
    lineHeight: 16 + more * 2,
    fontVariant: ["tabular-nums" as const],
  };
  const color = theme.colors.foregroundMuted;
  return { line, fact: { ...line, color, fontFamily: MONO, fontSize: line.fontSize - 1 } };
}

/** Under the row: a few words, and what can be done. An archive that Paseo refuses says what it would lose. */
export function Under({
  view,
  words,
  children,
}: {
  view: Props;
  words: string;
  children?: ReactNode;
}) {
  return (
    <View
      style={{
        paddingLeft: WORDS_AT - SIDES,
        paddingRight: 8,
        paddingTop: 4,
        paddingBottom: 8,
        gap: 8,
      }}
    >
      {/* A refused archive says one thing on each line: they stand apart. */}
      {words.split("\n").map((line, index) => (
        <Text key={index} style={{ ...small(view).line, color: view.theme.colors.foregroundMuted }}>
          {line}
        </Text>
      ))}
      {children ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{children}</View>
      ) : null}
    </View>
  );
}

/** The tasks of a build, one cell each, in the row's own padding: it takes no room from the words. */
function Track({
  done,
  total,
  live,
  view,
  below,
}: {
  done: number;
  total: number;
  live: boolean;
  view: Props;
  below: number;
}) {
  const { colors } = view.theme;
  if (done >= total) return null;
  const cells = Math.min(total, 24);
  const filled = Math.floor((done / total) * cells);
  const ink = dotColor(view.theme, live ? "working" : "quiet");
  return (
    <View
      accessibilityLabel={`${done} of ${total} tasks done`}
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: -below,
        flexDirection: "row",
        gap: 2,
      }}
    >
      {Array.from({ length: cells }, (_, index) => (
        <View
          key={index}
          style={{
            flex: 1,
            height: 2,
            borderRadius: 1,
            ...(live && index < filled ? glowOf(view.theme, ink, 5) : null),
            backgroundColor:
              index < filled
                ? ink
                : index === filled && live
                  ? thin(ink, 0.45)
                  : thin(colors.foreground, 0.12),
          }}
        />
      ))}
    </View>
  );
}
