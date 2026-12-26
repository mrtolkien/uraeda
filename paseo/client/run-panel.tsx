import { type PluginAgentPanelProps, useAgent, useRpc } from "@getpaseo/plugin/client";
import { Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from "react-native";
import { z } from "zod";
import { overWords, readSubagents, type Subagent } from "../shared/flow.ts";
import { type AgentRow, type Phase, readRun } from "../shared/run.ts";
import { lasted } from "./kinds.ts";
import {
  cardColor,
  failedInk,
  inkColor,
  pageColor,
  type Press,
  type Theme,
  thin,
  type,
} from "./look.ts";
import { Mark } from "./parts.tsx";
import { AgentView } from "./run-agent.tsx";
import { countOf, ICON_OF, runOf, STATE_WORD, took } from "./run-words.ts";
import { RunProgress } from "./run.tsx";

export const runParams = z.object({ run: z.string() });
/** The agent that is open, which the tab keeps while another one is in front. */
const keptSchema = z.object({ agent: z.string().optional() });

const EVERY = 3000;
const TICK = 10_000;
export const WIDTH = 720;

/** Now, for how long something takes. It moves on only while something is at work. */
function useNow(running: boolean): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), TICK);
    return () => clearInterval(timer);
  }, [running]);
  return now;
}

/** The list stays where the reader left it, under the agent that they opened. */
const HIDDEN = {
  opacity: 0,
  ...(Platform.OS === "web" ? { visibility: "hidden" } : null),
} as ViewStyle;

/** One workflow: its agents by phase, and, once one is pressed, what that one did. */
export function RunPanel({
  theme,
  layout,
  params,
  tab,
}: PluginAgentPanelProps<z.output<typeof runParams>>) {
  const { agentId, run } = params;
  const metadata = useAgent(agentId, (agent) => agent.metadata);
  const one = readSubagents(metadata ?? {}).find(({ id }) => id === run);
  const read = useRpc(readRun);
  const [opened, setOpened] = useState(() => keptSchema.safeParse(tab.state).data?.agent);
  const running = one?.state === "working";
  const now = useNow(running);
  const { data, isError } = useQuery({
    queryKey: ["run", agentId, run, one?.state],
    queryFn: () => read({ agentId, run }),
    enabled: Boolean(one),
    refetchInterval: running ? EVERY : false,
    placeholderData: (last) => last,
  });
  const { setTitle } = tab;
  useEffect(() => setTitle(one?.task ?? null), [one?.task, setTitle]);
  const open = (agent: string | undefined) => {
    setOpened(agent);
    tab.setState(agent ? { agent } : {});
  };
  const { compact } = layout;
  const pad = compact ? 16 : 24;
  return (
    <View style={{ flex: 1, backgroundColor: pageColor(theme) }}>
      <View
        style={[{ flex: 1 }, opened ? HIDDEN : null]}
        pointerEvents={opened ? "none" : "auto"}
        aria-hidden={Boolean(opened)}
      >
        <ScrollView contentContainerStyle={{ padding: pad, paddingBottom: pad * 2 }}>
          <View style={{ width: "100%", maxWidth: WIDTH, alignSelf: "center", gap: 24 }}>
            {one ? (
              <RunHead one={one} phases={data?.phases} now={now} theme={theme} />
            ) : metadata ? (
              <Text style={type(theme).quiet}>This session no longer lists this workflow.</Text>
            ) : null}
            {data?.phases.map((phase) => (
              <PhaseAgents
                key={phase.title ?? ""}
                phase={phase}
                alone={data.phases.length === 1}
                now={now}
                theme={theme}
                open={open}
              />
            ))}
            {one && (data === null || isError || (data && !data.phases.length)) ? (
              <Text style={type(theme).quiet}>
                {isError
                  ? "The run could not be read. It is tried again."
                  : data === null
                    ? "Claude Code no longer has the files of this run."
                    : "No agent has started yet."}
              </Text>
            ) : null}
          </View>
        </ScrollView>
      </View>
      {opened && one ? (
        <View style={StyleSheet.absoluteFill}>
          <AgentView
            key={opened}
            agentId={agentId}
            run={one}
            agent={opened}
            now={now}
            theme={theme}
            compact={compact}
            back={() => open(undefined)}
          />
        </View>
      ) : null}
    </View>
  );
}

