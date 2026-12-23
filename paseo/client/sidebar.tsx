import type { AgentRef, WorkspaceRef } from "@getpaseo/plugin/client";
import {
  type PluginSidebarViewProps,
  useAgent,
  useAgents,
  usePaseo,
  useProject,
  useWorkspace,
  useWorkspaces,
} from "@getpaseo/plugin/client";
import { Icon, ProjectIcon, ScrollView } from "@getpaseo/plugin/client/ui";
import type { PluginAgentSnapshot, PluginWorkspaceSnapshot } from "@getpaseo/plugin";
import { useEffect, useMemo, useState } from "react";
import { AppState, Pressable, Text, View } from "react-native";
import { READ, readRead } from "../shared/inbox.ts";
import { type Kind, type Progress, readProgress } from "../shared/progress.ts";
import { Archived } from "./archived.tsx";
import { unmarked } from "./blocks.ts";
import { Button } from "./controls.tsx";
import { Dot } from "./dot.tsx";
import { allOver, KIND, kindOf } from "./kinds.ts";
import { dotColor, inkColor, MONO, type Press, size, thin } from "./look.ts";
import { PartLights } from "./parts.tsx";
import { Severity } from "./severity.tsx";
import { type Heights, Slide } from "./slide.tsx";
import { Smooth } from "./smooth.tsx";
import { remember, remembered } from "./web.ts";
import { age, linesOf, rankOf, runs, type State, stateOf, unchecked, WORDS } from "./state.ts";

type Props = PluginSidebarViewProps;
const shown = (agent: PluginAgentSnapshot) => !agent.background && !agent.parentAgent;
/** The workspaces where an agent waits for a permission. */
function useAsking(): ReadonlySet<string> {
  const asking = useWorkspaces({ where: (workspace) => workspace.indicator === "needs_input" });
  return useMemo(() => new Set(asking.map((workspace) => workspace.key)), [asking]);
}
/** When each workspace came in its state. */
function useEntered(): ReadonlyMap<string, string> {
  const groups = useWorkspaces({ groupBy: (workspace) => workspace.statusEnteredAt ?? "" });
  return useMemo(
    () =>
      new Map(groups.flatMap(({ key, items }) => items.map((item) => [item.key, key] as const))),
    [groups],
  );
}
/** Paseo names no agent while another tab is in front, such as the overview: its workspace then counts. */
const isOpen = ({ active }: Props, { ref, workspace }: PluginAgentSnapshot) =>
  active.agent ? active.agent.key === ref.key : active.workspace?.key === workspace.key;
const stateWith = (asking: ReadonlySet<string>) => (agent: PluginAgentSnapshot) =>
  stateOf(agent, asking.has(agent.workspace.key));

/** Sessions under their project. In a project, what waits for the user is at the top. */
export function Sessions(view: Props) {
  const groups = useWorkspaces({
    orderBy: ["createdAt", "desc"],
    groupBy: (workspace) => workspace.projectId ?? workspace.directory,
  });
  const asking = useAsking();
  return (
    <View style={{ flex: 1 }}>
      <Counts view={view} asking={asking} />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: view.layout.compact ? 96 : 12 }}
      >
        {groups.length ? null : <NoSession view={view} />}
        {groups.map((group) => (
          <View key={group.key} style={{ paddingBottom: 16 }}>
            {group.items[0] ? <ProjectHead first={group.items[0]} view={view} /> : null}
            <ProjectRows id={group.key} workspaces={group.items} asking={asking} view={view} />
          </View>
        ))}
        <Archived view={view} active={groups.reduce((sum, group) => sum + group.items.length, 0)} />
      </ScrollView>
    </View>
  );
}

/** They come in number, and most of them ask for nothing until they are over. */
const FOLDS = new Set<Kind | undefined>(["feedback", "job"]);

