import { unmarked } from "../shared/answers.ts";
import { type PluginAgentPanelProps, useRpc, useWorkspaceLayout } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { type ReactNode, useRef, useState } from "react";
import { Animated, type ImageLoadEvent, Pressable, Text, View } from "react-native";
import { overWords, readPicture, runWords, type Subagent, tallyOf } from "../shared/flow.ts";
import type { Progress } from "../shared/progress.ts";
import { runFiles } from "../shared/run.ts";
import { lasted } from "./kinds.ts";
import {
  cardColor,
  accentInk,
  dotColor,
  failedInk,
  inkColor,
  nativeDriver,
  type Press,
  type Theme,
  thin,
  type,
} from "./look.ts";
import { Gallery } from "./gallery.tsx";
import { shapeOf } from "./picture.ts";
import { openAddress } from "./links.ts";
import { RunProgress } from "./run.tsx";
import { Smooth } from "./smooth.tsx";
import type { State } from "./state.ts";
import { ALONE, type Made, type Mark, type Step } from "./steps.ts";
import { usePicture } from "./use-steps.ts";
import { reveal } from "./web.ts";

interface Shared {
  agentId: string;
  theme: Theme;
  compact: boolean;
  /** Now, for how long something takes. */
  now: number;
  open(made: Made): void;
  /** Shows one of these pictures large, over the page as in a chat, with a way to the others. */
  show(pictures: readonly Made[], at: number): void;
  openSubagent(subagent: Subagent): void;
}

interface CanvasProps extends Pick<PluginAgentPanelProps, "workspaceId" | "navigation" | "theme"> {
  agentId: string;
  compact: boolean;
  now: number;
  steps: readonly Step[];
  progress: Progress;
  state: State;
  /** The steps go from left to right, or else from top to bottom. */
  flat: boolean;
}

const GAP = 16;
/** The least width of a step's column. */
const LEAST: Record<Mark, number> = { done: 112, now: 270, next: 96 };

/** Whether the steps fit side by side in this width: nothing is ever scrolled sideways. */
export const fitsFlat = (steps: readonly Step[], width: number) =>
  steps.length > 1 && steps.reduce((sum, { mark }) => sum + LEAST[mark] + GAP, -GAP) <= width;

/**
 * Where the work is, at a glance: a card for each step, in order. What the step made is above its
 * card, and the subagents that it used are under it. A press on a card opens all of it.
 */
export function Canvas({
  steps,
  progress,
  state,
  flat,
  workspaceId,
  navigation,
  ...rest
}: CanvasProps) {
  const [opened, setOpened] = useState<string | null>(null);
  const [shown, setShown] = useState<{ names: string[]; at: number | null }>(NONE);
  const layout = useWorkspaceLayout(workspaceId);
  const picture = useRpc(readPicture);
  const beside = { placement: { type: "beside" } } as const;
  const openFile = (path: string) =>
    layout.open({ panelId: "paseo/file", params: { path } }, beside);
  const shared: Shared = {
    ...rest,
    open({ kind, target }) {
      if (kind !== "link") openFile(target);
      else openAddress(target, { navigation, workspaceId });
    },
    show: (pictures, at) => setShown({ names: pictures.map(({ target }) => target), at }),
    openSubagent({ id, own, log }) {
      // A workflow runs many agents, which Paseo does not list: it has a tab of the plugin's own.
      layout.open(
        runFiles(log)
          ? { panelId: "run", params: { agentId: rest.agentId, run: id } }
          : own
            ? { panelId: "paseo/agent", params: { agentId: id } }
            : {
                panelId: "paseo/subagent",
                params: { parentAgentId: rest.agentId, subagentId: id },
              },
        beside,
      );
    },
  };
  const views = { steps, progress, state, opened, press: turn, shared };
  function turn(name: string) {
    setOpened(opened === name ? null : name);
  }
  const [only] = steps;
  return (
    <View>
      {only?.name === ALONE ? (
        <Alone step={only} shared={shared} />
      ) : flat ? (
        <Flat {...views} />
      ) : (
        <Tall {...views} />
      )}
      <Gallery
        agentId={rest.agentId}
        theme={rest.theme}
        compact={rest.compact}
        {...shown}
        go={(at) => setShown({ ...shown, at })}
        useUri={usePicture}
        read={(path) => picture({ agentId: rest.agentId, path })}
        otherwise={openFile}
      />
    </View>
  );
}
const NONE = { names: [], at: null };

