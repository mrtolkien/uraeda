import type { PluginChatFooterItemProps, TerminalRef } from "@getpaseo/plugin/client";
import { useTerminal, useTerminals } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useRef, useState } from "react";
import { Text, View } from "react-native";
import { Button } from "./controls.tsx";
import { type Theme, type } from "./look.ts";
import type { Running } from "./running.ts";
import { type Asked, useAsked } from "./settle.ts";
import { Sheet } from "./sheet.tsx";
import { onScreen } from "./web.ts";

const TITLES = {
  stop: "Stop what still runs?",
  stays: "Some of it still runs",
  unread: "Settle without a check?",
};

function wordsOf({ about, titles, running }: Asked) {
  const what = titles.length === 1 ? `“${titles[0]}”` : `these ${titles.length} sessions`;
  const it = running.length === 1 ? "this" : `these ${running.length}`;
  return {
    stop: `Settling ${what} stops ${it}:`,
    stays: `Paseo could not stop ${it}. You can still settle ${what}, and stop ${running.length === 1 ? "it" : "them"} yourself:`,
    unread: `Paseo did not say what ${what} left running. If you settle now, that goes on.`,
  }[about];
}

/** The question before a session that left something running is settled. */
export function StopFirst({
  theme,
  compact,
  first = false,
}: {
  theme: Theme;
  compact: boolean;
  /** It is the one that asks whenever it is on screen: the sidebar, before a chat. */
  first?: boolean;
}) {
  const view = useRef<View>(null);
  const [place] = useState(() => ({ first, isShown: () => onScreen(view.current) }));
  const asked = useAsked(place);
  return (
    <>
      <View ref={view} />
      <Sheet
        title={TITLES[asked?.about ?? "stop"]}
        open={asked !== null}
        close={() => asked?.answer(false)}
      >
        {asked ? (
          <Question key={asked.about} asked={asked} theme={theme} compact={compact} />
        ) : null}
      </Sheet>
    </>
  );
}

function Question({ asked, theme, compact }: { asked: Asked; theme: Theme; compact: boolean }) {
  const { about, running, stops, answer } = asked;
  const yes = about === "stop" ? "Stop and settle" : "Settle anyway";
  return (
    <>
      <Text style={type(theme).body}>{wordsOf(asked)}</Text>
      {running.map((one) => (
        <Line key={`${one.owner} ${one.id}`} one={one} theme={theme} />
      ))}
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "flex-end",
          gap: 8,
          paddingTop: 4,
        }}
      >
        <Button
          label="Cancel"
          tall={compact}
          theme={theme}
          off={stops}
          onPress={() => answer(false)}
        />
        <Button
          label={stops && about === "stop" ? "Stopping…" : yes}
          strong
          first
          tall={compact}
          theme={theme}
          off={stops}
          onPress={() => answer(true)}
        />
      </View>
    </>
  );
}

/** What it is, and under it the command itself. */
function Line({ one, theme }: { one: Running; theme: Theme }) {
  const [terminal] = useTerminals({ where: ({ ref }) => ref.id === one.id });
  const look = type(theme);
  const { name, command, kind } = one;
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      <View style={{ paddingTop: 3 }}>
        <Icon
          name={kind === "terminal" ? "SquareTerminal" : "Play"}
          size={15}
          color={theme.colors.foregroundMuted}
        />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={2} style={look.h3}>
          {terminal ? <TabName terminal={terminal} name={name} /> : name}
        </Text>
        {command ? (
          <Text numberOfLines={2} style={look.fact}>
            {command}
          </Text>
        ) : kind === "terminal" ? (
          <Text style={look.meta}>Terminal</Text>
        ) : null}
      </View>
    </View>
  );
}

/** The name that the program of a terminal gave it, as on its tab. */
const TabName = ({ terminal, name }: { terminal: TerminalRef; name: string }) =>
  useTerminal(terminal, ({ title }) => title) || name;

/** The same question at the end of a chat, for a sidebar that is hidden. It draws nothing until then. */
export const StopFirstInChat = ({ theme, layout }: PluginChatFooterItemProps) => (
  <StopFirst theme={theme} compact={layout.compact} />
);
