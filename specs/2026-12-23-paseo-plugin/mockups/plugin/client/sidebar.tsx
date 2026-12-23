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
import { Pressable, Text, View } from "react-native";
import { unmarked } from "./blocks";
import { Dot } from "./dot";
import { type Press, size, dotColor, thin } from "./look";
import { Button } from "./reply";
import { Smooth } from "./smooth";
import { age, linesOf, type State, stateOf, unseenOf, WORDS } from "./state";

type Props = PluginSidebarViewProps;
const shown = (agent: PluginAgentSnapshot) => !agent.background && !agent.parentAgent;
/** The workspaces where an agent waits for a permission. */
function useAsking(): ReadonlySet<string> {
  const asking = useWorkspaces({ where: (workspace) => workspace.indicator === "needs_input" });
  return useMemo(() => new Set(asking.map((workspace) => workspace.key)), [asking]);
}
const stateWith = (asking: ReadonlySet<string>) => (agent: PluginAgentSnapshot) =>
  stateOf(agent, asking.has(agent.workspace.key));
const ORDER: readonly State[] = ["needs", "ready", "failed", "working", "quiet"];

/** Sessions under their project, newest first. A row never moves because its state changed. */
export function SessionsByProject(view: Props) {
  const groups = useWorkspaces({
    orderBy: ["createdAt", "desc"],
    groupBy: (workspace) => workspace.projectId ?? workspace.directory,
  });
  return (
    <View style={{ flex: 1 }}>
      <Counts view={view} />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: view.layout.compact ? 96 : 12 }}
      >
        {groups.length ? null : <NoSession view={view} />}
        {groups.map((group) => (
          <View key={group.key} style={{ paddingBottom: 12 }}>
            {group.items[0] ? <ProjectHead first={group.items[0]} view={view} /> : null}
            {group.items.map((workspace) => (
              <WorkspaceRows key={workspace.key} workspace={workspace} view={view} />
            ))}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

/** The same rows, gathered by what they want from the user. */
export function SessionsByState(view: Props) {
  const asking = useAsking();
  const groups = useAgents({
    where: shown,
    groupBy: stateWith(asking),
    orderBy: ["lastActivityAt", "desc"],
  });
  const { colors } = view.theme;
  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ paddingBottom: view.layout.compact ? 96 : 12 }}
    >
      {groups.length ? null : <NoSession view={view} />}
      {ORDER.map((state) => {
        const items = groups.find((group) => group.key === state)?.items ?? [];
        return items.length ? (
          <View key={state} style={{ paddingBottom: 12 }}>
            <Text
              accessibilityRole="header"
              style={{
                color: colors.foregroundMuted,
                fontSize: size(view.theme).small,
                lineHeight: 16,
                paddingHorizontal: 12,
                paddingVertical: 8,
              }}
            >
              {WORDS[state]} {items.length}
            </Text>
            {items.map((agent) => (
              <SessionRow key={agent.key} agent={agent} view={view} withProject />
            ))}
          </View>
        ) : null;
      })}
    </ScrollView>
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
function Counts({ view }: { view: Props }) {
  const asking = useAsking();
  const groups = useAgents({
    where: shown,
    // A message sent during a turn waits to be read, as a finished session does.
    groupBy: (agent) => {
      const state = stateWith(asking)(agent);
      return state === "working" && unseenOf(agent) ? "ready" : state;
    },
    orderBy: ["lastActivityAt", "asc"],
  });
  const { colors } = view.theme;
  const [narrow, setNarrow] = useState(false);
  const words: Partial<Record<State, (count: number) => string>> = {
    needs: (count) => (count === 1 ? "1 needs you" : `${count} need you`),
    ready: (count) => `${count} ready`,
    working: (count) => `${count} working`,
  };
  return (
    <View
      onLayout={(event) => setNarrow(event.nativeEvent.layout.width < 240)}
      style={{
        flexDirection: "row",
        gap: 4,
        paddingHorizontal: 8,
        paddingTop: 4,
        paddingBottom: 8,
      }}
    >
      {(["needs", "ready", "working"] as const).map((state) => {
        const items = groups.find((group) => group.key === state)?.items ?? [];
        if (!items.length) return null;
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
              {narrow && state !== "needs" ? items.length : label}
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
          color: colors.foregroundMuted,
          fontSize: size(view.theme).small,
          lineHeight: 16,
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

function WorkspaceRows({ workspace, view }: { workspace: WorkspaceRef; view: Props }) {
  const agents = useAgents({
    where: (agent) => shown(agent) && agent.workspace.key === workspace.key,
    orderBy: "createdAt",
  });
  if (!agents.length) return <EmptyRow workspace={workspace} view={view} />;
  return agents.map((agent) => <SessionRow key={agent.key} agent={agent} view={view} />);
}

/** A workspace with no session, such as a terminal alone: it must stay in reach. */
function EmptyRow({ workspace, view }: { workspace: WorkspaceRef; view: Props }) {
  const name = useWorkspace(workspace, (item) => item.title ?? item.name);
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

function SessionRow({
  agent: ref,
  view,
  withProject,
}: {
  agent: AgentRef;
  view: Props;
  withProject?: boolean;
}) {
  const agent = useAgent(ref);
  return agent ? <FilledRow agent={agent} view={view} withProject={withProject} /> : null;
}

function FilledRow({
  agent,
  view,
  withProject,
}: {
  agent: PluginAgentSnapshot;
  view: Props;
  withProject?: boolean;
}) {
  const project = useWorkspace(agent.workspace, (workspace) => workspace.projectDisplayName);
  const asks =
    useWorkspace(agent.workspace, (workspace) => workspace.indicator === "needs_input") ?? false;
  const now = useMinute();
  const lines = linesOf(agent, asks);
  const from = withProject && project ? `${project} · ` : "";
  return (
    <Row
      view={view}
      state={lines.state}
      title={lines.title}
      unseen={lines.unseen && from + lines.unseen}
      now={from + lines.now}
      quiet={!lines.said}
      fraction={lines.fraction}
      done={lines.done}
      total={lines.total}
      age={age(agent.lastActivityAt, now)}
      active={view.active.agent?.key === agent.ref.key}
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
  /** What a message sent during the turn is about, until it is seen. */
  unseen?: string | null;
  quiet?: boolean;
  fraction?: string | null;
  done?: number;
  total?: number;
  age?: string;
  active: boolean;
  onPress(): void;
  workspace: WorkspaceRef;
}

/** Every row has one height, so a list of sessions never jumps while they work. */
function Row({
  view,
  state,
  title,
  now,
  unseen,
  quiet,
  fraction,
  done = 0,
  total = 0,
  age: since,
  active,
  onPress,
  workspace,
}: RowProps) {
  const { colors } = view.theme;
  const paseo = usePaseo();
  const [over, setOver] = useState(false);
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
  const wants = state === "needs" || state === "failed";
  const strong = state !== "quiet" || active;
  const more = view.layout.compact ? 1 : 0;
  const line = {
    fontSize: size(view.theme).small + more,
    lineHeight: 16 + more * 2,
    fontVariant: ["tabular-nums" as const],
  };
  return (
    <View
      onPointerEnter={() => setOver(true)}
      onPointerLeave={() => setOver(false)}
      style={{ paddingHorizontal: 6, paddingBottom: 2 }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${WORDS[state]}: ${unseen ? `For you: ${unseen}` : now}`}
        accessibilityState={{ selected: active }}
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
        <View style={{ paddingTop: 2 }}>
          <Dot state={state} theme={view.theme} unseen={Boolean(unseen)} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <Text
              numberOfLines={1}
              style={{
                flex: 1,
                color: strong ? colors.foreground : colors.foregroundMuted,
                fontSize: size(view.theme).base - 1 + more * 2,
                lineHeight: 20 + more,
                fontWeight: quiet ? "400" : "500",
              }}
            >
              {title}
            </Text>
            {over && !view.layout.compact ? (
              <View style={{ width: 20 }} />
            ) : (
              <Text style={{ ...line, color: colors.foregroundMuted }}>{since}</Text>
            )}
          </View>
          <View
            style={{ flexDirection: "row", gap: 8, alignItems: "center", height: line.lineHeight }}
          >
            <Text
              numberOfLines={1}
              style={{
                ...line,
                flex: 1,
                color:
                  state === "needs"
                    ? colors.statusWarning
                    : state === "failed"
                      ? colors.statusDanger
                      : unseen
                        ? dotColor(view.theme, "ready")
                        : colors.foregroundMuted,
              }}
            >
              {unmarked(unseen ?? now)}
            </Text>
            {fraction && !wants ? (
              <Text style={{ ...line, color: colors.foregroundMuted }}>{fraction}</Text>
            ) : null}
          </View>
          {fraction ? (
            <Track done={done} total={total} live={state === "working"} view={view} />
          ) : null}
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
          <View
            style={{ paddingLeft: 30, paddingRight: 8, paddingTop: 4, paddingBottom: 8, gap: 8 }}
          >
            <Text style={{ ...line, color: colors.foreground }}>{refused}</Text>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Button label="Keep" theme={view.theme} onPress={() => setRefused(null)} />
              <Button
                label="Archive anyway"
                theme={view.theme}
                onPress={() => void archive(true)}
              />
            </View>
          </View>
        ) : null}
      </Smooth>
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

function useMinute(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
