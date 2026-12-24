import type { AgentRef, ProjectRef, WorkspaceRef } from "@getpaseo/plugin/client";
import {
  type PluginSidebarViewProps,
  useActionHandler,
  useActionScope,
  useAgent,
  useAgents,
  useRpc,
  useProject,
  useWorkspace,
  useWorkspaceLayout,
  useWorkspaces,
} from "@getpaseo/plugin/client";
import { Icon, ProjectIcon, ScrollView } from "@getpaseo/plugin/client/ui";
import type { PluginAgentSnapshot, PluginWorkspaceSnapshot } from "@getpaseo/plugin";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, AppState, Pressable, Text, View } from "react-native";
import { doAct } from "../shared/acts.ts";
import { type Kind, readProgress } from "../shared/progress.ts";
import { isSettled } from "../shared/settled.ts";
import { type Arrange, Grip, Names, useArrange, useOrder } from "./arrange.tsx";
import { type Asks, useAsks } from "./asks.ts";
import { Dot } from "./dot.tsx";
import { hasFailed, kindOf } from "./kinds.ts";
import { change } from "./kept.ts";
import { Fold, SideButton } from "./lines.tsx";
import { dotColor, type Press, size, thin, titleFont } from "./look.ts";
import { byPlace, NO_PROJECT } from "./order.ts";
import { openProject } from "./pages.ts";
import { openOverview } from "./overview-tab.ts";
import { Row } from "./row.tsx";
import { onSettled, settle, useAct } from "./settle.ts";
import { Settled } from "./settled.tsx";
import { type Heights, Leaves, Slide } from "./slide.tsx";
import { Smooth } from "./smooth.tsx";
import {
  checkedAt,
  isShown,
  linesOf,
  rankOf,
  runs,
  sinceOf,
  type State,
  stateOf,
  unchecked,
} from "./state.ts";
import { afterGone, besideOpen, firstUnread, type Stop } from "./walk.ts";
import { useWall } from "./wallpaper.tsx";
import { keepInSight, remember, remembered } from "./web.ts";

type Props = PluginSidebarViewProps;
/** What the list shows: a session that is done with is at the foot of the sidebar alone. */
const shown = (agent: PluginAgentSnapshot) => isShown(agent) && !isSettled(agent);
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
const stateWith = (asks: Asks) => (agent: PluginAgentSnapshot) => stateOf(agent, asks(agent));

/** Work that goes on asks for nothing: it is at the foot of the list, out of the projects. */
const isWorking = (asks: Asks) => (agent: PluginAgentSnapshot) =>
  stateWith(asks)(agent) === "working";

