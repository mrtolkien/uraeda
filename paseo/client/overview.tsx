import {
  type PluginAgentPanelProps,
  type PluginComposerPillItemProps,
  useAgent,
  useWorkspace,
  useWorkspaceLayout,
} from "@getpaseo/plugin/client";
import { ComposerPill, ScrollView } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Text, View } from "react-native";
import { type Progress, readProgress } from "../shared/progress.ts";
import { useAsks } from "./asks.ts";
import { SessionCard } from "./card.tsx";
import { Canvas, fitsFlat } from "./canvas.tsx";
import { Heading } from "./heading.tsx";
import { useInbox } from "./inbox.ts";
import { allOver, KIND, kindOf, over, partsTitle } from "./kinds.ts";
import { Library } from "./library.tsx";
import { dotColor, type Theme, thin, type } from "./look.ts";
import { Marks } from "./marks.tsx";
import { InboxPart } from "./messages.tsx";
import { PartBoard } from "./parts.tsx";
import { MinutePart, ReportPart } from "./report.tsx";
import { useMinute } from "./sidebar.tsx";
import { runs, stateOf } from "./state.ts";
import { ALONE, type Step } from "./steps.ts";
import { useSteps } from "./use-steps.ts";

/** From this width on, the inbox is beside the session's card. */
const BESIDE = 900;

/** A session that named no step has a card only when there is something to put in it. */
const saysSomething = (steps: readonly Step[], tasks: number) =>
  steps.some(
    ({ name, pictures, files, subagents }) =>
      name !== ALONE || tasks + pictures.length + files.length + subagents.length > 0,
  );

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
    project: workspace.projectDisplayName,
    branch: workspace.branch,
    diff: workspace.diffStat,
  }));
  const asked = useAsks();
  const { inbox } = useInbox(agentId);
  const now = useMinute();
  const [width, setWidth] = useState(0);
  const steps = useSteps(agentId, readProgress(agent?.metadata ?? {}), now);
  if (!agent) return null;
  const { compact } = layout;
  const asks = asked(agent);
  const state = stateOf(agent, asks);
  const progress = readProgress(agent.metadata);
  const pad = compact ? 16 : 24;
  const props = { agentId, theme, compact };
  const kind = kindOf(agent.metadata);
  const { parts = [], notes = [], report, ask } = progress;
  const source = report ?? ask?.words;
  const flat = steps !== null && fitsFlat(steps, width - 2 * pad);
  const moves = steps !== null && saysSomething(steps, progress.tasks?.length ?? 0);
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
      style={{ flex: 1, backgroundColor: theme.colors.surface0 }}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      contentContainerStyle={{ padding: pad, paddingBottom: pad * 2, alignItems: "center" }}
    >
      <View style={{ width: "100%", maxWidth: flat ? 1480 : 720, gap: 30, opacity: width ? 1 : 0 }}>
        <View style={{ flexDirection: beside ? "row" : "column", gap: beside ? 32 : 30 }}>
          <View style={side}>
            <SessionCard agent={agent} asks={asks} place={place} theme={theme} compact={compact} />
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
        {steps && !moves && !inbox.length && !progress.title && !progress.now ? (
          <Text style={type(theme).quiet}>The agent said nothing of its progress yet.</Text>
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