interface Views {
  steps: readonly Step[];
  progress: Progress;
  state: State;
  opened: string | null;
  press(name: string): void;
  shared: Shared;
}

const stepColor = (theme: Theme, mark: Mark, state: State) =>
  mark === "done"
    ? dotColor(theme, "ready")
    : mark === "now"
      ? dotColor(theme, state)
      : thin(theme.colors.foreground, 0.16);

const hasMore = ({ mark, ...step }: Step) =>
  mark !== "next" || step.pictures.length + step.files.length + step.subagents.length > 0;

const MARK = 26;
const PAD = 11;

/** The state's colour is where the work is, green is done, and an empty ring is still to come. */
function Marker({
  step: { mark, icon },
  state,
  theme,
}: {
  step: Step;
  state: State;
  theme: Theme;
}) {
  const color = stepColor(theme, mark, state);
  return (
    <View
      style={{
        width: MARK,
        height: MARK,
        borderRadius: MARK / 2,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: mark === "next" ? 1.5 : 0,
        borderColor: color,
        backgroundColor:
          mark === "now" ? color : mark === "done" ? thin(color, 0.18) : "transparent",
      }}
    >
      <Icon
        name={icon}
        size={14}
        color={
          mark === "now"
            ? theme.colors.surface0
            : mark === "done"
              ? inkColor(theme, "ready")
              : theme.colors.foregroundMuted
        }
      />
    </View>
  );
}

/** The way that is done is a full line in green. The rest of it is faint. */
const wire = (theme: Theme, done: boolean) => ({
  borderRadius: 1,
  backgroundColor: done ? thin(dotColor(theme, "ready"), 0.5) : thin(theme.colors.foreground, 0.14),
});

/** What ties a card to what is above and under it. */
const Stem = ({ theme }: { theme: Theme }) => (
  <View style={{ marginLeft: PAD + MARK / 2 - 1, width: 2, height: 9, ...wire(theme, false) }} />
);

const FILES = 3;