/** The workflow's name and time on a line, and how far it is under it. */
function RunHead({
  one,
  phases,
  now,
  theme,
}: {
  one: Subagent;
  phases: readonly Phase[] | undefined;
  now: number;
  theme: Theme;
}) {
  const look = type(theme);
  const run = (phases && runOf(phases)) ?? one.run;
  const running = one.state === "working";
  const over = !running && run ? overWords(run) : undefined;
  const failed = one.state === "failed";
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
        <Text accessibilityRole="header" style={{ ...look.title, flex: 1 }}>
          {one.task}
        </Text>
        <Text style={{ ...look.fact, lineHeight: look.title.lineHeight }}>
          {lasted(one.at, one.to ? Date.parse(one.to) : now)}
        </Text>
      </View>
      {running ? (
        run ? (
          <RunProgress run={run} theme={theme} />
        ) : null
      ) : (
        <Text
          style={over?.failed || failed ? { ...look.fact, color: failedInk(theme) } : look.fact}
        >
          {[failed ? "The workflow failed" : "", over?.words ?? (failed ? "" : "Done")]
            .filter(Boolean)
            .join(", ")}
        </Text>
      )}
    </View>
  );
}

/** A phase: its name and count, and a card with a line for each of its agents. */
function PhaseAgents({
  phase: { title, agents },
  alone,
  now,
  theme,
  open,
}: {
  phase: Phase;
  /** The only phase of the run: the head counts its agents, and with no name it has no heading. */
  alone: boolean;
  now: number;
  theme: Theme;
  open(agent: string): void;
}) {
  const look = type(theme);
  const { words, failed } = countOf(agents);
  return (
    <View style={{ gap: 10 }}>
      {title || !alone ? (
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: 10 }}>
          <Text accessibilityRole="header" style={{ ...look.h2, flex: 1 }}>
            {title ?? "Outside a phase"}
          </Text>
          {alone ? null : <Text style={look.fact}>{words}</Text>}
          {failed && !alone ? (
            <Text style={{ ...look.fact, color: failedInk(theme), fontWeight: "700" }}>
              {failed}
            </Text>
          ) : null}
        </View>
      ) : null}
      <View
        style={{
          borderRadius: 12,
          borderWidth: 1,
          borderColor: theme.colors.border,
          backgroundColor: cardColor(theme),
          overflow: "hidden",
        }}
      >
        {agents.map((agent, index) => (
          <AgentLine
            key={agent.id}
            agent={agent}
            first={index === 0}
            now={now}
            theme={theme}
            press={() => open(agent.id)}
          />
        ))}
      </View>
    </View>
  );
}

const MARK = { working: "working", done: "done", failed: "failed", stopped: "skipped" } as const;

/** An agent: its state, name, and time on one line, then what it does now, or why it failed. */
function AgentLine({
  agent,
  first,
  now,
  theme,
  press,
}: {
  agent: AgentRow;
  first: boolean;
  now: number;
  theme: Theme;
  press(): void;
}) {
  const { colors } = theme;
  const look = type(theme);
  const { state, label, doing, why } = agent;
  const quiet = state === "done" || state === "stopped";
  const time = state === "stopped" ? STATE_WORD[state] : took(agent, now);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${STATE_WORD[state]}${why ? `, ${why.replace(/\.$/, "")}` : ""}. Opens it`}
      onPress={press}
      style={({ hovered }: Press) => ({
        flexDirection: "row",
        alignItems: "flex-start",
        gap: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderTopWidth: first ? 0 : 1,
        borderColor: colors.border,
        backgroundColor: hovered ? thin(colors.foreground, 0.05) : "transparent",
      })}
    >
      <View style={{ height: look.body.lineHeight, justifyContent: "center" }}>
        <Mark state={MARK[state]} box={16} theme={theme} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
          <Text
            numberOfLines={2}
            style={{
              ...look.body,
              flex: 1,
              fontWeight: quiet ? "400" : "600",
              ...(state === "stopped" ? { color: colors.foregroundMuted } : {}),
            }}
          >
            {label}
          </Text>
          <Text style={{ ...look.fact, lineHeight: look.body.lineHeight }}>{time}</Text>
        </View>
        {state === "working" ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Icon
              name={ICON_OF[doing?.kind ?? "other"]}
              size={12}
              color={inkColor(theme, "working")}
            />
            <Text numberOfLines={1} style={{ ...look.meta, flex: 1 }}>
              {doing?.words ?? "Starting"}
            </Text>
          </View>
        ) : why ? (
          <Text numberOfLines={3} style={{ ...look.meta, color: colors.foreground }}>
            {why}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
