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
import { Heading } from "./heading";
import { useInbox } from "./inbox";
import { allOver, KIND, kindOf, lasted, over, partsTitle } from "./kinds";
import { Library } from "./library";
import { dotColor, inkColor, type Press, thin, type Theme, type } from "./look";
import { Marks } from "./marks";
import { InboxPart } from "./messages";
import { PartBar, PartBoard } from "./parts";
import { MinutePart, ReportPart } from "./report";
import { Severity } from "./severity";
import { useMinute } from "./sidebar";
import { Smooth } from "./smooth";
import { linesOf, runs, stateOf, WORDS } from "./state";

/** Where a session stands, for someone who comes back to it: what waits for them, then the stages. */
export function Overview({
  theme,
  layout,
  workspaceId,
  navigation,
  params,
}: PluginAgentPanelProps) {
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
  const look = type(theme);
  const compact = layout.compact;
  const asks = place?.asks ?? false;
  const state = stateOf(agent, asks);
  const lines = linesOf(agent, asks);
  const progress = readProgress(agent.metadata);
  const ink = inkColor(theme, state);
  // It waits for the user, and its work goes on beside that.
  const aside = runs(agent) && state !== "working";
  const pad = compact ? 16 : 24;
  const tasks = progress.tasks?.length ?? 0;
  const props = { agentId, theme, compact };
  const kind = kindOf(agent.metadata);
  const { parts = [], notes = [], where, severity, report, ask } = progress;
  const source = report ?? ask?.words;
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface0 }}
      contentContainerStyle={{ padding: pad, paddingBottom: pad * 2, alignItems: "center" }}
    >
      <View style={{ width: "100%", maxWidth: 720, gap: 30 }}>
        <View
          style={{
            gap: 12,
            padding: compact ? 16 : 20,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: state === "quiet" ? colors.border : thin(dotColor(theme, state), 0.35),
            backgroundColor:
              state === "quiet" ? colors.surface1 : thin(dotColor(theme, state), 0.08),
          }}
        >
          <View
            style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 14 }}
          >
            {kind ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Icon name={KIND[kind].icon} size={14} color={colors.accent} />
                <Text style={{ ...look.meta, color: colors.accent, fontWeight: "700" }}>
                  {KIND[kind].word}
                </Text>
              </View>
            ) : null}
            {place?.project ? (
              <Text style={{ ...look.meta, color: colors.foreground, fontWeight: "600" }}>
                {place.project}
              </Text>
            ) : null}
            {place?.branch ? <Text style={look.fact}>{place.branch}</Text> : null}
            {place?.diff && place.diff.additions + place.diff.deletions > 0 ? (
              <Text style={look.fact}>
                <Text style={{ color: inkColor(theme, "ready") }}>+{place.diff.additions}</Text>{" "}
                <Text style={{ color: inkColor(theme, "failed") }}>−{place.diff.deletions}</Text>
              </Text>
            ) : null}
          </View>
          <Text selectable accessibilityRole="header" style={look.h1}>
            {lines.title}
          </Text>
          {where || severity ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
              {where ? <Text style={look.h3}>{where}</Text> : null}
              {severity ? <Severity severity={severity} theme={theme} large /> : null}
            </View>
          ) : null}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ paddingTop: 2 }}>
              <Dot state={state} theme={theme} />
            </View>
            <Text style={{ ...look.body, flex: 1 }}>
              <Text style={{ color: ink, fontWeight: "700" }}>{WORDS[state]}</Text>
              {progress.now && state !== "failed" ? (
                <Text style={aside ? { color: colors.foregroundMuted } : null}>
                  {aside ? ", and works on " : "  "}
                  {unmarked(progress.now)}
                </Text>
              ) : null}
            </Text>
          </View>
          {parts.length ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ flex: 1 }}>
                <PartBar parts={parts} theme={theme} />
              </View>
              <Text style={{ ...look.fact, color: colors.foreground }}>
                {`${over(parts)}/${parts.length}`}
              </Text>
            </View>
          ) : tasks ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Bar done={progress.done ?? 0} total={tasks} live={runs(agent)} theme={theme} />
              </View>
              <Text style={{ ...look.fact, color: colors.foreground }}>
                {`${progress.done ?? 0}/${tasks}`}
              </Text>
            </View>
          ) : null}
        </View>
        {inbox.length ? <InboxPart {...props} /> : null}
        {parts.length ? (
          <View style={{ gap: 14 }}>
            <Heading icon="LayoutGrid" title={partsTitle(kind)} theme={theme} />
            <PartBoard
              parts={parts}
              now={now}
              theme={theme}
              workspaceId={workspaceId}
              navigation={navigation}
            />
          </View>
        ) : null}
        {kind && source ? <ReportPart {...props} kind={kind} source={source} /> : null}
        {notes.length ? <Notes notes={notes} theme={theme} /> : null}
        {report ? <MinutePart agentId={agentId} source={report} theme={theme} /> : null}
        {progress.stages?.length || tasks ? (
          <View style={{ gap: 14 }}>
            <Heading icon="Route" title="Where it stands" theme={theme} />
            <Stages progress={progress} now={now} theme={theme} />
          </View>
        ) : null}
        <Library {...props} workspaceId={workspaceId} navigation={navigation} />
        {!inbox.length && !progress.stages?.length && !tasks && !parts.length && !notes.length ? (
          <Text style={look.quiet}>The agent said nothing of its progress yet.</Text>
        ) : null}
      </View>
    </ScrollView>
  );
}

