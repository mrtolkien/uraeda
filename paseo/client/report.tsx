import { useRpc } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import type { Kind } from "../shared/progress.ts";
import { readReport, readReportFile, type Report } from "../shared/report.ts";
import { Heading } from "./heading.tsx";
import { accentInk, dotColor, inkColor, type Press, type Theme, thin, type } from "./look.ts";
import { shapeOf } from "./picture.ts";
import { Smooth } from "./smooth.tsx";
import { playsVideo, Video } from "./web.ts";

const TITLES: Partial<Record<Kind, { icon: string; title: string }>> = {
  feedback: { icon: "MessageSquareQuote", title: "What they reported" },
  fix: { icon: "Eye", title: "What you saw" },
  change: { icon: "MessageSquareQuote", title: "What you asked" },
  question: { icon: "MessageSquareQuote", title: "What you asked" },
};

interface Props {
  agentId: string;
  theme: Theme;
  compact: boolean;
}

function useReport(agentId: string, source: string) {
  const read = useRpc(readReport);
  return useQuery({
    queryKey: ["report", agentId, source],
    queryFn: () => read({ agentId }),
    staleTime: Infinity,
  }).data;
}

/** What started the session: the words, where they were written, and the pictures. */
export function ReportPart({ kind, source, ...props }: Props & { kind: Kind; source: string }) {
  const { agentId, theme, compact } = props;
  const [large, setLarge] = useState(false);
  const data = useReport(agentId, source);
  const head = TITLES[kind];
  if (!head || !data) return null;
  const { words, facts, pictures, videos } = data;
  const look = type(theme);
  const beside = pictures.length > 0 && !compact && !large;
  return (
    <View style={{ gap: 14 }}>
      <Heading icon={head.icon} title={head.title} theme={theme} />
      <Smooth>
        <View style={{ flexDirection: beside ? "row" : "column", gap: beside ? 20 : 16 }}>
          <View style={{ flex: beside ? 1 : undefined, minWidth: 0, gap: 16 }}>
            <Words text={words} theme={theme} />
            {facts.length ? (
              <View style={{ gap: 3 }}>
                {facts.map(({ name, value }) => (
                  <View key={name} style={{ flexDirection: "row", gap: 10 }}>
                    <Text style={{ ...look.meta, width: 64, lineHeight: 18 }}>{name}</Text>
                    <Text
                      selectable
                      style={{
                        ...look.fact,
                        flex: 1,
                        lineHeight: 18,
                        color: theme.colors.foreground,
                      }}
                    >
                      {value}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
          {pictures.map((name) => (
            <Picture
              key={name}
              {...props}
              name={name}
              large={large}
              press={() => setLarge(!large)}
            />
          ))}
          {videos.map((name) => (
            <Film key={name} {...props} name={name} />
          ))}
        </View>
      </Smooth>
    </View>
  );
}

const LONG = 420;

/** The person's own words, never shortened without a way to read the rest. */
function Words({ text, theme }: { text: string; theme: Theme }) {
  const [open, setOpen] = useState(false);
  const look = type(theme);
  const long = text.length > LONG;
  return (
    <View
      style={{ borderLeftWidth: 3, borderLeftColor: accentInk(theme), paddingLeft: 14, gap: 6 }}
    >
      <Text selectable style={{ ...look.body, fontSize: look.h3.fontSize, lineHeight: 24 }}>
        {long && !open ? `${text.slice(0, LONG).replace(/\s+\S*$/, "")} …` : text}
      </Text>
      {long ? (
        <Pressable accessibilityRole="button" aria-expanded={open} onPress={() => setOpen(!open)}>
          <Text style={{ ...look.meta, color: accentInk(theme) }}>
            {open ? "Show less" : "Show all"}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function useFile(agentId: string, name: string, on = true) {
  const read = useRpc(readReportFile);
  return useQuery({
    queryKey: ["report-file", agentId, name],
    queryFn: () => read({ agentId, name }),
    staleTime: Infinity,
    enabled: on,
  }).data;
}

/** Small beside the words. A press shows it in the full width of the overview. */
function Picture({
  agentId,
  name,
  theme,
  compact,
  large,
  press,
}: Props & { name: string; large: boolean; press(): void }) {
  const uri = useFile(agentId, name);
  const [ratio, setRatio] = useState<number | null>(null);
  if (!uri) return null;
  const tall = (ratio ?? 1) < 1;
  // A tall picture of a phone at full width would fill two screens.
  const width = large ? (tall ? 390 : "100%") : compact ? (tall ? 200 : "100%") : tall ? 190 : 300;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={large ? "Show the picture smaller" : "Show the picture larger"}
      onPress={press}
      style={({ hovered }: Press) => ({
        width,
        maxWidth: "100%",
        alignSelf: "flex-start",
        borderRadius: 10,
        borderWidth: 1,
        borderColor: hovered ? accentInk(theme) : theme.colors.border,
        overflow: "hidden",
        opacity: ratio === null ? 0 : 1,
      })}
    >
      <Image
        accessibilityLabel="The picture of the report"
        source={{ uri }}
        resizeMode="cover"
        onLoad={(event) => shapeOf(event, uri, setRatio)}
        style={{ width: "100%", aspectRatio: ratio ?? 1 }}
      />
    </Pressable>
  );
}

function Film({ agentId, name, theme }: Props & { name: string }) {
  const uri = useFile(agentId, name, playsVideo);
  const look = type(theme);
  if (!playsVideo) {
    return <Text style={look.quiet}>{`${name}: a video plays on the desk only.`}</Text>;
  }
  return uri ? <Video uri={uri} border={theme.colors.border} /> : null;
}

type Moment = Report["minute"][number];
/** What the app did by itself: shown on demand, since the user's own acts tell the story. */
const QUIET = new Set(["moved", "gone", "resized", "appeared", "changed"]);
const isError = ({ what, more }: Moment) => what === "error" || /^(ERROR|FATAL)\b/.test(more);
const isQuiet = (moment: Moment) =>
  QUIET.has(moment.what) || (moment.what === "log" && !isError(moment));
/** The start and the end of one press are one act. */
const isAgain = (moment: Moment, last: Moment | undefined) =>
  last?.what === moment.what && moment.what === "press" && last.before - moment.before < 0.4;
/** `phase="end" name="Done" x=10` is for a machine: only the name is for the user. */
const said = (more: string) =>
  more
    .replace(/\b(?:phase="\w+"|\w+=-?[\d.]+)\s*/g, "")
    .replace(/\b\w+=("(?:[^"\\]|\\.)*"|\S+)/g, "$1")
    .replaceAll('"', "");

const ACTS = 12;
const WORDS: Record<string, string> = { press: "Pressed", panes: "Opened", life: "App" };

/** The last seconds before the report, as a strip and as a list. */
export function MinutePart({
  agentId,
  source,
  theme,
}: {
  agentId: string;
  source: string;
  theme: Theme;
}) {
  const minute = useReport(agentId, source)?.minute;
  return minute?.length ? <Minute minute={minute} theme={theme} /> : null;
}

function Minute({ minute, theme }: { minute: Report["minute"]; theme: Theme }) {
  const [all, setAll] = useState(false);
  const { colors } = theme;
  const look = type(theme);
  const acts = minute.filter(
    (moment, index) => !isQuiet(moment) && !isAgain(moment, minute[index - 1]),
  );
  // The end is what the report is about.
  const shown = all ? minute : acts.slice(-ACTS);
  const long = Math.max(10, Math.ceil((minute[0]?.before ?? 60) / 10) * 10);
  const left = (before: number) => `${(1 - before / long) * 100}%` as const;
  return (
    <View style={{ gap: 8 }}>
      <Heading icon="History" title={`The last ${long} seconds`} theme={theme} />
      <View style={{ height: 22 }}>
        <View
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 10,
            height: 2,
            borderRadius: 1,
            backgroundColor: thin(colors.foreground, 0.12),
          }}
        />
        {acts.map((moment, index) => (
          <View
            key={index}
            style={{
              position: "absolute",
              left: left(moment.before),
              marginLeft: -4,
              top: 7,
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: isError(moment) ? dotColor(theme, "failed") : colors.foregroundMuted,
            }}
          />
        ))}
      </View>
      <Smooth>
        {shown.map((moment, index) => {
          const error = isError(moment);
          const quiet = isQuiet(moment);
          return (
            <View key={index} style={{ flexDirection: "row", gap: 10, paddingVertical: 2 }}>
              <Text style={{ ...look.fact, width: 62, textAlign: "right", lineHeight: 20 }}>
                {`−${moment.before.toFixed(1)} s`}
              </Text>
              <Text style={{ ...look.quiet, flex: 1, lineHeight: 20 }}>
                <Text
                  style={{
                    color: error
                      ? inkColor(theme, "failed")
                      : quiet
                        ? colors.foregroundMuted
                        : colors.foreground,
                    fontWeight: quiet ? "400" : "600",
                  }}
                >
                  {error && moment.what === "log" ? "Error" : (WORDS[moment.what] ?? moment.what)}
                </Text>
                {`  ${said(moment.more).replace(/^(ERROR|FATAL) /, "")}`}
              </Text>
            </View>
          );
        })}
      </Smooth>
      {minute.length > Math.min(acts.length, ACTS) ? (
        <Pressable
          accessibilityRole="button"
          aria-expanded={all}
          onPress={() => setAll(!all)}
          style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 28 }}
        >
          <Icon
            name={all ? "ChevronDown" : "ChevronRight"}
            size={13}
            color={colors.foregroundMuted}
          />
          <Text style={look.meta}>
            {all ? "Only what the person did" : `All ${minute.length} lines, with the app's log`}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
