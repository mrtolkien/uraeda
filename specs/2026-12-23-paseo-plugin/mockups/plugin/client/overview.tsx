import {
  type PluginAgentPanelProps,
  type PluginComposerPillItemProps,
  useAgent,
  useWorkspace,
  useWorkspaceLayout,
} from "@getpaseo/plugin/client";
import { ComposerPill, Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { type ReactNode, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { type Progress, readProgress } from "../shared/progress";
import { unmarked } from "./blocks";
import { Dot } from "./dot";
import { useInbox } from "./inbox";
import { dotColor, inkColor, type Press, size, thin, type Theme } from "./look";
import { Marks } from "./marks";
import { FoldedEntries } from "./messages";
import { useMinute } from "./sidebar";
import { Smooth } from "./smooth";
import { linesOf, runs, stateOf, WORDS } from "./state";

/** Where a session stands, for someone who comes back to it: what waits for them, then the stages. */
export function Overview({ theme, layout, workspaceId, params }: PluginAgentPanelProps) {
  const { agentId } = params;
  const agent = useAgent(agentId, (item) => item);
  const place = useWorkspace(workspaceId, (workspace) => ({
    asks: workspace.indicator === "needs_input",
    project: workspace.projectDisplayName,
    branch: workspace.branch,
    diff: workspace.diffStat,
  }));
  const { inbox } = useInbox(agentId);
  const now = useMinute();
  if (!agent) return null;
  const { colors } = theme;
  const { small, base } = size(theme);
  const asks = place?.asks ?? false;
  const state = stateOf(agent, asks);
  const lines = linesOf(agent, asks);
  const progress = readProgress(agent.metadata);
  const pad = layout.compact ? 16 : 24;
  const muted = { color: colors.foregroundMuted, fontSize: small + 1, lineHeight: 18 };
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface0 }}
      contentContainerStyle={{ padding: pad, paddingBottom: pad * 2, alignItems: "center" }}
    >
      <View style={{ width: "100%", maxWidth: 720, gap: 28 }}>
        <View style={{ gap: 6 }}>
          <Text
            selectable
            accessibilityRole="header"
            style={{
              color: colors.foreground,
              fontSize: theme.fontSize?.xl ?? 20,
              lineHeight: 28,
              fontWeight: "600",
            }}
          >
            {lines.title}
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Dot state={state} theme={theme} />
            <Text style={{ flex: 1, color: colors.foreground, fontSize: base, lineHeight: 20 }}>
              <Text style={{ color: inkColor(theme, state), fontWeight: "600" }}>
                {WORDS[state]}
              </Text>
              {progress.now && runs(agent) ? `  ${unmarked(progress.now)}` : ""}
            </Text>
          </View>
          {progress.tasks?.length ? (
            <View style={{ paddingVertical: 6 }}>
              <Bar
                done={progress.done ?? 0}
                total={progress.tasks.length}
                live={runs(agent)}
                theme={theme}
              />
            </View>
          ) : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 12 }}>
            {place?.project ? <Text style={muted}>{place.project}</Text> : null}
            {place?.branch ? <Text style={muted}>{place.branch}</Text> : null}
            {place?.diff && place.diff.additions + place.diff.deletions > 0 ? (
              <Text style={muted}>
                <Text style={{ color: inkColor(theme, "ready") }}>+{place.diff.additions}</Text>{" "}
                <Text style={{ color: inkColor(theme, "failed") }}>−{place.diff.deletions}</Text>
              </Text>
            ) : null}
          </View>
        </View>
        {inbox.length ? (
          <Part title="Inbox" theme={theme}>
            <FoldedEntries agentId={agentId} theme={theme} compact={layout.compact} />
          </Part>
        ) : null}
        {progress.stages?.length || progress.tasks?.length ? (
          <Part title="Where it stands" theme={theme}>
            <Stages progress={progress} now={now} theme={theme} />
          </Part>
        ) : null}
        {!inbox.length && !progress.stages?.length && !progress.tasks?.length ? (
          <Text style={{ ...muted, fontSize: base }}>
            The agent said nothing of its progress yet.
          </Text>
        ) : null}
      </View>
    </ScrollView>
  );
}

