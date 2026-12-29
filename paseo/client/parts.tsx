import { unmarked } from "../shared/answers.ts";
import type { PluginAgentPanelProps } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Part } from "../shared/progress.ts";
import { lasted } from "./kinds.ts";
import { failedInk, dotColor, inkColor, type Press, size, thin, type Theme, type } from "./look.ts";
import { openAddress } from "./links.ts";
import { Marks } from "./marks.tsx";
import { isAddress } from "./named.ts";
import { Smooth } from "./smooth.tsx";
import type { State } from "./state.ts";
import { Fold } from "./tasks.tsx";

type PartState = Part["state"];
const STATE: Record<PartState, State> = {
  waiting: "quiet",
  working: "working",
  done: "ready",
  failed: "failed",
  skipped: "quiet",
};
const WORD: Record<PartState, string> = {
  waiting: "Waits",
  working: "Working",
  done: "Done",
  failed: "Failed",
  skipped: "Left out",
};
const ICON: Partial<Record<PartState, string>> = { done: "Check", failed: "X", skipped: "Minus" };

/** Read without its colour too: a tick, a cross, a full dot, or an empty ring. */
export function Mark({ state, box, theme }: { state: PartState; box: number; theme: Theme }) {
  const color = dotColor(theme, STATE[state]);
  const icon = ICON[state];
  const large = box > 16;
  return (
    <View
      style={{
        width: box,
        height: box,
        borderRadius: box / 2,
        alignItems: "center",
        justifyContent: "center",
        ...(state === "waiting"
          ? { borderWidth: 1.5, borderColor: thin(color, 0.5) }
          : {
              backgroundColor: state === "failed" ? color : thin(color, large ? 0.18 : 0.22),
            }),
      }}
    >
      {icon ? (
        <Icon
          name={icon}
          size={Math.round(box * 0.62)}
          color={state === "failed" ? theme.colors.surface0 : inkColor(theme, STATE[state])}
        />
      ) : state === "working" ? (
        <View
          style={{
            width: box * 0.46,
            height: box * 0.46,
            borderRadius: box,
            backgroundColor: color,
          }}
        />
      ) : null}
    </View>
  );
}

/** The most reasons that a row of the sidebar shows. */
const REASONS = 2;

/** Each platform with its state, in a row of the sidebar, and why one failed. */
export function PartLights({
  parts,
  theme,
  compact,
}: {
  parts: readonly Part[];
  theme: Theme;
  compact: boolean;
}) {
  const { colors } = theme;
  const fontSize = size(theme).small - 1 + (compact ? 1 : 0);
  const failed = parts.filter((part) => part.state === "failed");
  const reasons = failed.filter((part) => part.now).slice(0, REASONS);
  return (
    <View style={{ paddingTop: 5, gap: 3 }}>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          columnGap: 10,
          rowGap: compact ? 5 : 3,
        }}
      >
        {parts.map(({ name, state }) => (
          <View
            key={name}
            accessibilityLabel={`${name}: ${WORD[state]}`}
            style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
          >
            <Mark state={state} box={compact ? 13 : 11} theme={theme} />
            <Text
              style={{
                color:
                  state === "failed"
                    ? failedInk(theme)
                    : state === "working"
                      ? colors.foreground
                      : colors.foregroundMuted,
                fontSize,
                lineHeight: 15,
                fontWeight: state === "failed" ? "700" : "400",
              }}
            >
              {name}
            </Text>
          </View>
        ))}
      </View>
      {reasons.map(({ name, now = "" }) => (
        <Text
          key={name}
          numberOfLines={2}
          style={{ color: failedInk(theme), fontSize, lineHeight: 15 }}
        >
          {failed.length > 1 ? `${name}: ` : ""}
          {unmarked(now)}
        </Text>
      ))}
    </View>
  );
}

interface Cell {
  key: string;
  color: string;
  label?: string;
  /** How much of the bar it takes, against the others. */
  flex?: number;
}

