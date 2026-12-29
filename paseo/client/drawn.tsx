import { useWorkspaceLayout } from "@getpaseo/plugin/client";
import { Icon, Markdown } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";
import {
  barsOf,
  changeOf,
  type Chart,
  type Measure,
  tableOf,
  type Value,
} from "../shared/numbers.ts";
import { IS_PICTURE } from "../shared/pictures.ts";
import type { Part, Shown } from "../shared/reply.ts";
import { blocks, isTable } from "./blocks.ts";
import { Diff } from "./diff.tsx";
import { Heading } from "./heading.tsx";
import { accentInk, MONO, type Press, type Theme, thin, type } from "./look.ts";
import { Marks } from "./marks.tsx";
import { isAddress } from "./named.ts";
import { type Asked, AskIn } from "./pick.tsx";
import { Shots } from "./shots.tsx";
import { Table } from "./table.tsx";
import { RunButton } from "./terminal.tsx";

interface Props {
  agentId: string;
  workspaceId: string;
  theme: Theme;
  compact: boolean;
}

/** A block of a message, drawn where the agent wrote it: see `shared/reply.ts`. */
export function Drawn({
  part,
  asked,
  version,
  ...props
}: Props & {
  part: Part;
  /** Of a question: which one of its message it is. */
  asked: Asked;
  /** New when the message is, and empty while it is still written. */
  version: string;
}) {
  const { theme, compact } = props;
  if (part.is === "ask") return <AskIn ask={part.of} asked={asked} {...props} />;
  if (part.is === "show") return <Show all={part.of} version={version} {...props} />;
  if (part.is === "run") return <Run {...part.of} off={!version} {...props} />;
  if (part.is === "measure") return <Measures all={part.of} theme={theme} />;
  if (part.is === "chart") return <Bars chart={part.of} theme={theme} compact={compact} />;
  if (part.is === "changed") return <Diff change={part.of} theme={theme} />;
  if (part.is === "missing") return <Missing all={part.of} theme={theme} />;
  return <Words text={part.of} theme={theme} />;
}

/** What cannot be drawn is there as it was written. */
function Words({ text, theme }: { text: string; theme: Theme }) {
  return blocks(text).map((one, index) => (
    <View key={index} style={{ paddingTop: one.gap }}>
      {isTable(one.text) ? (
        <Table text={one.text} theme={theme} />
      ) : (
        <Markdown>{one.text}</Markdown>
      )}
    </View>
  ));
}

function Show({ all, version, ...props }: Props & { all: readonly Shown[]; version: string }) {
  const isPicture = ({ path }: Shown) => IS_PICTURE.test(path) && !isAddress(path);
  const pictures = all.filter(isPicture);
  const { workspaceId, theme, compact, agentId } = props;
  return (
    <View style={{ gap: 12 }}>
      {pictures.length ? (
        <Shots pictures={pictures} version={version} {...{ agentId, theme, compact }} />
      ) : null}
      {all
        .filter((one) => !isPicture(one))
        .map((one, index) =>
          isAddress(one.path) ? (
            <Markdown key={index}>{`[${one.title || one.path}](${one.path})`}</Markdown>
          ) : (
            <Opens key={index} one={one} {...{ workspaceId, theme, compact }} />
          ),
        )}
    </View>
  );
}