function Part({ title, theme, children }: { title: string; theme: Theme; children: ReactNode }) {
  const { colors } = theme;
  return (
    <View style={{ gap: 12 }}>
      <Text
        accessibilityRole="header"
        style={{ color: colors.foregroundMuted, fontSize: size(theme).small + 1, lineHeight: 18 }}
      >
        {title}
      </Text>
      {children}
    </View>
  );
}

const DAY = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const HOUR = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

function lasted(from: string, to: number): string {
  const minutes = Math.max(1, Math.round((to - Date.parse(from)) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours < 24) return rest ? `${hours} h ${rest} min` : `${hours} h`;
  return `${Math.floor(hours / 24)} d ${hours % 24} h`;
}

type Mark = "done" | "now" | "next";

/** The stages from top to bottom, with their times. The current one holds its tasks. */
function Stages({ progress, now, theme }: { progress: Progress; now: number; theme: Theme }) {
  const { stages = [], stage, tasks = [], done = 0, since = {} } = progress;
  if (!stages.length) return <Tasks tasks={tasks} done={done} theme={theme} />;
  const at = stage ? stages.indexOf(stage) : -1;
  return (
    <View>
      {stages.map((name, index) => {
        const mark: Mark = index < at ? "done" : index === at ? "now" : "next";
        const start = since[name];
        const end = stages.slice(index + 1).flatMap((later) => since[later] ?? [])[0];
        const when = start
          ? mark === "now"
            ? `since ${DAY.format(new Date(start))}, ${HOUR.format(new Date(start))}`
            : lasted(start, end ? Date.parse(end) : now)
          : "";
        return (
          <Step
            key={name}
            mark={mark}
            last={index === stages.length - 1}
            title={name}
            note={when}
            theme={theme}
          >
            {mark === "now" && tasks.length ? (
              <Tasks tasks={tasks} done={done} theme={theme} />
            ) : null}
          </Step>
        );
      })}
    </View>
  );
}

function Step({
  mark,
  last,
  title,
  note,
  theme,
  children,
}: {
  mark: Mark;
  last: boolean;
  title: string;
  note: string;
  theme: Theme;
  children?: ReactNode;
}) {
  const { colors } = theme;
  const { small, base } = size(theme);
  return (
    <View style={{ flexDirection: "row", gap: 12 }}>
      <View style={{ width: 18, alignItems: "center" }}>
        <View style={{ height: 22, justifyContent: "center" }}>
          <Marker mark={mark} theme={theme} />
        </View>
        {last ? null : (
          <View
            style={{
              flex: 1,
              width: 1.5,
              borderRadius: 1,
              backgroundColor: thin(colors.foreground, mark === "done" ? 0.28 : 0.1),
            }}
          />
        )}
      </View>
      <View style={{ flex: 1, paddingBottom: last ? 0 : 14, gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text
            style={{
              flex: 1,
              color: mark === "next" ? colors.foregroundMuted : colors.foreground,
              fontSize: base,
              lineHeight: 22,
              fontWeight: mark === "now" ? "600" : "400",
            }}
          >
            {title}
          </Text>
          <Text
            style={{
              color: colors.foregroundMuted,
              fontSize: small,
              lineHeight: 16,
              fontVariant: ["tabular-nums"],
            }}
          >
            {note}
          </Text>
        </View>
        {children}
      </View>
    </View>
  );
}

function Marker({ mark, theme }: { mark: Mark; theme: Theme }) {
  if (mark === "now") return <Dot state="working" theme={theme} />;
  if (mark === "done") return <Icon name="Check" size={14} color={inkColor(theme, "ready")} />;
  return (
    <View
      style={{
        width: 8,
        height: 8,
        borderRadius: 4,
        borderWidth: 1.5,
        borderColor: thin(theme.colors.foregroundMuted, 0.6),
      }}
    />
  );
}

/** The task being built, and the ones after it. Finished ones are folded to their count. */
function Tasks({ tasks, done, theme }: { tasks: readonly string[]; done: number; theme: Theme }) {
  const [open, setOpen] = useState(false);
  const { colors } = theme;
  const { base, small } = size(theme);
  const row = (title: string, index: number) => {
    const mark: Mark = index < done ? "done" : index === done ? "now" : "next";
    return (
      <View key={title} style={{ flexDirection: "row", gap: 8, paddingVertical: 3 }}>
        <Text
          style={{
            width: 18,
            textAlign: "right",
            color: mark === "now" ? inkColor(theme, "working") : colors.foregroundMuted,
            fontSize: base,
            lineHeight: 20,
            fontVariant: ["tabular-nums"],
          }}
        >
          {index + 1}
        </Text>
        <Text
          style={{
            flex: 1,
            color: mark === "now" ? colors.foreground : colors.foregroundMuted,
            fontSize: base,
            lineHeight: 20,
            fontWeight: mark === "now" ? "600" : "400",
          }}
        >
          <Marks text={title} theme={theme} />
        </Text>
        {mark === "done" ? (
          <View style={{ paddingTop: 3 }}>
            <Icon name="Check" size={13} color={inkColor(theme, "ready")} />
          </View>
        ) : null}
      </View>
    );
  };
  return (
    <View
      style={{
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface1,
        padding: 12,
        gap: 8,
      }}
    >
      <Smooth>
        {done > 0 ? (
          <Pressable
            accessibilityRole="button"
            aria-expanded={open}
            onPress={() => setOpen(!open)}
            style={({ hovered }: Press) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              minHeight: 28,
              borderRadius: 6,
              backgroundColor: hovered ? thin(colors.foreground, 0.05) : "transparent",
            })}
          >
            <View style={{ width: 18, alignItems: "flex-end" }}>
              <Icon
                name={open ? "ChevronDown" : "ChevronRight"}
                size={14}
                color={colors.foregroundMuted}
              />
            </View>
            <Text style={{ color: colors.foregroundMuted, fontSize: small + 1, lineHeight: 18 }}>
              {done === tasks.length ? `All ${done} tasks done` : `${done} of ${tasks.length} done`}
            </Text>
          </Pressable>
        ) : null}
        {tasks.map((title, index) => (index < done && !open ? null : row(title, index)))}
      </Smooth>
    </View>
  );
}

function Bar({
  done,
  total,
  live,
  theme,
}: {
  done: number;
  total: number;
  live: boolean;
  theme: Theme;
}) {
  const ink = dotColor(theme, "working");
  return (
    <View
      accessibilityLabel={`${done} of ${total} tasks done`}
      style={{ flexDirection: "row", gap: 3 }}
    >
      {Array.from({ length: total }, (_, index) => (
        <View
          key={index}
          style={{
            flex: 1,
            height: 4,
            borderRadius: 2,
            backgroundColor:
              index < done
                ? ink
                : index === done && live
                  ? thin(ink, 0.45)
                  : thin(theme.colors.foreground, 0.12),
          }}
        />
      ))}
    </View>
  );
}

/** A ring that fills with the tasks, as an icon. */
const ring = (part: number, color: string, rest: string) => {
  const around = 2 * Math.PI * 8;
  return `<svg viewBox="0 0 24 24" fill="none" stroke-width="4"><circle cx="12" cy="12" r="8" stroke="${rest}"/><circle cx="12" cy="12" r="8" stroke="${color}" stroke-linecap="round" stroke-dasharray="${around * part} ${around}" transform="rotate(-90 12 12)"/></svg>`;
};

/** Where the session stands, always in sight above the message box. It opens the overview. */
export function ProgressPill({ agentId, workspaceId, theme }: PluginComposerPillItemProps) {
  const layout = useWorkspaceLayout(workspaceId);
  const metadata = useAgent(agentId, (agent) => agent.metadata);
  const { tasks = [], done = 0, stage, stages } = readProgress(metadata ?? {});
  if (!tasks.length && !stages?.length) return null;
  const building = tasks.length > 0 && done < tasks.length;
  const at = stages && stage ? stages.indexOf(stage) : 0;
  const part = tasks.length ? done / tasks.length : at / (stages?.length || 1);
  return (
    <ComposerPill
      icon={{
        svg: ring(part, dotColor(theme, "working"), thin(theme.colors.foreground, 0.18)),
      }}
      label={building ? `Task ${done + 1} of ${tasks.length}` : (stage ?? "Overview")}
      title={building ? `${tasks[done]}. Opens the overview` : "Opens the overview"}
      onPress={() => {
        layout.open(
          { panelId: "overview", params: { agentId } },
          { placement: { type: "beside" } },
        );
      }}
    />
  );
}
