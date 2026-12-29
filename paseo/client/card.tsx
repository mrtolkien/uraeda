import { unmarked } from "../shared/answers.ts";
import type { PluginAgentSnapshot } from "@getpaseo/plugin";
import { Icon } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";
import { type Kind, type Progress, readProgress } from "../shared/progress.ts";
import { Dot } from "./dot.tsx";
import { KIND, kindOf, over } from "./kinds.ts";
import { openAddress } from "./links.ts";
import {
  accentInk,
  cardColor,
  dotColor,
  inkColor,
  type Press,
  type Theme,
  thin,
  type,
} from "./look.ts";
import { PartBar } from "./parts.tsx";
import { PullMark } from "./pull-mark.tsx";
import { type Pull, wordsOfPull } from "./pulls.ts";
import { Severity } from "./severity.tsx";
import { linesOf, runs, stateOf, WORDS } from "./state.ts";
import { usePull } from "./use-pull.ts";

/** What Paseo says of the workspace that a session runs in. */
export interface Surroundings {
  project: string | null;
  branch: string | null;
  diff: { additions: number; deletions: number } | null;
}

/** What a session is for, how it stands, and how far it is: the first thing of its overview. */
export function SessionCard({
  agent,
  asks,
  place,
  theme,
  compact,
  links,
}: {
  agent: PluginAgentSnapshot;
  asks: boolean;
  place: Surroundings | null;
  theme: Theme;
  compact: boolean;
  /** Where a link of the card opens. */
  links: Parameters<typeof openAddress>[1];
}) {
  const { colors } = theme;
  const look = type(theme);
  const state = stateOf(agent, asks);
  const progress = readProgress(agent.metadata);
  const { where, severity } = progress;
  const pull = usePull(agent.workspace);
  // It waits for the user, and its work goes on beside that.
  const aside = runs(agent) && state !== "working";
  return (
    <View
      style={{
        gap: 12,
        padding: compact ? 16 : 20,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: state === "quiet" ? colors.border : thin(dotColor(theme, state), 0.35),
        backgroundColor: state === "quiet" ? cardColor(theme) : thin(dotColor(theme, state), 0.08),
      }}
    >
      <Facts
        kind={kindOf(agent.metadata)}
        place={place}
        theme={theme}
        pull={pull}
        open={(url) => openAddress(url, links)}
      />
      <Text selectable accessibilityRole="header" style={look.h1}>
        {linesOf(agent, asks).title}
      </Text>
      {where || severity ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          {where ? <Text style={look.h3}>{where}</Text> : null}
          {severity ? <Severity severity={severity} theme={theme} large /> : null}
        </View>
      ) : null}
      {state === "quiet" && !progress.now ? null : (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ paddingTop: 2 }}>
            <Dot state={state} theme={theme} />
          </View>
          <Text style={{ ...look.body, flex: 1 }}>
            {state === "quiet" ? null : (
              <Text style={{ color: inkColor(theme, state), fontWeight: "700" }}>
                {WORDS[state]}
              </Text>
            )}
            {progress.now && state !== "failed" ? (
              <Text style={aside ? { color: colors.foregroundMuted } : null}>
                {aside ? ", and works on " : state === "quiet" ? "" : "  "}
                {unmarked(progress.now)}
              </Text>
            ) : null}
          </Text>
        </View>
      )}
      <HowFar progress={progress} live={runs(agent)} theme={theme} />
    </View>
  );
}

/** The kind of session, its project, its branch, what it changed there, and its pull request. */
function Facts({
  kind,
  place,
  theme,
  pull,
  open,
}: {
  kind: Kind | undefined;
  place: Surroundings | null;
  theme: Theme;
  pull: Pull | null;
  open(url: string): void;
}) {
  const look = type(theme);
  const { project, branch, diff } = place ?? {};
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        columnGap: 14,
        rowGap: 6,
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
      {project ? (
        <Text style={{ ...look.meta, color: theme.colors.foreground, fontWeight: "600" }}>
          {project}
        </Text>
      ) : null}
      {branch ? <Text style={look.fact}>{branch}</Text> : null}
      {diff && diff.additions + diff.deletions > 0 ? (
        <Text style={look.fact}>
          <Text style={{ color: inkColor(theme, "ready") }}>+{diff.additions}</Text>{" "}
          <Text style={{ color: inkColor(theme, "failed") }}>−{diff.deletions}</Text>
        </Text>
      ) : null}
      {pull ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${wordsOfPull(pull)}. Opens it`}
          onPress={() => open(pull.url)}
          hitSlop={10}
          // It takes no room from the line, and shows as pressable under the pointer.
          style={({ hovered }: Press) => ({
            paddingHorizontal: 6,
            paddingVertical: 4,
            marginHorizontal: -6,
            marginVertical: -4,
            borderRadius: 6,
            backgroundColor: hovered ? thin(theme.colors.foreground, 0.09) : "transparent",
          })}
        >
          <PullMark pull={pull} theme={theme} style={look.fact} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** The platforms of a release, or else the tasks of a build, with their count. */
function HowFar({
  progress: { parts = [], tasks = [], done = 0 },
  live,
  theme,
}: {
  progress: Progress;
  live: boolean;
  theme: Theme;
}) {
  if (!parts.length && !tasks.length) return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ flex: 1 }}>
        {parts.length ? (
          <PartBar parts={parts} theme={theme} />
        ) : (
          <Bar done={done} total={tasks.length} live={live} theme={theme} />
        )}
      </View>
      <Text style={{ ...type(theme).fact, color: theme.colors.foreground }}>
        {parts.length ? `${over(parts)}/${parts.length}` : `${done}/${tasks.length}`}
      </Text>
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
