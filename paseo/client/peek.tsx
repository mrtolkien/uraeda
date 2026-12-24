import { useRpc } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { Text, View } from "react-native";
import { peekFile, peekPull } from "../shared/reading.ts";
import { accentInk, inkColor, MONO, size, type Theme, thin, type } from "./look.ts";
import type { State } from "./state.ts";
import type { Named } from "./web.ts";

const FILE = /^((?:[\w@.~-]+\/)*[\w@.-]+\.[a-z]\w{0,7})(?::(\d+))?(?:[:-]\d+)?$/i;
const PULL = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/(?:pull|issues)\/\d+$/;

/** Something that a look can say more about: a file of the session's folder, or a pull request. */
export const canPeek = (text: string) => FILE.test(text) || PULL.test(text);

const WIDTH = 460;

/** Rests on the word that the pointer is on: the first lines of a file, or a pull request's state. */
export function Peek({
  named,
  agentId,
  room,
  theme,
}: {
  named: Named;
  agentId: string;
  /** The width of the text that it is placed in. */
  room: number;
  theme: Theme;
}) {
  const file = useRpc(peekFile);
  const pull = useRpc(peekPull);
  const [, path, line] = FILE.exec(named.text) ?? [];
  const { data } = useQuery({
    queryKey: ["peek", agentId, named.text],
    queryFn: async () =>
      path
        ? { file: await file({ agentId, path, ...(line ? { line: Number(line) } : {}) }) }
        : { pull: await pull({ agentId, url: named.text }) },
    staleTime: 30_000,
  });
  const { colors } = theme;
  const width = Math.min(WIDTH, room);
  const look = type(theme);
  if (!data || !("file" in data ? data.file : data.pull)) return null;
  return (
    <View
      style={{
        position: "absolute",
        left: Math.max(0, Math.min(named.left, room - width)),
        ...named.at,
        width,
        zIndex: 10,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface1,
        boxShadow: "0 8px 24px rgba(0, 0, 0, 0.28)",
        overflow: "hidden",
      }}
    >
      {"file" in data && data.file ? (
        <Lines file={data.file} at={Number(line)} theme={theme} />
      ) : null}
      {"pull" in data && data.pull ? (
        <View style={{ padding: 12, gap: 4 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Icon
              name="GitPullRequest"
              size={14}
              color={inkColor(theme, stateOf(data.pull.state))}
            />
            <Text style={{ ...look.meta, color: inkColor(theme, stateOf(data.pull.state)) }}>
              {data.pull.state.charAt(0) + data.pull.state.slice(1).toLowerCase()}
            </Text>
            <Text style={{ ...look.fact, flex: 1 }}>#{data.pull.number}</Text>
            {data.pull.additions === null ? null : (
              <Text style={look.fact}>
                <Text style={{ color: inkColor(theme, "ready") }}>+{data.pull.additions}</Text>{" "}
                <Text style={{ color: inkColor(theme, "failed") }}>−{data.pull.deletions}</Text>
              </Text>
            )}
          </View>
          <Text style={look.h3}>{data.pull.title}</Text>
        </View>
      ) : null}
    </View>
  );
}

const stateOf = (state: string): State =>
  state === "OPEN"
    ? "ready"
    : state === "CLOSED"
      ? "failed"
      : state === "MERGED"
        ? "working"
        : "quiet";

/** The page drops the spaces that start a line. */
const indented = (line: string) =>
  line.replace(/^\s+/, (start) => start.replaceAll("\t", "    ").replaceAll(" ", "\u00a0")) || " ";

function Lines({
  file,
  at,
  theme,
}: {
  /** The line that the word names, if it names one. */
  at: number;
  file: { path: string; first: number; total: number; lines: string[] };
  theme: Theme;
}) {
  const { colors } = theme;
  const look = type(theme);
  const code = { fontFamily: MONO, fontSize: size(theme).small, lineHeight: 18 };
  return (
    <>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 7,
          paddingHorizontal: 12,
          paddingVertical: 8,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        }}
      >
        <Icon name="FileCode" size={14} color={accentInk(theme)} />
        <Text numberOfLines={1} style={{ ...look.fact, flex: 1, color: colors.foreground }}>
          {file.path}
        </Text>
        <Text style={look.fact}>{`${file.total} lines`}</Text>
      </View>
      <View style={{ paddingVertical: 8 }}>
        {file.lines.map((line, index) => (
          <View
            key={index}
            style={{
              flexDirection: "row",
              paddingRight: 12,
              backgroundColor:
                file.first + index === at ? thin(accentInk(theme), 0.16) : "transparent",
            }}
          >
            <Text style={{ ...code, width: 40, textAlign: "right", color: colors.foregroundMuted }}>
              {file.first + index}
            </Text>
            <Text
              numberOfLines={1}
              style={{ ...code, flex: 1, paddingLeft: 12, color: colors.foreground }}
            >
              {indented(line)}
            </Text>
          </View>
        ))}
      </View>
    </>
  );
}
