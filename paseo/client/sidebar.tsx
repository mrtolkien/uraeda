import type { AgentRef, ProjectRef, WorkspaceRef } from "@getpaseo/plugin/client";
import {
  type PluginSidebarViewProps,
  useActionHandler,
  useActionScope,
  useAgent,
  useAgents,
  usePaseo,
  useRpc,
  useProject,
  useWorkspace,
  useWorkspaceLayout,
  useWorkspaces,
} from "@getpaseo/plugin/client";
import { Icon, ProjectIcon, ScrollView } from "@getpaseo/plugin/client/ui";
import type { PluginAgentSnapshot, PluginWorkspaceSnapshot } from "@getpaseo/plugin";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { Animated, AppState, Pressable, Text, View } from "react-native";
import { doAct } from "../shared/acts.ts";
import { type Kind, readProgress } from "../shared/progress.ts";
import { isSettled } from "../shared/settled.ts";
import { TabPictures } from "./annotate.tsx";
import { type Arrange, Grip, Names, useArrange, useOrder } from "./arrange.tsx";
import { type Asks, useAsks } from "./asks.ts";
import { Dot } from "./dot.tsx";
import { DraftRow } from "./draft-row.tsx";
import type { Draft } from "./drafts.ts";
import { hasFailed, kindOf } from "./kinds.ts";
import { change } from "./kept.ts";
import { Fold, SideButton } from "./lines.tsx";
import { dotColor, type Press, size, thin, titleFont } from "./look.ts";
import { createRowNumbers } from "./numbers.ts";
import { openProject } from "./pages.ts";
import { openOverview } from "./overview-tab.ts";
import { Row } from "./row.tsx";
import { Numbered, NumberKeysOfSidebar, Numbers } from "./row-numbers.tsx";
import { onSettled, settle, useAct } from "./settle.ts";
import { Settled } from "./settled.tsx";
import { type Heights, Leaves, Slide } from "./slide.tsx";
import { Smooth } from "./smooth.tsx";
import { StopFirst } from "./stop-first.tsx";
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
import { type Drafts, useSidebarDrafts } from "./use-drafts.ts";
import { useFolders } from "./use-folders.ts";
import { type Group, useGroups } from "./use-groups.ts";
import { useWall } from "./wallpaper.tsx";
import { keepInSight, remember, remembered } from "./web.ts";
import { discardDraft, keepsDrafts } from "./web-drafts.ts";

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
/** Sessions under their project. In a project, what waits for the user is at the top. */
export function Sessions(view: Props) {
  useWall(view.theme);
  const placed = useOrder();
  const folders = useFolders();
  const drafts = useSidebarDrafts(view, folders);
  const groups = useGroups(placed.order, drafts.all, folders);
  const asks = useAsks();
  const bare = useBare(groups);
  const some = useAgents({ where: shown }).length > 0 || bare.size > 0 || drafts.all.length > 0;
  const [height, setHeight] = useState(600);
  const [room, setRoom] = useState(600);
  const { walk, numbers, scope, open } = useWalk(view, groups, drafts);
  const sight = useSight(view);
  const keys = groups.map(({ key }) => key);
  const arrange = useArrange(keys, placed, room, view.layout.compact ? 48 : 36);
  const nameOf = (id: string) => {
    const group = groups.find(({ key }) => key === id);
    return group ? <GroupHead group={group} view={view} /> : null;
  };
  const list = (
    <View style={{ flex: 1 }} onLayout={(event) => setHeight(event.nativeEvent.layout.height)}>
      <NumberKeysOfSidebar scope={scope} open={open} />
      <Counts view={view} asks={asks} />
      <TabPictures first theme={view.theme} />
      <View
        ref={arrange.box}
        onLayout={(event) => {
          setRoom(event.nativeEvent.layout.height);
          // Paseo can put a notice under the list as a session opens, which would hide its row.
          if (Date.now() - sight.at < SETTLES) keepInSight(sight.row);
        }}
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
                    group={group}
                    drafts={drafts}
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
      <StopFirst first theme={view.theme} compact={view.layout.compact} />
      <Settled
        view={view}
        height={height}
        active={groups.reduce((sum, group) => sum + group.items.length, 0)}
      />
    </View>
  );
  return <Numbers.Provider value={numbers}>{list}</Numbers.Provider>;
}

/** What the keyboard goes to. */
type Target = AgentRef | { id: string; key: string; draft: Draft };
/** The sessions and the drafts that each project shows, from the top. */
type Walk = Map<string, readonly Stop<Target>[]>;