function ProjectRows({
  id,
  workspaces,
  asking,
  view,
}: {
  id: string;
  workspaces: readonly WorkspaceRef[];
  asking: ReadonlySet<string>;
  view: Props;
}) {
  const entered = useEntered();
  const memory = `uraeda.fold.${id}`;
  const [unfolded, setUnfolded] = useState(() => remembered(memory) === "open");
  const keys = useMemo(() => new Set(workspaces.map((workspace) => workspace.key)), [workspaces]);
  const [places] = useState(() => new Map<string, number>());
  const [heights] = useState<Heights>(() => new Map());
  // The open session keeps its place: a row that you press never slides away under the pointer.
  const place = (agent: PluginAgentSnapshot) => {
    const { key } = agent.ref;
    if (!isOpen(view, agent) || !places.has(key)) places.set(key, rankOf(stateWith(asking)(agent)));
    return places.get(key) ?? 0;
  };
  const agents = useAgents({
    where: (agent) => shown(agent) && keys.has(agent.workspace.key),
    orderBy: (a, b) => place(a) - place(b) || Date.parse(b.createdAt) - Date.parse(a.createdAt),
  });
  const isCalm = (agent: PluginAgentSnapshot) => {
    const state = stateWith(asking)(agent);
    const since = entered.get(agent.workspace.key) || null;
    return (
      state === "working" ||
      state === "quiet" ||
      (state === "ready" && !unchecked(agent, { asks: false, since }))
    );
  };
  // The open one stands alone, so that it is always in sight.
  const calm = useAgents({
    where: (agent) =>
      shown(agent) &&
      keys.has(agent.workspace.key) &&
      FOLDS.has(kindOf(agent.metadata)) &&
      isCalm(agent) &&
      (unfolded || !isOpen(view, agent)),
    groupBy: (agent) => `${kindOf(agent.metadata)} ${stateWith(asking)(agent)}`,
  });
  const folded = new Set(calm.flatMap(({ items }) => items.map((agent) => agent.key)));
  const folds = folded.size > 1;
  const alone = folds ? agents.filter((agent) => !folded.has(agent.key)) : agents;
  const inside = folds && unfolded ? agents.filter((agent) => folded.has(agent.key)) : [];
  const order = [...alone, ...(folds ? [{ key: FOLD }] : []), ...inside].map(({ key }) => key);
  const row = (agent: AgentRef) => (
    <Slide key={agent.key} id={agent.key} order={order} heights={heights}>
      <View style={{ paddingLeft: inside.includes(agent) ? 12 : 0 }}>
        <SessionRow agent={agent} view={view} />
      </View>
    </Slide>
  );
  const many = (part: string) =>
    calm.reduce(
      (sum, { key, items }) => sum + (key.split(" ").includes(part) ? items.length : 0),
      0,
    );
  return (
    <Smooth>
      {alone.map(row)}
      {folds ? (
        <Slide key={FOLD} id={FOLD} order={order} heights={heights}>
          <FoldRow
            reports={many("feedback")}
            jobs={many("job")}
            working={many("working")}
            open={unfolded}
            press={() => {
              remember(memory, unfolded ? "" : "open");
              setUnfolded(!unfolded);
            }}
            view={view}
          />
        </Slide>
      ) : null}
      {inside.map(row)}
      {workspaces.map((workspace) => (
        <EmptyRow key={workspace.key} workspace={workspace} view={view} />
      ))}
    </Smooth>
  );
}

const FOLD = "fold";
const count = (many: number, one: string) => (many ? `${many} ${one}${many === 1 ? "" : "s"}` : "");