/** A bar in cells, side by side. */
export function Cells({
  cells,
  height,
  gap,
}: {
  cells: readonly Cell[];
  height: number;
  gap: number;
}) {
  return (
    <View style={{ flexDirection: "row", gap }}>
      {cells.map(({ key, color, label, flex = 1 }) => (
        <View
          key={key}
          accessibilityLabel={label}
          style={{ flex, minWidth: 2, height, borderRadius: height / 2, backgroundColor: color }}
        />
      ))}
    </View>
  );
}

/** One cell for each part, in its state's colour. */
export function PartBar({ parts, theme }: { parts: readonly Part[]; theme: Theme }) {
  return (
    <Cells
      height={6}
      gap={3}
      cells={parts.map(({ name, state }) => ({
        key: name,
        label: `${name}: ${WORD[state]}`,
        color:
          state === "waiting" || state === "skipped"
            ? thin(theme.colors.foreground, 0.12)
            : dotColor(theme, STATE[state]),
      }))}
    />
  );
}

/** The lines of a log that are in sight at first: the error is at its end. */
const LAST = 6;

function Log({ text, theme }: { text: string; theme: Theme }) {
  const [all, setAll] = useState(false);
  const lines = text.split("\n");
  const look = type(theme);
  return (
    <Smooth>
      {lines.length > LAST ? (
        <Fold
          open={all}
          press={() => setAll(!all)}
          words={all ? "Show the end" : `${lines.length - LAST} lines before`}
          theme={theme}
        />
      ) : null}
      <Text selectable style={{ ...look.fact, color: theme.colors.foreground, paddingTop: 4 }}>
        {(all ? lines : lines.slice(-LAST)).join("\n")}
      </Text>
    </Smooth>
  );
}

const LEAST = 250;
const GAP = 10;

/** The parts side by side: which are out, which run and for how long, and which failed and why. */
export function PartBoard({
  parts,
  now,
  theme,
  workspaceId,
  navigation,
}: Pick<PluginAgentPanelProps, "workspaceId" | "navigation" | "theme"> & {
  parts: readonly Part[];
  now: number;
}) {
  const { colors } = theme;
  const look = type(theme);
  // Two side by side in a wide pane, and one below the other in a narrow one or on a phone.
  const [width, setWidth] = useState(0);
  const each = width >= 2 * LEAST + GAP ? Math.floor((width - GAP) / 2) : width;
  return (
    <View
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{ flexDirection: "row", flexWrap: "wrap", gap: GAP, opacity: width ? 1 : 0 }}
    >
      {parts.map(({ name, state, now: step, link: said, from, to, log }) => {
        const link = said && isAddress(said) ? said : null;
        const failed = state === "failed";
        const still = state === "waiting" || state === "skipped";
        return (
          <Pressable
            key={name}
            disabled={!link}
            accessibilityRole={link ? "link" : undefined}
            accessibilityLabel={`${name}: ${WORD[state]}${step ? `, ${step}` : ""}`}
            onPress={() => link && openAddress(link, { navigation, workspaceId })}
            style={({ hovered }: Press) => ({
              // The lines of a log need the room of two.
              width: log ? width : each,
              flexDirection: "row",
              gap: 10,
              padding: 12,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: failed ? thin(dotColor(theme, "failed"), 0.5) : colors.border,
              backgroundColor: failed
                ? thin(dotColor(theme, "failed"), 0.08)
                : link && hovered
                  ? colors.surface2
                  : still
                    ? "transparent"
                    : colors.surface1,
            })}
          >
            <Mark state={state} box={22} theme={theme} />
            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text
                  numberOfLines={1}
                  style={{
                    ...look.h3,
                    flex: 1,
                    ...(still ? { color: colors.foregroundMuted } : {}),
                  }}
                >
                  {name}
                </Text>
                {from ? (
                  <Text style={look.fact}>{lasted(from, to ? Date.parse(to) : now)}</Text>
                ) : null}
                {link ? (
                  <Icon name="ExternalLink" size={13} color={colors.foregroundMuted} />
                ) : null}
              </View>
              <Text
                style={{
                  ...look.quiet,
                  lineHeight: 19,
                  ...(failed ? { color: colors.foreground } : {}),
                }}
              >
                <Marks text={step ?? WORD[state]} theme={theme} />
              </Text>
              {log ? <Log text={log} theme={theme} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