/**
 * On the page of a new workspace, the same keys are Paseo's: they open its list of projects there.
 * A phone's app has no such action, and Paseo throws on an unknown one, even when it is disabled.
 */
const useDraftKey = keepsDrafts
  ? ({ next, open }: Drafts, scope: ReturnType<typeof useActionScope>) =>
      useActionHandler("draft", next, { scope, enabled: open === null })
  : () => {};

/** The shortcuts that go from one session to another, while the sidebar is there. */
function useWalk(view: Props, groups: readonly Group[], drafts: Drafts) {
  const [walk] = useState<Walk>(() => new Map());
  // Paseo has its own keys for this, and gives them to a scope before it.
  const scope = useActionScope(SIDEBAR);
  const order = useRef<string[]>([]);
  /** Every row that a key can go to, from the top. */
  const all = () => order.current.flatMap((id) => walk.get(id) ?? []);
  const [numbers] = useState(() => createRowNumbers(() => all().map(({ ref }) => ref.key)));
  useEffect(() => {
    order.current = [...groups.map(({ key }) => key), WORKING];
    numbers.changed();
  });
  const show = (next: Target | undefined) => {
    if (!next) return;
    if ("draft" in next) drafts.show(next.draft);
    else view.navigation.openAgent(next);
  };
  const go = (find: (stops: readonly Stop<Target>[]) => Target | undefined) => () =>
    show(find(all()));
  // After a session that is done with comes another session, never a page to write on.
  useEffect(() =>
    onSettled((gone) =>
      go((stops) =>
        afterGone(
          stops.filter(({ ref }) => !("draft" in ref)),
          gone,
        ),
      )(),
    ),
  );
  useDraftKey(drafts, scope);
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
  return { walk, numbers, scope, open: (number: number) => show(all()[number - 1]?.ref) };
}

/** The open session that the list was last scrolled to. */
type Sight = { key: string; row: View | null; at: number };
/** How long the sidebar can still change its height after a session is opened. */
const SETTLES = 1000;

