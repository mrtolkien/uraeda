import type { PluginChatFooterItemProps, PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { useAgent } from "@getpaseo/plugin/client";
import { type ReactNode, useMemo } from "react";
import { Text, View } from "react-native";
import type { z } from "zod";
import { nameOf } from "../shared/comment.ts";
import {
  barsOf,
  type finalInput,
  finalOf,
  type FinalReply,
  isIn,
  readReplies,
  REPLIES,
  rowShows,
} from "../shared/final.ts";
import type { Question } from "../shared/inbox.ts";
import { readTurn } from "../shared/turn.ts";
import { DecisionCard, useDecisions } from "./decisions.tsx";
import { Diff } from "./diff.tsx";
import { Heading } from "./heading.tsx";
import { type Entry, useInbox } from "./inbox.ts";
import { accentInk, MONO, steady, type Theme, thin, type } from "./look.ts";
import { Marks } from "./marks.tsx";
import { PutAway } from "./messages.tsx";
import { NeedsYou } from "./pick.tsx";
import { Paragraphs, Reply, type replySchema } from "./reply.tsx";
import { SentAfter } from "./sent.tsx";
import { Shots } from "./shots.tsx";

interface Props {
  agentId: string;
  theme: Theme;
  compact: boolean;
}

function useReplies(agentId: string): FinalReply[] {
  const stored = useAgent(agentId, (agent) => agent.metadata[REPLIES]);
  return useMemo(() => readReplies({ [REPLIES]: stored }), [stored]);
}

/** A reply of the chat: the one that the agent drew with its tool, once it says its headline, or its words. */
export function AnyReply(props: PluginTimelineItemProps<z.output<typeof replySchema>>) {
  const { item, agentId, layout, timestamp } = props;
  const { text, phase, id } = item.data;
  const theme = steady(props.theme);
  const replies = useReplies(agentId);
  const own = { agentId, theme, compact: layout.compact };
  const at = new Date(timestamp).getTime();
  const found = finalOf(replies, text, { at, whole: phase === "complete" });
  if (!found) {
    // The turn ended with other words than the headline: what the tool drew stands under them.
    const under = replies.findLast(({ after }) => after === nameOf(id, text));
    return (
      <>
        <Reply {...props} />
        {under ? (
          <View style={{ paddingTop: 16 }}>
            <FinalCard final={under} {...own} />
          </View>
        ) : null}
      </>
    );
  }
  return (
    <>
      <FinalCard final={found.final} {...own} />
      {found.rest ? <Paragraphs id={id} text={found.rest} ready {...own} /> : null}
      <SentAfter reply={nameOf(id, text)} agentId={agentId} theme={theme} />
    </>
  );
}

const useTurnStart = (agentId: string) =>
  useAgent(agentId, ({ metadata }) => readTurn(metadata)?.from) ?? undefined;

/** At the end of the chat when the last turn said nothing after the tool: what it drew is never lost. */
export function LooseReply({ agentId, theme, layout }: PluginChatFooterItemProps) {
  const from = useTurnStart(agentId);
  const final = useReplies(agentId).findLast(
    ({ loose, after, at }) => loose && !after && isIn(from, at),
  );
  if (!final) return null;
  return (
    <View style={{ paddingTop: 16, paddingHorizontal: 8 }}>
      <FinalCard final={final} agentId={agentId} theme={steady(theme)} compact={layout.compact} />
    </View>
  );
}

/** Where the tool was called: see `rowShows`. */
export function FinalRow({
  item,
  agentId,
  theme,
  layout,
  timestamp,
}: PluginTimelineItemProps<z.output<typeof finalInput>>) {
  const { questions = [], ...said } = item.data;
  const { inbox } = useInbox(agentId);
  const from = useTurnStart(agentId);
  const at = new Date(timestamp).getTime();
  if (!rowShows(useReplies(agentId), said.headline, at, from)) return null;
  const own = questions.map(({ question }) => question);
  return (
    <FinalCard
      final={{ ...said, id: "", at: new Date(timestamp).toISOString() }}
      asked={inbox.filter(isAsked).filter((one) => own.includes(one.item.question))}
      agentId={agentId}
      theme={steady(theme)}
      compact={layout.compact}
    />
  );
}

const isAsked = (entry: Entry): entry is Entry & { item: Question } =>
  entry.item.kind === "question";

/** Where it stands, what needs the human, what it looks like, what came out, and what is missing. */
function FinalCard({
  final,
  asked: own,
  ...props
}: Props & { final: FinalReply; asked?: readonly (Entry & { item: Question })[] }) {
  const { agentId, theme } = props;
  const { headline, lead, pictures, measures, result, changes, missing } = final;
  const { inbox } = useInbox(agentId);
  const asked = own ?? inbox.filter(isAsked).filter(({ item }) => item.reply === final.id);
  const look = type(theme);
  const words = { ...props, ready: true, id: final.id };
  return (
    <View style={{ gap: 22, paddingVertical: 4 }}>
      <View style={{ gap: 6 }}>
        <Text selectable accessibilityRole="header" style={{ ...look.h1, lineHeight: 30 }}>
          <Marks text={headline} theme={theme} />
        </Text>
        {lead ? <Paragraphs {...words} text={lead} /> : null}
      </View>
      {asked.length ? <NeedsYou entries={asked} {...props} /> : null}
      {pictures?.length ? <Shots pictures={pictures} version={final.at} {...props} /> : null}
      {measures?.length ? <Measures measures={measures} theme={theme} /> : null}
      {result ? <Paragraphs {...words} text={result} wide={!props.compact} /> : null}
      {changes?.length ? (
        <Section icon="FileDiff" title="Changed words" theme={theme}>
          {changes.map((change, index) => (
            <Diff key={index} change={change} theme={theme} />
          ))}
        </Section>
      ) : null}
      <Chosen final={final} {...props} />
      {missing?.length ? (
        <Section icon="TriangleAlert" title="Missing or not tested" theme={theme}>
          {missing.map((text) => (
            <View key={text} style={{ flexDirection: "row", gap: 10 }}>
              <View
                style={{
                  width: 3,
                  borderRadius: 2,
                  backgroundColor: thin(theme.colors.foreground, 0.35),
                }}
              />
              <View style={{ flex: 1 }}>
                <Paragraphs {...words} text={text} />
              </View>
            </View>
          ))}
        </Section>
      ) : null}
    </View>
  );
}

function Section({
  icon,
  title,
  theme,
  children,
}: {
  icon: string;
  title: string;
  theme: Theme;
  children: ReactNode;
}) {
  return (
    <View style={{ gap: 10 }}>
      <Heading icon={icon} title={title} theme={theme} />
      {children}
    </View>
  );
}

/** How many of the choices are in sight: the others fold. */
const SHOWN = 3;

/** What the agent chose in this turn without asking. */
function Chosen({ final: { from, at }, ...props }: Props & { final: FinalReply }) {
  const list = useDecisions(props.agentId).filter(
    (one) => isIn(from, one.at) && Date.parse(one.at) <= Date.parse(at),
  );
  if (!list.length) return null;
  const card = (decision: (typeof list)[number]) => (
    <DecisionCard key={decision.id} decision={decision} {...props} />
  );
  return (
    <Section icon="Signpost" title="Decided for you" theme={props.theme}>
      {list.slice(0, SHOWN).map(card)}
      {list.length > SHOWN ? (
        <PutAway
          icon="Signpost"
          title="More"
          inset={0}
          gap={10}
          rows={list.slice(SHOWN).map(card)}
          theme={props.theme}
          compact={props.compact}
        />
      ) : null}
    </Section>
  );
}

type Measured = NonNullable<FinalReply["measures"]>[number];
const said = (value: number, unit?: string) =>
  `${value.toLocaleString("en", { maximumFractionDigits: 2 })}${unit ? ` ${unit}` : ""}`;
const changeOf = ({ before, after }: Measured) => {
  const part = before ? Math.round((after / before - 1) * 100) : 0;
  return part ? `${part > 0 ? "+" : "−"}${Math.abs(part)}%` : "";
};

/** Each number before and after, as two bars on one scale. */
function Measures({ measures, theme }: { measures: readonly Measured[]; theme: Theme }) {
  const look = type(theme);
  return (
    <View style={{ gap: 14 }}>
      {measures.map((one) => {
        const bars = barsOf(one);
        return (
          <View key={one.name} style={{ gap: 5 }}>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
              <Text style={{ ...look.h3, flexShrink: 1 }}>{one.name}</Text>
              <Text style={look.fact}>{changeOf(one)}</Text>
            </View>
            <Bar
              name="Before"
              part={bars.before}
              value={said(one.before, one.unit)}
              color={thin(theme.colors.foreground, 0.28)}
              theme={theme}
            />
            <Bar
              name="Now"
              strong
              part={bars.after}
              value={said(one.after, one.unit)}
              color={accentInk(theme)}
              theme={theme}
            />
          </View>
        );
      })}
    </View>
  );
}

function Bar({
  name,
  part,
  value,
  color,
  strong = false,
  theme,
}: {
  name: string;
  part: number;
  value: string;
  color: string;
  strong?: boolean;
  theme: Theme;
}) {
  const look = type(theme);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <Text style={{ ...look.meta, width: 44 }}>{name}</Text>
      <View style={{ flex: 1 }}>
        <View
          style={{
            width: `${Math.max(part * 100, 0.6)}%`,
            height: strong ? 12 : 8,
            borderRadius: 3,
            backgroundColor: color,
          }}
        />
      </View>
      <Text
        style={{
          ...look.fact,
          minWidth: 72,
          textAlign: "right",
          fontFamily: MONO,
          ...(strong ? { color: theme.colors.foreground, fontWeight: "600" } : {}),
        }}
      >
        {value}
      </Text>
    </View>
  );
}