const NOTE_ICONS: readonly (readonly [RegExp, string])[] = [
  [/cause|why|found/i, "Search"],
  [/fix|change/i, "Wrench"],
  [/proof|test|check/i, "ShieldCheck"],
  [/answer/i, "Lightbulb"],
];

/** What the user comes back to read: the cause and the fix, or the answer. */
function Notes({ notes, theme }: { notes: NonNullable<Progress["notes"]>; theme: Theme }) {
  const look = type(theme);
  return (
    <View style={{ gap: 20 }}>
      {notes.map(({ title, text }) => (
        <View key={title} style={{ gap: 4 }}>
          <Heading
            icon={NOTE_ICONS.find(([name]) => name.test(title))?.[1] ?? "FileText"}
            title={title}
            theme={theme}
          />
          <Text selectable style={{ ...look.body, paddingLeft: 25 }}>
            <Marks text={text} theme={theme} />
          </Text>
        </View>
      ))}
    </View>
  );
}

/** A stage is named by the agent: the usual ones have their own icon. */
const STAGE_ICONS: readonly (readonly [RegExp, string])[] = [
  [/propos|idea/i, "Lightbulb"],
  [/question|discover|research/i, "CircleHelp"],
  [/\bview|design|\bui\b/i, "LayoutTemplate"],
  [/spec/i, "FileText"],
  [/plan/i, "ListTodo"],
  [/build|implement|code/i, "Hammer"],
  [/\breview|check|test/i, "ScanEye"],
  [/pull|merge|request|ship|release/i, "GitPullRequest"],
];
const iconOf = (stage: string) => STAGE_ICONS.find(([name]) => name.test(stage))?.[1] ?? "Flag";

const DAY = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const HOUR = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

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

const MARK = 26;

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
  const look = type(theme);
  return (
    <View style={{ flexDirection: "row", gap: 12 }}>
      <View style={{ width: MARK, alignItems: "center" }}>
        <Marker mark={mark} icon={iconOf(title)} theme={theme} />
        {last ? null : (
          <View
            style={{
              flex: 1,
              minHeight: 6,
              width: 2,
              marginVertical: 2,
              borderRadius: 1,
              backgroundColor:
                mark === "done"
                  ? thin(dotColor(theme, "ready"), 0.45)
                  : thin(colors.foreground, 0.12),
            }}
          />
        )}
      </View>
      <View style={{ flex: 1, paddingBottom: last ? 0 : mark === "now" ? 14 : 6, gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: MARK }}>
          <Text
            style={{
              ...(mark === "now" ? look.h2 : look.body),
              flex: 1,
              ...(mark === "next" ? { color: colors.foregroundMuted } : {}),
            }}
          >
            {title}
          </Text>
          <Text style={look.fact}>{note}</Text>
        </View>
        {children}
      </View>
    </View>
  );
}

/** Green is done, blue is where the work is, and an empty ring is still to come. */
function Marker({ mark, icon, theme }: { mark: Mark; icon: string; theme: Theme }) {
  const { colors } = theme;
  const done = dotColor(theme, "ready");
  return (
    <View
      style={{
        width: MARK,
        height: MARK,
        borderRadius: MARK / 2,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: mark === "next" ? 1.5 : 0,
        borderColor: thin(colors.foreground, 0.16),
        backgroundColor:
          mark === "now"
            ? dotColor(theme, "working")
            : mark === "done"
              ? thin(done, 0.18)
              : "transparent",
      }}
    >
      <Icon
        name={icon}
        size={14}
        color={
          mark === "now"
            ? colors.surface0
            : mark === "done"
              ? inkColor(theme, "ready")
              : colors.foregroundMuted
        }
      />
    </View>
  );
}

/** The task being built, and the ones after it. Finished ones are folded to their count. */
function Tasks({ tasks, done, theme }: { tasks: readonly string[]; done: number; theme: Theme }) {
  const [open, setOpen] = useState(false);
  const { colors } = theme;
  const look = type(theme);
  const row = (title: string, index: number) => {
    const mark: Mark = index < done ? "done" : index === done ? "now" : "next";
    return (
      <View key={title} style={{ flexDirection: "row", gap: 8, paddingVertical: 3 }}>
        <Text
          style={{
            width: 18,
            textAlign: "right",
            ...look.fact,
            lineHeight: 21,
            ...(mark === "now" ? { color: inkColor(theme, "working"), fontWeight: "700" } : {}),
          }}
        >
          {index + 1}
        </Text>
        <Text
          style={{
            ...(mark === "now" ? look.h3 : look.quiet),
            flex: 1,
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
            <Text style={look.meta}>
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
            height: 6,
            borderRadius: 3,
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
  const metadata = useAgent(agentId, (agent) => agent.metadata) ?? {};
  const { tasks = [], done = 0, stage, stages = [], parts = [] } = readProgress(metadata);
  const kind = kindOf(metadata);
  if (!tasks.length && !stages.length && !kind) return null;
  const building = tasks.length > 0 && done < tasks.length;
  const part = parts.length
    ? over(parts) / parts.length
    : tasks.length
      ? done / tasks.length
      : stage && stages.length
        ? stages.indexOf(stage) / stages.length
        : null;
  const label = parts.length
    ? `${over(parts)} of ${parts.length}${allOver(parts) ? " done" : ""}`
    : building
      ? `Task ${done + 1} of ${tasks.length}`
      : (stage ?? (kind ? KIND[kind].word : "Overview"));
  return (
    <ComposerPill
      icon={
        part === null && kind
          ? KIND[kind].icon
          : {
              svg: ring(part ?? 0, dotColor(theme, "working"), thin(theme.colors.foreground, 0.18)),
            }
      }
      label={label}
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