function Flat({ steps, progress, state, opened, press, shared }: Views) {
  const { theme } = shared;
  const detail = steps.find(({ name }) => name === opened);
  const foot = useRef<View>(null);
  const column = ({ mark }: Step) => ({
    flexGrow: mark === "now" ? 2 : mark === "done" ? 1 : 0.5,
    flexBasis: LEAST[mark],
    minWidth: 0,
  });
  return (
    <Smooth>
      <View style={{ flexDirection: "row", gap: GAP, alignItems: "flex-end" }}>
        {steps.map((step) => (
          <View key={step.name} style={column(step)}>
            {step.pictures.length + step.files.length ? (
              <>
                <Above step={step} press={() => press(step.name)} shared={shared} />
                <Stem theme={theme} />
              </>
            ) : null}
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row", gap: GAP, alignItems: "flex-start" }}>
        {steps.map((step, index) => (
          <View key={step.name} style={column(step)}>
            <Card
              even={steps.some(({ mark, said }) => mark === "done" && said)}
              step={step}
              progress={progress}
              state={state}
              open={opened === step.name}
              press={() => press(step.name)}
              theme={theme}
            />
            {index < steps.length - 1 ? (
              <View
                style={{
                  position: "absolute",
                  left: "100%",
                  top: PAD + MARK / 2,
                  width: GAP,
                  height: 2,
                  ...wire(theme, step.mark === "done"),
                }}
              />
            ) : null}
            {step.subagents.length ? (
              <>
                <Stem theme={theme} />
                {step.mark === "now" ? (
                  <Crew
                    subagents={step.subagents}
                    shared={shared}
                    few
                    press={() => press(step.name)}
                  />
                ) : (
                  <Count
                    icon="Bot"
                    words={count(step.subagents.length, "subagent")}
                    press={() => press(step.name)}
                    theme={theme}
                  />
                )}
              </>
            ) : null}
          </View>
        ))}
      </View>
      {detail ? (
        <View
          key={detail.name}
          ref={foot}
          onLayout={() => reveal(foot.current)}
          style={{
            marginTop: 20,
            padding: 18,
            gap: 16,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: theme.colors.border,
            backgroundColor: cardColor(theme),
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Marker step={detail} state={state} theme={theme} />
            <Text accessibilityRole="header" style={type(theme).h2}>
              {detail.name}
            </Text>
            <Text style={{ ...type(theme).fact, flex: 1 }}>{timesOf(detail)}</Text>
            <Close press={() => press(detail.name)} theme={theme} />
          </View>
          <Detail step={detail} shared={shared} wide />
        </View>
      ) : null}
    </Smooth>
  );
}

const count = (many: number, one: string) => `${many} ${one}${many === 1 ? "" : "s"}`;

const DAY = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const timesOf = ({ from, took }: Step) =>
  from ? `${DAY.format(new Date(from))}, for ${took}` : "";

function Close({ press, theme }: { press(): void; theme: Theme }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Close"
      onPress={press}
      style={({ hovered }: Press) => ({
        width: 28,
        height: 28,
        borderRadius: 7,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: hovered ? thin(theme.colors.foreground, 0.08) : "transparent",
      })}
    >
      <Icon name="X" size={15} color={theme.colors.foregroundMuted} />
    </Pressable>
  );
}

function Card({
  even,
  step,
  progress,
  state,
  open,
  press,
  theme,
}: {
  /** The cards that are done keep the room of two lines, so that they are one height. */
  even: boolean;
  step: Step;
  progress: Progress;
  state: State;
  open: boolean;
  press(): void;
  theme: Theme;
}) {
  const { colors } = theme;
  const look = type(theme);
  const { mark, name, took } = step;
  const now = mark === "now";
  const color = stepColor(theme, mark, state);
  // The tasks stand above the steps, and say it already.
  const said = now ? (progress.tasks?.length ? "" : progress.now) : step.said;
  const live = now && state !== "quiet";
  return (
    <View
      style={{
        borderRadius: 12,
        borderWidth: 1,
        borderColor: open ? accentInk(theme) : live ? thin(color, 0.45) : colors.border,
        borderStyle: mark === "next" && !open ? "dashed" : "solid",
        backgroundColor: live
          ? thin(color, 0.08)
          : mark === "next"
            ? "transparent"
            : cardColor(theme),
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${mark === "done" ? "done" : now ? "running" : "still to come"}`}
        aria-expanded={open}
        disabled={!hasMore(step)}
        onPress={press}
        style={({ hovered }: Press) => ({
          padding: PAD - 1,
          gap: 6,
          borderRadius: 11,
          backgroundColor: hovered && hasMore(step) ? thin(colors.foreground, 0.04) : "transparent",
        })}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Marker step={step} state={state} theme={theme} />
          {now ? (
            <Text numberOfLines={1} style={{ ...look.h2, flex: 1 }}>
              {name}
            </Text>
          ) : (
            <View style={{ flex: 1 }} />
          )}
          <Text style={look.fact}>{took}</Text>
        </View>
        {now ? null : (
          <Text
            numberOfLines={1}
            style={{
              ...look.h3,
              fontSize: look.body.fontSize,
              ...(mark === "next" ? { color: colors.foregroundMuted, fontWeight: "400" } : {}),
            }}
          >
            {name}
          </Text>
        )}
        {said || (even && mark === "done") ? (
          <Text
            numberOfLines={3}
            style={now ? look.body : { ...look.meta, minHeight: 2 * look.meta.lineHeight }}
          >
            {unmarked(said ?? "")}
          </Text>
        ) : null}
      </Pressable>
    </View>
  );
}

/** What a step made, over its card: its pictures as one pile, then its files. */
function Above({ step, press, shared }: { step: Step; press(): void; shared: Shared }) {
  const { pictures, files, name } = step;
  // One more line is shorter than a count of one.
  const shown = files.length > FILES + 1 ? files.slice(0, FILES) : files;
  return (
    <View style={{ gap: 5 }}>
      {pictures.length ? (
        <Pile
          pictures={pictures}
          label={`Show the ${count(pictures.length, "picture")} of ${name}`}
          width={step.mark === "now" ? 230 : 180}
          shared={shared}
        />
      ) : null}
      <View>
        {shown.map((made) => (
          <FileRow key={made.target} made={made} shared={shared} />
        ))}
        {files.length > shown.length ? (
          <Count
            icon="Ellipsis"
            words={`${files.length - shown.length} more`}
            press={press}
            theme={shared.theme}
          />
        ) : null}
      </View>
    </View>
  );
}

const EDGE = 4;

/**
 * The pictures of a step in the room of one: the newest on top, and the edges of those under it. A
 * press shows the newest large.
 */
function Pile({
  pictures,
  label,
  width,
  shared,
}: {
  pictures: readonly Made[];
  label: string;
  width: number;
  shared: Shared;
}) {
  const { colors } = shared.theme;
  const under = Math.min(pictures.length - 1, 2);
  const top = pictures[0]!;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => shared.show(pictures, 0)}
      style={{
        width: "100%",
        maxWidth: width,
        paddingTop: under * EDGE,
        paddingRight: under * EDGE,
      }}
    >
      {({ hovered }: Press) => (
        <>
          {Array.from({ length: under }, (_, index) => (
            <View
              key={index}
              style={{
                position: "absolute",
                left: (under - index) * EDGE,
                right: index * EDGE,
                top: index * EDGE,
                bottom: (under - index) * EDGE,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface2,
              }}
            />
          ))}
          <Picture
            made={top}
            ratio={1.6}
            border={hovered ? accentInk(shared.theme) : colors.border}
            shared={shared}
          />
          {pictures.length > 1 ? (
            <View
              style={{
                position: "absolute",
                right: under * EDGE + 5,
                bottom: 5,
                minWidth: 20,
                paddingHorizontal: 6,
                borderRadius: 10,
                alignItems: "center",
                backgroundColor: colors.surface0,
                borderWidth: 1,
                borderColor: colors.border,
              }}
            >
              <Text
                style={{ ...type(shared.theme).fact, color: colors.foreground, fontWeight: "700" }}
              >
                {pictures.length}
              </Text>
            </View>
          ) : null}
        </>
      )}
    </Pressable>
  );
}

/** Its room is kept while it is read, and it fades in there. */
function Picture({
  made,
  ratio,
  border,
  shared: { agentId, theme },
}: {
  made: Made;
  ratio?: number;
  border: string;
  shared: Shared;
}) {
  const uri = usePicture(agentId, made.target);
  const [shape, setShape] = useState(ratio ?? 1.6);
  const [seen] = useState(() => new Animated.Value(0));
  const show = (event: ImageLoadEvent) => {
    if (!ratio && uri) shapeOf(event, uri, setShape);
    Animated.timing(seen, { toValue: 1, duration: 200, useNativeDriver: nativeDriver }).start();
  };
  return (
    <View
      style={{
        width: "100%",
        aspectRatio: shape,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: border,
        backgroundColor: theme.colors.surface2,
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {uri ? (
        <Animated.Image
          accessibilityLabel={made.name}
          source={{ uri }}
          resizeMode="cover"
          onLoad={show}
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: "100%",
            height: "100%",
            opacity: seen,
          }}
        />
      ) : uri === null ? (
        <Icon name="ImageOff" size={16} color={theme.colors.foregroundMuted} />
      ) : null}
    </View>
  );
}

function FileRow({ made, shared }: { made: Made; shared: Shared }) {
  const { theme, compact, open } = shared;
  return (
    <Pressable
      accessibilityRole={made.kind === "link" ? "link" : "button"}
      accessibilityLabel={`Open ${made.name}`}
      onPress={() => open(made)}
      style={({ hovered }: Press) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        minHeight: compact ? 40 : 24,
        paddingHorizontal: 4,
        marginLeft: -4,
        borderRadius: 6,
        backgroundColor: hovered ? thin(theme.colors.foreground, 0.06) : "transparent",
      })}
    >
      <Icon
        name={made.kind === "link" ? "ExternalLink" : "FileText"}
        size={13}
        color={accentInk(theme)}
      />
      <Text
        numberOfLines={1}
        style={{ ...type(theme).meta, color: theme.colors.foreground, flexShrink: 1 }}
      >
        {made.name}
      </Text>
    </Pressable>
  );
}

function Count({
  icon,
  words,
  press,
  theme,
}: {
  icon: string;
  words: string;
  press(): void;
  theme: Theme;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={press}
      style={({ hovered }: Press) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        minHeight: 24,
        paddingHorizontal: 4,
        marginLeft: -4,
        borderRadius: 6,
        backgroundColor: hovered ? thin(theme.colors.foreground, 0.06) : "transparent",
      })}
    >
      <Icon name={icon} size={13} color={theme.colors.foregroundMuted} />
      <Text numberOfLines={1} style={{ ...type(theme).meta, flexShrink: 1 }}>
        {words}
      </Text>
    </Pressable>
  );
}

const CREW = 4;
const RANK: Record<Subagent["state"], number> = { failed: 0, working: 1, apart: 2, done: 3 };
/** A workflow that is over with an agent that failed comes before what went well. */
const rankOf = ({ state, run }: Subagent) =>
  state === "done" && run && tallyOf(run).failed ? RANK.done - 0.5 : RANK[state];

/** The subagents of a step: first those that failed or run, then the newest. */
function Crew({
  subagents,
  shared,
  few = false,
  press,
}: {
  subagents: readonly Subagent[];
  shared: Shared;
  /** Only the first ones, and a count of the others. */
  few?: boolean;
  press?(): void;
}) {
  const { theme } = shared;
  const ranked = [...subagents].sort((a, b) => rankOf(a) - rankOf(b) || b.at.localeCompare(a.at));
  const shown = few && ranked.length > CREW + 1 ? ranked.slice(0, CREW) : ranked;
  return (
    <View>
      {shown.map((one) => (
        <Member key={one.id} one={one} shared={shared} />
      ))}
      {ranked.length > shown.length && press ? (
        <Count
          icon="Ellipsis"
          words={`${ranked.length - shown.length} more`}
          press={press}
          theme={theme}
        />
      ) : null}
    </View>
  );
}

/** One subagent: a workflow that runs says how far it is under its name, and one that is over, how many it ran. */
function Member({ one, shared }: { one: Subagent; shared: Shared }) {
  const { theme, compact, now, openSubagent } = shared;
  const look = type(theme);
  const { state, run } = one;
  const running = state === "working" ? run : undefined;
  const over = state === "done" || state === "failed" ? run && overWords(run) : undefined;
  const far = running ? runWords(running) : undefined;
  const said = far
    ? [running!.phases, far.words, far.failed].filter(Boolean).join(", ")
    : over?.words;
  // Under the name: beside it, on a phone, the counts would cut it.
  const under = running ? (
    <RunProgress run={running} theme={theme} />
  ) : over ? (
    <Text style={over.failed ? { ...look.fact, color: failedInk(theme) } : look.fact}>
      {over.words}
    </Text>
  ) : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${one.task}. ${WORD[state]}${said ? `, ${said}` : ""}. ${runFiles(one.log) ? "Opens its agents" : "Opens its chat"}`}
      onPress={() => openSubagent(one)}
      style={({ hovered }: Press) => ({
        justifyContent: "center",
        minHeight: compact ? 40 : 26,
        paddingHorizontal: 4,
        paddingVertical: under ? 4 : 0,
        marginLeft: -4,
        borderRadius: 6,
        backgroundColor: hovered ? thin(theme.colors.foreground, 0.06) : "transparent",
      })}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Icon name="Bot" size={ICON} color={crewColor(theme, state)} />
        <Text
          numberOfLines={1}
          style={{
            ...look.meta,
            flex: 1,
            color: state === "done" ? theme.colors.foregroundMuted : theme.colors.foreground,
          }}
        >
          {one.task}
        </Text>
        {state === "done" && (over?.whole ?? true) ? (
          <Icon name="Check" size={13} color={inkColor(theme, "ready")} />
        ) : state === "failed" ? (
          <Icon name="X" size={13} color={inkColor(theme, "failed")} />
        ) : null}
        <Text style={look.fact}>
          {state === "apart" ? "background" : lasted(one.at, one.to ? Date.parse(one.to) : now)}
        </Text>
      </View>
      {under ? (
        <View style={{ paddingLeft: ICON + 8, paddingTop: 2, paddingBottom: 2 }}>{under}</View>
      ) : null}
    </Pressable>
  );
}

const ICON = 14;

const WORD: Record<Subagent["state"], string> = {
  working: "Working",
  apart: "In the background",
  done: "Done",
  failed: "Failed",
};
const crewColor = (theme: Theme, state: Subagent["state"]) =>
  state === "working" || state === "apart"
    ? dotColor(theme, "working")
    : state === "failed"
      ? dotColor(theme, "failed")
      : theme.colors.foregroundMuted;

/** All that a step made, and all who worked on it. */
function Detail({
  step,
  shared,
  wide = false,
  children,
}: {
  step: Step;
  shared: Shared;
  wide?: boolean;
  children?: ReactNode;
}) {
  const { pictures, files, subagents, said, mark } = step;
  const { theme, compact } = shared;
  const look = type(theme);
  const lists = [
    files.length ? (
      <View key="files" style={{ flex: wide ? 1 : undefined, minWidth: 0 }}>
        <Text style={{ ...look.h3, paddingBottom: 4 }}>Files</Text>
        {files.map((made) => (
          <FileRow key={made.target} made={made} shared={shared} />
        ))}
      </View>
    ) : null,
    subagents.length ? (
      <View key="subagents" style={{ flex: wide ? 1 : undefined, minWidth: 0 }}>
        <Text style={{ ...look.h3, paddingBottom: 4 }}>Subagents</Text>
        <Crew subagents={subagents} shared={shared} />
      </View>
    ) : null,
  ].filter(Boolean);
  return (
    <View style={{ gap: 16 }}>
      {said && mark === "done" ? <Text style={look.body}>{unmarked(said)}</Text> : null}
      {pictures.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>
          {pictures.map((made, index) => (
            <Pressable
              key={made.target}
              accessibilityRole="button"
              accessibilityLabel={`Open ${made.name}`}
              onPress={() => shared.show(pictures, index)}
              style={{ width: wide ? 260 : compact ? "100%" : 220, gap: 5 }}
            >
              {({ hovered }: Press) => (
                <>
                  <Picture
                    made={made}
                    border={hovered ? accentInk(theme) : theme.colors.border}
                    ratio={1.6}
                    shared={shared}
                  />
                  <Text numberOfLines={1} style={{ ...look.meta, color: theme.colors.foreground }}>
                    {made.name}
                  </Text>
                </>
              )}
            </Pressable>
          ))}
        </View>
      ) : null}
      {children}
      {lists.length ? (
        <View style={{ flexDirection: wide ? "row" : "column", gap: wide ? 32 : 16 }}>{lists}</View>
      ) : null}
      {!said && !pictures.length && !lists.length && !children ? (
        <Text style={look.quiet}>Nothing was kept of this step.</Text>
      ) : null}
    </View>
  );
}

/** The same steps from top to bottom, in a narrow pane and on the phone. */
function Tall({ steps, state, opened, press, shared }: Views) {
  return (
    <View>
      {steps.map((step, index) => (
        <TallStep
          key={step.name}
          step={step}
          last={index === steps.length - 1}
          state={state}
          open={opened === step.name}
          press={() => press(step.name)}
          shared={shared}
        />
      ))}
    </View>
  );
}

function TallStep({
  step,
  last,
  state,
  open,
  press,
  shared,
}: {
  step: Step;
  last: boolean;
  state: State;
  open: boolean;
  press(): void;
  shared: Shared;
}) {
  const { theme, compact } = shared;
  const { colors } = theme;
  const { mark } = step;
  const now = mark === "now";
  const color = stepColor(theme, mark, state);
  const head = <StepHead step={step} open={open} press={press} shared={shared} />;
  return (
    <View style={{ flexDirection: "row", gap: 12 }}>
      <View style={{ width: MARK, alignItems: "center", paddingTop: now ? 11 : 0 }}>
        <Marker step={step} state={state} theme={theme} />
        {last ? null : (
          <View style={{ flex: 1, width: 2, marginVertical: 3, ...wire(theme, mark === "done") }} />
        )}
      </View>
      <View style={{ flex: 1, minWidth: 0, paddingBottom: last ? 0 : now ? 16 : 18 }}>
        <Smooth>
          {now ? (
            <View
              style={{
                padding: compact ? 11 : 14,
                paddingTop: 11,
                gap: 12,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: state === "quiet" ? colors.border : thin(color, 0.45),
                backgroundColor: state === "quiet" ? cardColor(theme) : thin(color, 0.08),
              }}
            >
              {head}
              <Body step={step} shared={shared} />
            </View>
          ) : (
            <>
              {head}
              {open ? (
                <View style={{ paddingTop: 14 }}>
                  <Detail step={step} shared={shared} />
                </View>
              ) : null}
            </>
          )}
        </Smooth>
      </View>
    </View>
  );
}

/** The name of a step, how long it took, and once it is done, what it left. */
function StepHead({
  step,
  open,
  press,
  shared,
}: {
  step: Step;
  open: boolean;
  press(): void;
  shared: Shared;
}) {
  const { colors } = shared.theme;
  const look = type(shared.theme);
  const { mark, name, took, said, pictures, files, subagents } = step;
  const now = mark === "now";
  const more = hasMore(step);
  const counts = [
    { icon: "FileText", one: "file", many: files.length },
    { icon: "Bot", one: "subagent", many: subagents.length },
  ].filter(({ many }) => many);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${mark === "done" ? "done" : now ? "running" : "still to come"}`}
      aria-expanded={open}
      disabled={!more || now}
      onPress={press}
      style={({ hovered }: Press) => ({
        flexDirection: "row",
        gap: 12,
        padding: now ? 0 : 8,
        margin: now ? 0 : -8,
        borderRadius: 9,
        backgroundColor: hovered && more && !now ? thin(colors.foreground, 0.05) : "transparent",
      })}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: MARK }}>
          <Text
            style={{
              ...(now ? look.h2 : look.h3),
              flex: 1,
              ...(mark === "next" ? { color: colors.foregroundMuted, fontWeight: "400" } : {}),
            }}
          >
            {name}
          </Text>
          <Text style={look.fact}>{took}</Text>
        </View>
        {mark === "done" && !open && (said || counts.length) ? (
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
            <Text numberOfLines={2} style={{ ...look.quiet, flex: 1 }}>
              {unmarked(said ?? "")}
            </Text>
            {counts.map(({ icon, one, many }) => (
              <View
                key={icon}
                accessibilityLabel={count(many, one)}
                style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingTop: 2 }}
              >
                <Icon name={icon} size={12} color={colors.foregroundMuted} />
                <Text style={look.fact}>{many}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
      {pictures.length && mark === "done" && !open ? (
        <View style={{ width: 84, justifyContent: "center" }}>
          <Pile
            pictures={pictures}
            label={`Show the ${count(pictures.length, "picture")} of ${name}`}
            width={84}
            shared={shared}
          />
        </View>
      ) : null}
    </Pressable>
  );
}

/** What runs, from top to bottom: what it made, and its subagents. */
function Body({ step: { pictures, files, subagents }, shared }: { step: Step; shared: Shared }) {
  const [all, setAll] = useState(false);
  const { theme } = shared;
  return (
    <>
      {pictures.length || files.length ? (
        <View style={{ gap: 6 }}>
          {all ? (
            pictures.map((made, index) => (
              <Pressable
                key={made.target}
                accessibilityRole="button"
                accessibilityLabel={`Open ${made.name}`}
                onPress={() => shared.show(pictures, index)}
              >
                <Picture made={made} border={theme.colors.border} shared={shared} />
              </Pressable>
            ))
          ) : pictures.length ? (
            <Pile
              pictures={pictures}
              label={`Show the ${count(pictures.length, "picture")}`}
              width={260}
              shared={shared}
            />
          ) : null}
          {pictures.length > 1 ? (
            <Count
              icon={all ? "ChevronUp" : "ChevronDown"}
              words={all ? "Show one" : `Show all ${pictures.length}`}
              press={() => setAll(!all)}
              theme={theme}
            />
          ) : null}
          <View>
            {files.map((made) => (
              <FileRow key={made.target} made={made} shared={shared} />
            ))}
          </View>
        </View>
      ) : null}
      {subagents.length ? <Crew subagents={subagents} shared={shared} /> : null}
    </>
  );
}

/** A session that named no step: what it made, and its subagents. */
function Alone({ step, shared }: { step: Step; shared: Shared }) {
  const { colors } = shared.theme;
  return (
    <View
      style={{
        padding: 14,
        gap: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: cardColor(shared.theme),
      }}
    >
      <Body step={step} shared={shared} />
    </View>
  );
}