/** A session that starts or ends its work changes place while it is open: the list does not follow it. */
function useSight({ active }: Props): Sight {
  const [sight] = useState<Sight>(() => ({ key: "", row: null, at: 0 }));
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
  rows: readonly Target[],
  opened: string | null = null,
) {
  const numbers = useContext(Numbers);
  const open = useAgents({ where: (agent) => shown(agent) && isOpen(view, agent) });
  const unread = useAgents({
    where: (agent) =>
      shown(agent) &&
      unchecked(agent, { asks: asks(agent), since: entered.get(agent.workspace.key) || null }),
  });
  useEffect(() => {
    const has = (list: readonly AgentRef[], { key }: Target) => list.some((one) => one.key === key);
    walk.set(
      id,
      rows.map((ref) => ({
        ref,
        open: "draft" in ref ? ref.draft.id === opened : has(open, ref),
        unread: has(unread, ref),
      })),
    );
    numbers.changed();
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

/** The reports and the jobs of a project that ask for nothing, by their kind. */
function useCalm(
  { view, asks }: { view: Props; asks: Asks },
  keys: ReadonlySet<string>,
  entered: ReadonlyMap<string, string>,
  unfolded: boolean,
) {
  const isCalm = (agent: PluginAgentSnapshot) => {
    const state = stateWith(asks)(agent);
    const since = entered.get(agent.workspace.key) || null;
    if (hasFailed(readProgress(agent.metadata).parts ?? [])) return false;
    return state === "quiet" || (state === "ready" && !unchecked(agent, { asks: false, since }));
  };
  // The open one stands alone, so that it is always in sight.
  return useAgents({
    where: (agent) =>
      shown(agent) &&
      keys.has(agent.workspace.key) &&
      FOLDS.has(kindOf(agent.metadata)) &&
      isCalm(agent) &&
      (unfolded || !isOpen(view, agent)),
    groupBy: (agent) => kindOf(agent.metadata) ?? "",
  });
}

/** Above the sessions with nothing new, and under those that are for the user. */
const DRAFTS_AT = rankOf("quiet");

const targetOf = (draft: Draft) => ({ id: `draft:${draft.id}`, key: `draft:${draft.id}`, draft });

/** Goes on to a session once the draft on screen is discarded, or to an empty draft without one. */
function discard(draft: Draft, id: string, { drafts, walk, view }: ProjectProps) {
  discardDraft(draft.id);
  if (drafts.open !== draft.id) return;
  const stops = [...(walk.get(id) ?? []), ...[...walk.values()].flat()];
  const next = stops.flatMap(({ ref }) => ("draft" in ref ? [] : [ref]))[0];
  if (next) view.navigation.openAgent(next);
  else drafts.start(draft);
}

interface ProjectProps {
  group: Group;
  drafts: Drafts;
  bare: ReadonlySet<string>;
  asks: Asks;
  view: Props;
  walk: Walk;
  sight: Sight;
  arrange: Arrange;
}

function Project(props: ProjectProps) {
  const {
    group: { key: id, items: workspaces, drafts: written },
    drafts,
    bare,
    asks,
    view,
    walk,
    sight,
    arrange,
  } = props;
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
  const quiet = useAgents({
    where: (agent) =>
      shown(agent) &&
      keys.has(agent.workspace.key) &&
      !isWorking(asks)(agent) &&
      place(agent) >= DRAFTS_AT,
  });
  const calm = useCalm({ view, asks }, keys, entered, unfolded);
  const folded = new Set(calm.flatMap(({ items }) => items.map((agent) => agent.key)));
  const folds = folded.size > 1;
  const alone = folds ? agents.filter((agent) => !folded.has(agent.key)) : agents;
  const inside = folds && unfolded ? agents.filter((agent) => folded.has(agent.key)) : [];
  const rows: Target[] = [
    ...alone.filter((agent) => !quiet.includes(agent)),
    ...written.map(targetOf),
    ...alone.filter((agent) => quiet.includes(agent)),
  ];
  useStops({ id, view, walk, asks }, entered, [...rows, ...inside], drafts.open);
  const order = [...rows, ...(folds ? [{ key: FOLD }] : []), ...inside].map(({ key }) => key);
  const row = (ref: Target) => (
    <Slide key={ref.key} id={ref.key} order={order} heights={heights}>
      <Numbered id={ref.key}>
        {"draft" in ref ? (
          <DraftRow
            draft={ref.draft}
            view={view}
            active={drafts.open === ref.draft.id}
            onPress={() => drafts.show(ref.draft)}
            discard={() => discard(ref.draft, id, props)}
          />
        ) : (
          <View style={{ paddingLeft: inside.includes(ref) ? 12 : 0 }}>
            <SessionRow agent={ref} view={view} sight={sight} />
          </View>
        )}
      </Numbered>
    </Slide>
  );
  const many = (kind: Kind) => calm.find(({ key }) => key === kind)?.items.length ?? 0;
  const empty = workspaces.filter(({ key }) => bare.has(key));
  // A project with nothing but settled and working sessions leaves the list, and slides away as a row does.
  if (!(agents.length + empty.length + written.length)) return <Smooth>{null}</Smooth>;
  return (
    <Smooth>
      <Grip id={id} arrange={arrange}>
        <GroupHead group={props.group} view={view} arrange={arrange} drafts={drafts} />
      </Grip>
      {rows.map(row)}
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
  const many = useAgents({ where: works }).length;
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
      {many ? (
        <View
          style={{ borderTopWidth: 1, borderTopColor: view.theme.colors.border, paddingTop: 4 }}
        >
          <Fold
            view={view}
            icon={<Dot state="working" theme={view.theme} />}
            title="Working"
            many={many}
            open={open}
            press={() => {
              remember(SHUT, open ? "shut" : "");
              setOpen(!open);
            }}
          />
          <Smooth>
            {agents.map((agent, index) => (
              <Slide key={agent.key} id={agent.key} order={order} heights={heights}>
                <Numbered id={agent.key}>
                  <View style={{ paddingTop: index && firsts.has(agent.key) ? 8 : 0 }}>
                    <SessionRow
                      agent={agent}
                      view={view}
                      sight={sight}
                      apart={firsts.has(agent.key) ? "first" : "under"}
                    />
                  </View>
                </Numbered>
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
  drafts?: Drafts;
}

function GroupHead({ group: { items, project }, ...rest }: HeadProps & { group: Group }) {
  const [first] = items;
  if (first) return <ProjectHead first={first} {...rest} />;
  return project ? <NamedHead project={project} {...rest} /> : <Head name="No project" {...rest} />;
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
  drafts,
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
          onPress={() =>
            keepsDrafts && drafts
              ? drafts.start({ host: project.hostId, project: project.id })
              : view.navigation.openProject(project)
          }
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
  const paseo = usePaseo();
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
    if (!active || sight.key === key) return;
    sight.row = row.current;
    sight.at = Date.now();
    keepInSight(row.current);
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
          settle={() => void settle({ paseo, send }, [agent])}
          works={act === "refused"}
          workspace={agent.workspace}
        />
      </View>
    </Leaves>
  );
}