/** A file that this app cannot draw, such as a live story: a press opens it beside the chat. */
function Opens({
  one: { path, state, title },
  workspaceId,
  theme,
  compact,
}: Omit<Props, "agentId"> & { one: Shown }) {
  const layout = useWorkspaceLayout(workspaceId);
  const look = type(theme);
  const name = path.split(/[\\/]/).at(-1) ?? path;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${title || name}`}
      onPress={() =>
        void layout.open(
          { panelId: "paseo/file", params: { path } },
          { placement: { type: "beside" } },
        )
      }
      style={({ hovered }: Press) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        minHeight: compact ? 48 : 40,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 9,
        borderWidth: 1,
        borderColor: hovered ? accentInk(theme) : theme.colors.border,
      })}
    >
      <Icon name="FileText" size={15} color={accentInk(theme)} />
      <View style={{ flex: 1 }}>
        {title ? <Text style={look.h3}>{title}</Text> : null}
        <Text numberOfLines={1} style={look.fact}>
          {state ? `${name} · ${state}` : name}
        </Text>
      </View>
    </Pressable>
  );
}

function Run({
  says,
  command,
  off,
  ...props
}: Props & { says: string; command: string; off: boolean }) {
  const { workspaceId, theme, compact } = props;
  // Longer than any fence that the command has itself.
  const fence = "`".repeat(
    Math.max(3, ...(command.match(/`+/g) ?? []).map((one) => one.length + 1)),
  );
  return (
    <View style={{ gap: 8 }}>
      <Markdown>{`${fence}sh\n${command}\n${fence}`}</Markdown>
      {off ? null : (
        <RunButton
          strong
          language="bash"
          script={command}
          {...(says ? { label: says } : {})}
          {...{ workspaceId, theme, compact }}
        />
      )}
    </View>
  );
}

function Missing({ all, theme }: { all: readonly string[]; theme: Theme }) {
  return (
    <View style={{ gap: 10 }}>
      <Heading icon="TriangleAlert" title="Missing or not tested" theme={theme} />
      {all.map((text, index) => (
        <View key={index} style={{ flexDirection: "row", gap: 10 }}>
          <View
            style={{
              width: 3,
              borderRadius: 2,
              backgroundColor: thin(theme.colors.foreground, 0.35),
            }}
          />
          <View style={{ flex: 1 }}>
            <Markdown>{text}</Markdown>
          </View>
        </View>
      ))}
    </View>
  );
}

/** Each number before and after: two bars on one scale, or the words of what cannot be compared. */
function Measures({ all, theme }: { all: readonly Measure[]; theme: Theme }) {
  const look = type(theme);
  return (
    <View style={{ gap: 14 }}>
      {all.map((one, index) => {
        const bars = barsOf(one);
        return (
          <View key={index} style={{ gap: 5 }}>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
              <Text style={{ ...look.h3, flexShrink: 1 }}>
                <Marks text={one.name} theme={theme} />
              </Text>
              <Text style={look.fact}>{changeOf(one)}</Text>
            </View>
            {bars ? (
              <>
                <Bar name="Before" part={bars.before} value={one.before} theme={theme} />
                <Bar name="Now" strong part={bars.after} value={one.after} theme={theme} />
              </>
            ) : (
              <Text selectable style={look.quiet}>
                {`${one.before.said} → `}
                <Text style={{ color: theme.colors.foreground, fontWeight: "600" }}>
                  {one.after.said}
                </Text>
              </Text>
            )}
          </View>
        );
      })}
    </View>
  );
}

/** Numbers side by side, on one scale. Several for each name are read in a table. */
function Bars({ chart, theme, compact }: { chart: Chart; theme: Theme; compact: boolean }) {
  const { title, series, rows } = chart;
  const values = rows.map((row) => row.values[0] ?? null);
  const numbers = values.map((one) => one?.number ?? 0);
  const most = Math.max(...numbers);
  const isTold = rows.every((row) => row.values.length === 1) && Math.min(...numbers) >= 0 && most;
  const said = (value: Value | null) => value?.said ?? "–";
  return (
    <View style={{ gap: 10 }}>
      {title ? (
        <Text style={type(theme).h3}>
          <Marks text={title} theme={theme} />
        </Text>
      ) : null}
      {isTold ? (
        <View style={{ gap: 7 }}>
          {rows.map((row, index) => (
            <Bar
              key={index}
              name={row.name}
              room={compact ? 110 : 150}
              part={values[index] ? numbers[index]! / most : null}
              value={values[index] ?? null}
              strong={row.marked}
              theme={theme}
            />
          ))}
        </View>
      ) : (
        <Table
          text={tableOf("", [
            ["", ...(series.length ? series : rows[0]!.values.map(() => ""))],
            ...rows.map(({ name, values, marked }) => [
              marked ? `**${name}**` : name,
              ...values.map(said),
            ]),
          ])}
          theme={theme}
        />
      )}
    </View>
  );
}

function Bar({
  name,
  part,
  value,
  room = 44,
  strong = false,
  theme,
}: {
  name: string;
  /** Of the longest one. Null when there is no number. */
  part: number | null;
  value: Value | null;
  /** The width of the names. */
  room?: number;
  strong?: boolean;
  theme: Theme;
}) {
  const look = type(theme);
  const main = strong ? { color: theme.colors.foreground, fontWeight: "600" as const } : {};
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <Text numberOfLines={2} style={{ ...look.meta, width: room, ...main }}>
        <Marks text={name} theme={theme} />
      </Text>
      <View style={{ flex: 1 }}>
        {part === null ? null : (
          <View
            style={{
              width: `${Math.max(part * 100, 0.6)}%`,
              height: strong ? 12 : 8,
              borderRadius: 3,
              backgroundColor: strong ? accentInk(theme) : thin(theme.colors.foreground, 0.28),
            }}
          />
        )}
      </View>
      <Text style={{ ...look.fact, minWidth: 72, textAlign: "right", fontFamily: MONO, ...main }}>
        {value?.said ?? "–"}
      </Text>
    </View>
  );
}
