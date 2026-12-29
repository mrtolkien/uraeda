import { useAgent } from "@getpaseo/plugin/client";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { readTurn, type Turn } from "../shared/turn.ts";
import { plainLines } from "./blocks.ts";
import { type Press, type Theme, type } from "./look.ts";
import { Smooth } from "./smooth.tsx";
import { bringInView, CHAT, followsPage, page, type PageNode, rowOf, scrollUp } from "./web.ts";
import { holdUnder } from "./web-place.ts";

interface Props {
  /** Paseo's name of the reply that it stands over. */
  id: string;
  agentId: string;
  theme: Theme;
}

/**
 * What was said after an answer, over its first line, where the chat opens. A phone's app opens a
 * chat at its end, where all of that stands, and has no way to keep the text in place under a line
 * that comes: it has none.
 */
export const Since = (props: Props) => (followsPage ? <OnPage {...props} /> : null);

function OnPage({ id, agentId, theme }: Props) {
  const answer = useAgent(agentId, ({ metadata }) => {
    const turn = readTurn(metadata);
    return turn?.reply === id ? turn : null;
  });
  // It stays once the next answer is there, to close without a jump.
  const [was, setWas] = useState(false);
  if (answer && !was) setWas(true);
  return was ? <Line since={answer?.since} theme={theme} /> : null;
}

function Line({ since, theme }: { since: Turn["since"]; theme: Theme }) {
  const view = useRef<View>(null);
  useEffect(() => holdUnder(view.current), []);
  const look = type(theme);
  const { foreground, foregroundMuted } = theme.colors;
  const go = () => {
    const chat = (view.current as unknown as PageNode | null)?.closest(CHAT);
    if (!page || !chat || !since) return;
    const row = rowOf(chat, since.first);
    // A long chat draws only what is near: they are at its end.
    if (!bringInView(row)) scrollUp(chat, chat.scrollTop - chat.scrollHeight, page);
  };
  return (
    <View ref={view}>
      <Smooth>
        {since ? (
          <Pressable
            accessibilityRole="button"
            onPress={go}
            style={({ hovered }: Press) => ({
              borderLeftWidth: 2,
              borderLeftColor: hovered ? foreground : foregroundMuted,
              paddingLeft: 12,
              marginBottom: 18,
            })}
          >
            <Text style={look.h3}>
              {since.count === 1 ? "1 small update since" : `${since.count} small updates since`}
            </Text>
            <Text style={look.quiet}>{plainLines(since.text)}</Text>
          </Pressable>
        ) : null}
      </Smooth>
    </View>
  );
}
