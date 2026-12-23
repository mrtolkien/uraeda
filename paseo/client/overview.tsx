import {
  type PluginAgentPanelProps,
  type PluginComposerPillItemProps,
  useAgent,
  useWorkspace,
  useWorkspaceLayout,
} from "@getpaseo/plugin/client";
import { ComposerPill, Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Text, View } from "react-native";
import { type Progress, readProgress } from "../shared/progress";
import { unmarked } from "./blocks";
import { Canvas, fitsFlat } from "./canvas";
import { Dot } from "./dot";
import { Heading } from "./heading";
import { useInbox } from "./inbox";
import { allOver, KIND, kindOf, over, partsTitle } from "./kinds";
import { Library } from "./library";
import { accentInk, dotColor, inkColor, type Theme, thin, type } from "./look";
import { Marks } from "./marks";
import { InboxPart } from "./messages";
import { PartBar, PartBoard } from "./parts";
import { MinutePart, ReportPart } from "./report";
import { Severity } from "./severity";
import { useMinute } from "./sidebar";
import { linesOf, runs, stateOf, WORDS } from "./state";
import { ALONE, useSteps } from "./steps";

/** From this width on, the inbox is beside the session's card. */
const BESIDE = 900;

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
  const [width, setWidth] = useState(0);
  const steps = useSteps(agentId, readProgress(agent?.metadata ?? {}), now);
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
  const flat = steps !== null && fitsFlat(steps, width - 2 * pad);
  // A session that named no step has a card only when there is something to put in it.
  const moves =
    steps?.some(
      ({ name, pictures, files, subagents }) =>
        name !== ALONE || tasks + pictures.length + files.length + subagents.length > 0,
    ) ?? false;
  const beside = flat && width >= BESIDE;
  const side = beside ? { flex: 1, minWidth: 0 } : null;
  // The steps come first, except beside platforms: those are what the user came for.
  const staged = Boolean(progress.stages?.length) && !parts.length;
  const way =
    steps && moves ? (
      <View style={{ gap: 14 }}>
        <Heading icon="Route" title="Where it stands" theme={theme} />
        <Canvas
          {...props}
          steps={steps}
          progress={progress}
          // Green is a step that is done: a message to read does not end the one that runs.
          state={state === "ready" && runs(agent) ? "working" : state}
          flat={flat}
          now={now}
          workspaceId={workspaceId}
          navigation={navigation}
        />
      </View>
    ) : null;
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface0 }}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      contentContainerStyle={{ padding: pad, paddingBottom: pad * 2, alignItems: "center" }}
    >
      <View style={{ width: "100%", maxWidth: flat ? 1480 : 720, gap: 30, opacity: width ? 1 : 0 }}>
        <View style={{ flexDirection: beside ? "row" : "column", gap: beside ? 32 : 30 }}>
          <View style={side}>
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
                style={{
                  flexDirection: "row",
                  flexWrap: "wrap",
                  alignItems: "center",
                  columnGap: 14,
                }}
              >
                {kind ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Icon name={KIND[kind].icon} size={14} color={accentInk(theme)} />
                    <Text style={{ ...look.meta, color: accentInk(theme), fontWeight: "700" }}>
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
                    <Text style={{ color: inkColor(theme, "failed") }}>
                      −{place.diff.deletions}
                    </Text>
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
          </View>
          {inbox.length ? (
            <View style={side}>
              <InboxPart {...props} />
            </View>
          ) : null}
        </View>
        {staged ? way : null}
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
        {parts.length ? way : null}
        {kind && source ? <ReportPart {...props} kind={kind} source={source} /> : null}
        {notes.length ? (
          <View style={{ maxWidth: 720 }}>
            <Notes notes={notes} theme={theme} />
          </View>
        ) : null}
        {report ? <MinutePart agentId={agentId} source={report} theme={theme} /> : null}
        {staged || parts.length ? null : way}
        <View style={{ maxWidth: 720 }}>
          <Library {...props} workspaceId={workspaceId} navigation={navigation} />
        </View>
        {steps && !moves && !inbox.length && !parts.length && !notes.length ? (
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