/** The reports and the jobs of a project that ask for nothing, in the room of one session. */
function FoldRow({
  reports,
  jobs,
  working,
  open,
  press,
  view,
}: {
  reports: number;
  jobs: number;
  working: number;
  open: boolean;
  press(): void;
  view: Props;
}) {
  const { colors } = view.theme;
  const more = view.layout.compact ? 1 : 0;
  const rest = reports + jobs - working;
  const title = [count(reports, "report"), count(jobs, "job")].filter(Boolean).join(" and ");
  const now = [working ? `${working} working` : "", rest ? `${rest} done` : ""]
    .filter(Boolean)
    .join(", ");
  return (
    <View style={{ paddingHorizontal: 6, paddingBottom: 2 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${now}`}
        aria-expanded={open}
        onPress={press}
        style={({ hovered }: Press) => ({
          flexDirection: "row",
          gap: 8,
          padding: 8,
          paddingLeft: 6,
          borderRadius: 8,
          backgroundColor: hovered ? thin(colors.foreground, 0.05) : "transparent",
        })}
      >
        <View style={{ width: 16, alignItems: "center", paddingTop: 3 }}>
          <Icon name="Layers" size={14 + more} color={colors.foregroundMuted} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            numberOfLines={1}
            style={{
              color: colors.foregroundMuted,
              fontSize: size(view.theme).base - 1 + more * 2,
              lineHeight: 20 + more,
              fontWeight: "500",
            }}
          >
            {title}
          </Text>
          <Text
            numberOfLines={1}
            style={{
              color: colors.foregroundMuted,
              fontSize: size(view.theme).small + more,
              lineHeight: 16 + more * 2,
            }}
          >
            {now}
          </Text>
        </View>
        <View style={{ paddingTop: 3 }}>
          <Icon
            name={open ? "ChevronDown" : "ChevronRight"}
            size={14 + more}
            color={colors.foregroundMuted}
          />
        </View>
      </Pressable>
    </View>
  );
}

function NoSession({ view }: { view: Props }) {
  return (
    <Text
      style={{
        color: view.theme.colors.foregroundMuted,
        fontSize: size(view.theme).small + 1,
        lineHeight: 20,
        paddingHorizontal: 12,
        paddingVertical: 8,
      }}
    >
      No session yet. The + button starts one.
    </Text>
  );
}

/** What waits, in one line. A press opens the next session of that state, and the next one after it. */
function Counts({ view, asking }: { view: Props; asking: ReadonlySet<string> }) {
  const groups = useAgents({
    where: shown,
    groupBy: stateWith(asking),
    orderBy: ["lastActivityAt", "asc"],
  });
  const { colors } = view.theme;
  const [width, setWidth] = useState(320);
  const words: Partial<Record<State, (count: number) => string>> = {
    needs: (count) => (count === 1 ? "1 needs you" : `${count} need you`),
    failed: (count) => `${count} stopped`,
    ready: (count) => `${count} ready`,
    working: (count) => `${count} working`,
  };
  // "working" asks for nothing: it gives up its word first, then its place. "need you" keeps both.
  const all = (["needs", "failed", "ready", "working"] as const).flatMap((state) => {
    const items = groups.find((group) => group.key === state)?.items ?? [];
    return items.length ? [{ state, items }] : [];
  });
  const each = width / Math.max(all.length, 1);
  const counted = each < 56 ? all.filter(({ state }) => state !== "working") : all;
  const bare = (state: State) => (state === "working" ? each < 89 : state !== "needs" && each < 76);
  return (
    <View
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{
        flexDirection: "row",
        gap: 4,
        paddingHorizontal: 8,
        paddingTop: 4,
        paddingBottom: 8,
      }}
    >
      {counted.map(({ state, items }) => {
        const label = words[state]!(items.length);
        const at = items.findIndex((agent) => agent.key === view.active.agent?.key);
        return (
          <Pressable
            key={state}
            accessibilityRole="button"
            accessibilityLabel={`${label}: open the next one`}
            onPress={() => view.navigation.openAgent(items[(at + 1) % items.length]!)}
            style={({ hovered }: Press) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 5,
              height: view.layout.compact ? 36 : 24,
              paddingHorizontal: 8,
              borderRadius: 18,
              backgroundColor:
                state === "needs"
                  ? thin(dotColor(view.theme, state), 0.16)
                  : hovered
                    ? colors.surface2
                    : "transparent",
            })}
          >
            <View
              style={{
                width: 6,
                height: 6,
                borderRadius: 3,
                backgroundColor: dotColor(view.theme, state),
              }}
            />
            <Text
              numberOfLines={1}
              style={{
                color: state === "needs" ? colors.foreground : colors.foregroundMuted,
                fontSize: size(view.theme).small,
                lineHeight: 16,
              }}
            >
              {bare(state) ? items.length : label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function ProjectHead({ first, view }: { first: WorkspaceRef; view: Props }) {
  const ref = useWorkspace(first, (workspace) => workspace.project);
  if (!ref) return <Head name="Other folders" view={view} />;
  return <NamedHead project={ref} view={view} />;
}

function NamedHead({
  project,
  view,
}: {
  project: NonNullable<PluginWorkspaceSnapshot["project"]>;
  view: Props;
}) {
  const name = useProject(project, (item) => item.displayName) ?? "";
  return <Head name={name} project={project} view={view} />;
}

function Head({
  name,
  project,
  view,
}: {
  name: string;
  project?: NonNullable<PluginWorkspaceSnapshot["project"]>;
  view: Props;
}) {
  const { colors } = view.theme;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingLeft: 12,
        paddingRight: 4,
        minHeight: view.layout.compact ? 44 : 30,
      }}
    >
      {project ? <ProjectIcon project={project} size={16} /> : null}
      <Text
        accessibilityRole="header"
        numberOfLines={1}
        style={{
          flex: 1,
          color: colors.foreground,
          fontSize: size(view.theme).base + (view.layout.compact ? 2 : 0),
          lineHeight: 20,
          fontWeight: "700",
        }}
      >
        {name}
      </Text>
      {project ? (
        <IconButton
          icon="Plus"
          label={`New session in ${name}`}
          view={view}
          onPress={() => view.navigation.openProject(project)}
        />
      ) : null}
    </View>
  );
}

function IconButton({
  icon,
  label,
  view,
  onPress,
}: {
  icon: string;
  label: string;
  view: Props;
  onPress(): void;
}) {
  const box = view.layout.compact ? 44 : 24;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ hovered }: Press) => ({
        width: box,
        height: box,
        borderRadius: 6,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: hovered ? view.theme.colors.surface2 : "transparent",
      })}
    >
      <Icon name={icon} size={14} color={view.theme.colors.foregroundMuted} />
    </Pressable>
  );
}

/** A workspace with no session, such as a terminal alone: it must stay in reach. */
function EmptyRow({ workspace, view }: { workspace: WorkspaceRef; view: Props }) {
  const name = useWorkspace(workspace, (item) => item.title ?? item.name);
  const agents = useAgents({
    where: (agent) => shown(agent) && agent.workspace.key === workspace.key,
  });
  if (agents.length) return null;
  return (
    <Row
      view={view}
      state="quiet"
      title={name ?? ""}
      now="No session"
      quiet
      active={view.active.workspace?.key === workspace.key}
      onPress={() => view.navigation.openWorkspace(workspace)}
      workspace={workspace}
    />
  );
}

function SessionRow({ agent: ref, view }: { agent: AgentRef; view: Props }) {
  const agent = useAgent(ref);
  return agent ? <FilledRow agent={agent} view={view} /> : null;
}

function FilledRow({ agent, view }: { agent: PluginAgentSnapshot; view: Props }) {
  const paseo = usePaseo();
  const around = useWorkspace(agent.workspace, (workspace) => ({
    asks: workspace.indicator === "needs_input",
    since: workspace.statusEnteredAt,
  })) ?? { asks: false, since: null };
  const now = useMinute();
  const lines = linesOf(agent, around.asks);
  const active = isOpen(view, agent);
  const waits = unchecked(agent, around);
  // Opening the session is the check: its glow goes, on every device.
  useEffect(() => {
    if (!active || !waits) return;
    const check = () => {
      if (AppState.currentState !== "active") return;
      const read = readRead(agent.metadata);
      void paseo.agents
        .ref(agent.ref)
        .setMetadata({ [READ]: { ...read, checked: new Date().toISOString() } });
    };
    const timer = setTimeout(check, 400);
    const back = AppState.addEventListener("change", check);
    return () => {
      clearTimeout(timer);
      back.remove();
    };
  }, [active, agent.metadata, agent.ref, paseo, waits]);
  return (
    <Row
      view={view}
      state={lines.state}
      title={lines.title}
      now={lines.now}
      quiet={!lines.said}
      live={runs(agent)}
      glows={waits && !active}
      done={lines.done}
      total={lines.total}
      kind={kindOf(agent.metadata)}
      progress={readProgress(agent.metadata)}
      age={age(agent.lastActivityAt, now)}
      active={active}
      onPress={() => view.navigation.openAgent(agent.ref)}
      workspace={agent.workspace}
    />
  );
}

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
  age?: string;
  active: boolean;
  onPress(): void;
  workspace: WorkspaceRef;
}

function useArchive(workspace: WorkspaceRef) {
  const paseo = usePaseo();
  const [refused, setRefused] = useState<string | null>(null);
  /** Paseo refuses when work would be lost, and says what: the user then decides. */
  const archive = async (force: boolean) => {
    try {
      const { warnings, error } = await paseo.workspaces.ref(workspace).archive({ force });
      setRefused(warnings?.map((warning) => warning.message).join(" ") || error);
    } catch (error) {
      setRefused(error instanceof Error ? error.message : String(error));
    }
  };
  return { archive, refused, keep: () => setRefused(null) };
}

/**
 * Two lines, so a list of sessions never jumps while they work. A release has a third one with its
 * platforms, until all of them are out.
 */
function Row({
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
  age: since,
  active,
  onPress,
  workspace,
}: RowProps) {
  const { colors } = view.theme;
  const [over, setOver] = useState(false);
  const [room, setRoom] = useState(260);
  const { archive, refused, keep } = useArchive(workspace);
  const building = total > 0 && done < total;
  const more = view.layout.compact ? 1 : 0;
  return (
    <View
      onPointerEnter={() => setOver(true)}
      onPointerLeave={() => setOver(false)}
      style={{ paddingHorizontal: 6, paddingBottom: 2 }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${WORDS[state]}: ${now}`}
        aria-selected={active}
        onPress={onPress}
        style={{
          flexDirection: "row",
          gap: 8,
          padding: 8,
          paddingLeft: 6,
          borderRadius: 8,
          backgroundColor: active
            ? thin(colors.foreground, 0.09)
            : over
              ? thin(colors.foreground, 0.05)
              : "transparent",
        }}
      >
        <View style={{ paddingTop: 2, alignItems: "center", gap: 3 }}>
          <Dot state={state} theme={view.theme} glows={glows} />
          {kind ? (
            <View accessibilityLabel={KIND[kind].word}>
              <Icon name={KIND[kind].icon} size={12 + more} color={colors.foregroundMuted} />
            </View>
          ) : null}
        </View>
        <View
          onLayout={(event) => setRoom(event.nativeEvent.layout.width)}
          style={{ flex: 1, minWidth: 0 }}
        >
          <Name
            view={view}
            title={title}
            strong={state !== "quiet" || active}
            fontWeight={glows ? "700" : quiet ? "400" : "500"}
            since={over && !view.layout.compact ? null : (since ?? "")}
          />
          <Facts
            view={view}
            state={state}
            now={now}
            where={where}
            severity={severity}
            count={building ? `${done}/${total}` : null}
            bare={room < 200}
          />
          {parts.length && !allOver(parts) ? (
            <PartLights parts={parts} theme={view.theme} compact={view.layout.compact} />
          ) : null}
          {building ? <Track done={done} total={total} live={live} view={view} /> : null}
        </View>
      </Pressable>
      {over && !view.layout.compact ? (
        <View style={{ position: "absolute", right: 10, top: 4 }}>
          <IconButton
            icon="Archive"
            label={`Archive ${title}`}
            view={view}
            onPress={() => void archive(false)}
          />
        </View>
      ) : null}
      <Smooth>
        {refused ? (
          <Refused words={refused} view={view} keep={keep} archive={() => void archive(true)} />
        ) : null}
      </Smooth>
    </View>
  );
}

/** The title, and how long ago something happened: its place goes to the button of the pointer. */
function Name({
  view,
  title,
  strong,
  fontWeight,
  since,
}: {
  view: Props;
  title: string;
  strong: boolean;
  fontWeight: "400" | "500" | "700";
  since: string | null;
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
      {since === null ? (
        <View style={{ width: 20 }} />
      ) : (
        <Text style={small(view).fact}>{since}</Text>
      )}
    </View>
  );
}

/** Under the title: where, how bad, what it does now, and how far it is. */
function Facts({
  view,
  state,
  now,
  where,
  severity,
  count,
  bare,
}: Pick<RowProps, "view" | "state" | "now"> &
  Pick<Progress, "where" | "severity"> & { count: string | null; bare: boolean }) {
  const { theme, layout } = view;
  const { line, fact } = small(view);
  const calls = state === "needs" || state === "ready" || state === "failed";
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

/** What an archive would lose, in Paseo's words, and the choice. */
function Refused({
  words,
  view,
  keep,
  archive,
}: {
  words: string;
  view: Props;
  keep(): void;
  archive(): void;
}) {
  return (
    <View style={{ paddingLeft: 30, paddingRight: 8, paddingTop: 4, paddingBottom: 8, gap: 8 }}>
      <Text style={{ ...small(view).line, color: view.theme.colors.foreground }}>{words}</Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Button label="Keep" theme={view.theme} onPress={keep} />
        <Button label="Archive anyway" theme={view.theme} onPress={archive} />
      </View>
    </View>
  );
}

/** The tasks of a build, one cell each, in the row's own padding: it takes no room from the words. */
function Track({
  done,
  total,
  live,
  view,
}: {
  done: number;
  total: number;
  live: boolean;
  view: Props;
}) {
  const { colors } = view.theme;
  const cells = Math.min(total, 24);
  const filled = Math.floor((done / total) * cells);
  const ink = dotColor(view.theme, live ? "working" : "quiet");
  return (
    <View
      accessibilityLabel={`${done} of ${total} tasks done`}
      style={{ position: "absolute", left: 0, right: 0, bottom: -5, flexDirection: "row", gap: 2 }}
    >
      {Array.from({ length: cells }, (_, index) => (
        <View
          key={index}
          style={{
            flex: 1,
            height: 2,
            borderRadius: 1,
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

export function useMinute(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