/** The scope of the keys that need the sidebar. */
export const SIDEBAR = "sidebar";
/** Paseo's own icon for them, which it gives to no plugin by name. */
const DOTTED_FOLDER = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 6h3a2 2 0 0 1 2 2v2"/><path d="M22 14v4a2 2 0 0 1-2 2h-3"/><path d="M13 20h-2"/><path d="M7 20H4a2 2 0 0 1-2-2v-4"/><path d="M2 10V5a2 2 0 0 1 2-2h3.93a2 2 0 0 1 1.67.9l.81 1.2a2 2 0 0 0 1.69.9H13"/></svg>`;
/** The projects, in the order that the user gave them. */
function useProjects(order: readonly string[]) {
  const compare = useMemo(() => byPlace(order), [order]);
  return useWorkspaces({
    orderBy: (a, b) => compare(a, b) || (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
    groupBy: (workspace) => workspace.projectId ?? NO_PROJECT,
  });
}

/** Sessions under their project. In a project, what waits for the user is at the top. */
export function Sessions(view: Props) {
  useWall(view.theme);
  const placed = useOrder();
  const groups = useProjects(placed.order);
  const asks = useAsks();
  const bare = useBare(groups);
  const some = useAgents({ where: shown }).length > 0 || bare.size > 0;
  const [height, setHeight] = useState(600);
  const [room, setRoom] = useState(600);
  const walk = useWalk(view, groups);
  const sight = useSight(view);
  const keys = groups.map(({ key }) => key);
  const arrange = useArrange(keys, placed, room, view.layout.compact ? 48 : 36);
  const nameOf = (id: string) => {
    const first = groups.find(({ key }) => key === id)?.items[0];
    return first ? <ProjectHead first={first} view={view} /> : null;
  };
  return (
    <View style={{ flex: 1 }} onLayout={(event) => setHeight(event.nativeEvent.layout.height)}>
      <Counts view={view} asks={asks} />
      <View
        ref={arrange.box}
        onLayout={(event) => setRoom(event.nativeEvent.layout.height)}
        style={{ flex: 1, overflow: "hidden" }}
      >
        <Animated.View style={{ flex: 1, opacity: arrange.rest }}>
          <ScrollView
            {...arrange.scroll}
            style={{ flex: 1 }}
            contentContainerStyle={{ flexGrow: 1, paddingBottom: 4 }}
          >
            {some ? null : <NoSession view={view} all={groups.length > 0} />}
            {/* Another order for a moment, before the user's own is read, would be a jump. */}
            {placed.loaded ? (
              <>
                {groups.map((group) => (
                  <Project
                    key={group.key}
                    id={group.key}
                    workspaces={group.items}
                    bare={bare}
                    asks={asks}
                    view={view}
                    walk={walk}
                    sight={sight}
                    arrange={arrange}
                  />
                ))}
                <View style={{ flexGrow: 1 }} />
                <Working groups={groups} asks={asks} view={view} walk={walk} sight={sight} />
              </>
            ) : null}
          </ScrollView>
        </Animated.View>
        <Names arrange={arrange} view={view} draw={nameOf} />
      </View>
      <Settled
        view={view}
        height={height}
        active={groups.reduce((sum, group) => sum + group.items.length, 0)}
      />
    </View>
  );
}

/** The sessions that each project shows, from the top. */
type Walk = Map<string, readonly Stop<AgentRef>[]>;

/** The shortcuts that go from one session to another, while the sidebar is there. */
function useWalk(view: Props, groups: readonly { key: string }[]): Walk {
  const [walk] = useState<Walk>(() => new Map());
  // Paseo has its own Ctrl+Tab, and gives the keys to a scope before it.
  const scope = useActionScope(SIDEBAR);
  const go = (find: (stops: readonly Stop<AgentRef>[]) => AgentRef | undefined) => () => {
    const next = find(
      [...groups.map(({ key }) => key), WORKING].flatMap((id) => walk.get(id) ?? []),
    );
    if (next) view.navigation.openAgent(next);
  };
  useEffect(() => onSettled((gone) => go((stops) => afterGone(stops, gone))()));
  useActionHandler("unread", go(firstUnread), { scope });
  useActionHandler(
    "next",
    go((stops) => besideOpen(stops, 1)),
    { scope },
  );
  useActionHandler(
    "previous",
    go((stops) => besideOpen(stops, -1)),
    { scope },
  );
  return walk;
}

/** The open session that the list was last scrolled to. */
type Sight = { key: string };

/** A session that starts or ends its work changes place while it is open: the list does not follow it. */
function useSight({ active }: Props): Sight {
  const [sight] = useState<Sight>(() => ({ key: "" }));
  const key = active.agent?.key ?? active.workspace?.key ?? "";
  useEffect(() => {
    sight.key = key;
  }, [key, sight]);
  return sight;
}

/** Notes what a project shows, for the shortcuts. */
function useStops(
  { id, view, walk, asks }: { id: string; view: Props; walk: Walk; asks: Asks },
  entered: ReadonlyMap<string, string>,
  rows: readonly AgentRef[],
) {
  const open = useAgents({ where: (agent) => shown(agent) && isOpen(view, agent) });
  const unread = useAgents({
    where: (agent) =>
      shown(agent) &&
      unchecked(agent, { asks: asks(agent), since: entered.get(agent.workspace.key) || null }),
  });
  useEffect(() => {
    const has = (list: readonly AgentRef[], { key }: AgentRef) =>
      list.some((one) => one.key === key);
    walk.set(
      id,
      rows.map((ref) => ({ ref, open: has(open, ref), unread: has(unread, ref) })),
    );
  });
  useEffect(() => () => void walk.delete(id), [id, walk]);
}

/** The workspaces with no session at all, such as a terminal alone: they must stay in reach. */
function useBare(groups: readonly { items: readonly WorkspaceRef[] }[]): ReadonlySet<string> {
  const used = useAgents({ where: isShown, groupBy: (agent) => agent.workspace.key });
  return useMemo(() => {
    const keys = new Set(used.map(({ key }) => key));
    const all = groups.flatMap(({ items }) => items.map(({ key }) => key));
    return new Set(all.filter((key) => !keys.has(key)));
  }, [groups, used]);
}

/** They come in number, and most of them ask for nothing until they are over. */
const FOLDS = new Set<Kind | undefined>(["feedback", "job"]);

function Project({
  id,
  workspaces,
  bare,
  asks,
  view,
  walk,
  sight,
  arrange,
}: {
  id: string;
  workspaces: readonly WorkspaceRef[];
  bare: ReadonlySet<string>;
  asks: Asks;
  view: Props;
  walk: Walk;
  sight: Sight;
  arrange: Arrange;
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
    if (!isOpen(view, agent) || !places.has(key)) places.set(key, rankOf(stateWith(asks)(agent)));
    return places.get(key) ?? 0;
  };
  const agents = useAgents({
    where: (agent) => shown(agent) && keys.has(agent.workspace.key) && !isWorking(asks)(agent),
    orderBy: (a, b) => place(a) - place(b) || Date.parse(b.createdAt) - Date.parse(a.createdAt),
  });
  const isCalm = (agent: PluginAgentSnapshot) => {
    const state = stateWith(asks)(agent);
    const since = entered.get(agent.workspace.key) || null;
    if (hasFailed(readProgress(agent.metadata).parts ?? [])) return false;
    return state === "quiet" || (state === "ready" && !unchecked(agent, { asks: false, since }));
  };
  // The open one stands alone, so that it is always in sight.
  const calm = useAgents({
    where: (agent) =>
      shown(agent) &&
      keys.has(agent.workspace.key) &&
      FOLDS.has(kindOf(agent.metadata)) &&
      isCalm(agent) &&
      (unfolded || !isOpen(view, agent)),
    groupBy: (agent) => kindOf(agent.metadata) ?? "",
  });
  const folded = new Set(calm.flatMap(({ items }) => items.map((agent) => agent.key)));
  const folds = folded.size > 1;
  const alone = folds ? agents.filter((agent) => !folded.has(agent.key)) : agents;
  const inside = folds && unfolded ? agents.filter((agent) => folded.has(agent.key)) : [];
  useStops({ id, view, walk, asks }, entered, [...alone, ...inside]);
  const order = [...alone, ...(folds ? [{ key: FOLD }] : []), ...inside].map(({ key }) => key);
  const row = (agent: AgentRef) => (
    <Slide key={agent.key} id={agent.key} order={order} heights={heights}>
      <View style={{ paddingLeft: inside.includes(agent) ? 12 : 0 }}>
        <SessionRow agent={agent} view={view} sight={sight} />
      </View>
    </Slide>
  );
  const many = (kind: Kind) => calm.find(({ key }) => key === kind)?.items.length ?? 0;
  const empty = workspaces.filter(({ key }) => bare.has(key));
  // A project with nothing but settled and working sessions leaves the list, and slides away as a row does.
  const [first] = workspaces;
  if (!first || !(agents.length + empty.length)) return <Smooth>{null}</Smooth>;
  return (
    <Smooth>
      <Grip id={id} arrange={arrange}>
        <ProjectHead first={first} view={view} arrange={arrange} />
      </Grip>
      {alone.map(row)}
      {folds ? (
        <Slide key={FOLD} id={FOLD} order={order} heights={heights}>
          <FoldRow
            reports={many("feedback")}
            jobs={many("job")}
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
      {empty.map((workspace) => (
        <EmptyRow key={workspace.key} workspace={workspace} view={view} />
      ))}
      <View style={{ height: 16 }} />
    </Smooth>
  );
}

const WORKING = "working";
const SHUT = "uraeda.working";

/**
 * What works, from every project, at the foot of the list and of the sidebar, under a line that
 * folds it as the settled ones. One logo says the project of the rows under it.
 */
function Working({
  groups,
  asks,
  view,
  walk,
  sight,
}: {
  groups: readonly { items: readonly WorkspaceRef[] }[];
  asks: Asks;
  view: Props;
  walk: Walk;
  sight: Sight;
}) {
  const entered = useEntered();
  const [open, setOpen] = useState(() => remembered(SHUT) !== "shut");
  const [heights] = useState<Heights>(() => new Map());
  const places = useMemo(
    () =>
      new Map(groups.flatMap(({ items }, index) => items.map(({ key }) => [key, index] as const))),
    [groups],
  );
  const placeOf = ({ workspace }: PluginAgentSnapshot) =>
    places.get(workspace.key) ?? groups.length;
  const works = (agent: PluginAgentSnapshot) => shown(agent) && isWorking(asks)(agent);
  const some = useAgents({ where: works }).length > 0;
  // Folded, the open one stays in sight.
  const projects = useAgents({
    where: (agent) => works(agent) && (open || isOpen(view, agent)),
    orderBy: (a, b) => placeOf(a) - placeOf(b) || Date.parse(b.createdAt) - Date.parse(a.createdAt),
    groupBy: (agent) => String(placeOf(agent)),
  });
  const agents = projects.flatMap(({ items }) => items);
  const firsts = new Set(projects.map(({ items }) => items[0]?.key));
  useStops({ id: WORKING, view, walk, asks }, entered, agents);
  const order = agents.map(({ key }) => key);
  return (
    <Smooth>
      {some ? (
        <View
          style={{ borderTopWidth: 1, borderTopColor: view.theme.colors.border, paddingTop: 4 }}
        >
          <Fold
            view={view}
            icon={<Dot state="working" theme={view.theme} />}
            title="Working"
            open={open}
            press={() => {
              remember(SHUT, open ? "shut" : "");
              setOpen(!open);
            }}
          />
          <Smooth>
            {agents.map((agent, index) => (
              <Slide key={agent.key} id={agent.key} order={order} heights={heights}>
                <View style={{ paddingTop: index && firsts.has(agent.key) ? 8 : 0 }}>
                  <SessionRow
                    agent={agent}
                    view={view}
                    sight={sight}
                    apart={firsts.has(agent.key) ? "first" : "under"}
                  />
                </View>
              </Slide>
            ))}
          </Smooth>
        </View>
      ) : null}
    </Smooth>
  );
}

const FOLD = "fold";
const count = (many: number, one: string) => (many ? `${many} ${one}${many === 1 ? "" : "s"}` : "");

/** The reports and the jobs of a project that ask for nothing, in the room of one session. */
function FoldRow({
  reports,
  jobs,
  open,
  press,
  view,
}: {
  reports: number;
  jobs: number;
  open: boolean;
  press(): void;
  view: Props;
}) {
  const { colors } = view.theme;
  const more = view.layout.compact ? 1 : 0;
  const title = [count(reports, "report"), count(jobs, "job")].filter(Boolean).join(" and ");
  return (
    <View style={{ paddingHorizontal: 6, paddingBottom: 2 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}. Done`}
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
            Done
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

function NoSession({ view, all }: { view: Props; all: boolean }) {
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
      {all ? "Every session is settled." : "No session yet."}
    </Text>
  );
}

/** What waits, in one line. A press opens the next session of that state, and the next one after it. */
function Counts({ view, asks }: { view: Props; asks: Asks }) {
  const groups = useAgents({
    where: shown,
    groupBy: stateWith(asks),
    orderBy: (a, b) => Date.parse(sinceOf(a)) - Date.parse(sinceOf(b)),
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

interface HeadProps {
  view: Props;
  /** Missing on the name that is in the hand, which has no buttons. */
  arrange?: Arrange;
}

function ProjectHead({ first, ...rest }: HeadProps & { first: WorkspaceRef }) {
  const ref = useWorkspace(first, (workspace) => workspace.project);
  return ref ? <NamedHead project={ref} {...rest} /> : <Head name="No project" {...rest} />;
}

function NamedHead({
  project,
  ...rest
}: HeadProps & { project: NonNullable<PluginWorkspaceSnapshot["project"]> }) {
  const name = useProject(project, (item) => item.displayName) ?? "";
  return <Head name={name} project={project} {...rest} />;
}

function Head({
  name,
  project,
  view,
  arrange,
}: HeadProps & {
  name: string;
  project?: NonNullable<PluginWorkspaceSnapshot["project"]>;
}) {
  const { colors } = view.theme;
  const { compact } = view.layout;
  const [over, setOver] = useState(false);
  const open = () => {
    if (!project || arrange?.busy()) return;
    openProject(project.id);
    view.dismiss();
  };
  return (
    <View
      onPointerEnter={() => setOver(true)}
      onPointerLeave={() => setOver(false)}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingLeft: 12,
        paddingRight: 4,
        minHeight: compact ? 44 : 30,
      }}
    >
      <Logo project={project} view={view} />
      <Text
        accessibilityRole="header"
        numberOfLines={1}
        // A phone has no pointer to show the button: the name itself opens the page.
        onPress={compact && project ? open : undefined}
        style={{
          flex: 1,
          color: colors.foreground,
          fontSize: size(view.theme).base + (compact ? 2 : 0),
          lineHeight: 20,
          fontWeight: "700",
          ...titleFont(view.theme),
        }}
      >
        {name}
      </Text>
      {project && arrange && over && !compact ? (
        <SideButton icon="Ellipsis" label={`Open the page of ${name}`} view={view} onPress={open} />
      ) : null}
      {project && arrange ? (
        <SideButton
          icon="Plus"
          label={`New session in ${name}`}
          view={view}
          onPress={() => view.navigation.openProject(project)}
        />
      ) : null}
    </View>
  );
}

function Logo({ project, view }: { project: ProjectRef | null | undefined; view: Props }) {
  const color = view.theme.colors.foregroundMuted;
  return project ? (
    <ProjectIcon project={project} size={16} />
  ) : (
    <Icon icon={{ svg: DOTTED_FOLDER.replace("currentColor", color) }} size={16} />
  );
}

function EmptyRow({ workspace, view }: { workspace: WorkspaceRef; view: Props }) {
  const name = useWorkspace(workspace, (item) => item.title ?? item.name);
  return (
    <Row
      view={view}
      state="quiet"
      title={name ?? ""}
      now=""
      quiet
      active={view.active.workspace?.key === workspace.key}
      onPress={() => view.navigation.openWorkspace(workspace)}
      workspace={workspace}
    />
  );
}

interface SessionProps {
  view: Props;
  sight: Sight;
  /** Out of its project: the first one shows its logo, for those under it too. */
  apart?: "first" | "under";
}

function SessionRow({ agent: ref, ...rest }: SessionProps & { agent: AgentRef }) {
  const agent = useAgent(ref);
  return agent ? <FilledRow agent={agent} {...rest} /> : null;
}

function FilledRow({ agent, view, sight, apart }: SessionProps & { agent: PluginAgentSnapshot }) {
  const send = useRpc(doAct);
  const layout = useWorkspaceLayout(agent.workspace.id);
  const asks = useAsks()(agent);
  const since = useWorkspace(agent.workspace, (workspace) => workspace.statusEnteredAt) ?? null;
  const around = { asks, since };
  const project = useWorkspace(agent.workspace, (workspace) => workspace.project);
  const projectName = useWorkspace(agent.workspace, (workspace) => workspace.projectDisplayName);
  const act = useAct(agent.id);
  const lines = linesOf(agent, asks);
  const active = isOpen(view, agent);
  const waits = unchecked(agent, around);
  const until = useRef("");
  const row = useRef<View>(null);
  // The keyboard can open a session that is out of sight.
  useEffect(() => {
    const key = view.active.agent?.key ?? view.active.workspace?.key ?? "";
    if (active && sight.key !== key) keepInSight(row.current);
  }, [active]);
  useEffect(() => {
    until.current = checkedAt(agent, around, Date.now());
  });
  // Opening the session is the check: its glow goes, on every device.
  useEffect(() => {
    if (!active || !waits) return;
    const check = () => {
      if (AppState.currentState !== "active") return;
      void change(send, agent.id, "check", [until.current]);
    };
    const timer = setTimeout(check, 400);
    const back = AppState.addEventListener("change", check);
    return () => {
      clearTimeout(timer);
      back.remove();
    };
  }, [active, agent.id, agent.metadata, send, waits]);
  return (
    <Leaves on={act === "leaves"}>
      <View ref={row}>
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
          project={
            apart
              ? {
                  logo: apart === "first" ? <Logo project={project} view={view} /> : null,
                  name: projectName ?? "",
                }
              : undefined
          }
          active={active}
          onPress={() => view.navigation.openAgent(agent.ref)}
          overview={() => {
            view.navigation.openAgent(agent.ref);
            openOverview(layout, agent.id, { front: true });
          }}
          settle={() => void settle(send, [agent])}
          works={act === "refused"}
          workspace={agent.workspace}
        />
      </View>
    </Leaves>
  );
}
