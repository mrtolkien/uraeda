import { useRpc } from "@getpaseo/plugin/client";
import { Icon, Markdown, ScrollView } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Subagent } from "../shared/flow.ts";
import { type AgentPage, readRunAgent, readRunStep, type Step } from "../shared/run.ts";
import { Heading } from "./heading.tsx";
import {
  cardColor,
  inkColor,
  MONO,
  type Press,
  type Theme,
  thin,
  type,
  wellColor,
} from "./look.ts";
import { Mark } from "./parts.tsx";
import { Value } from "./run-value.tsx";
import { ICON_OF, STATE_WORD, took } from "./run-words.ts";
import { Smooth } from "./smooth.tsx";

const EVERY = 2000;
/** A prompt past this is folded. */
const LINES = 8;
const LONG = 480;

interface Props {
  agentId: string;
  run: Subagent;
  agent: string;
  now: number;
  theme: Theme;
  compact: boolean;
  back(): void;
}

/** The agent's page, read again while it is at work. With no change, it is the one that is drawn. */
function usePage({ agentId, run, agent }: Props) {
  const read = useRpc(readRunAgent);
  const last = useRef<{ stamp: string; page: AgentPage } | null>(null);
  return useQuery({
    queryKey: ["run-agent", agentId, run.id, agent, run.state],
    queryFn: async () => {
      const held = last.current;
      const next = await read({
        agentId,
        run: run.id,
        agent,
        ...(held ? { stamp: held.stamp } : {}),
      });
      if (!next) return null;
      if (next.page) last.current = { stamp: next.stamp, page: next.page };
      return last.current;
    },
    refetchInterval: run.state === "working" ? EVERY : false,
    placeholderData: (before) => before,
  });
}

export function AgentView(props: Props) {
  const { run, theme, compact, back } = props;
  const { data, isError } = usePage(props);
  const pad = compact ? 16 : 24;
  return (
    <View style={{ flex: 1 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Back to ${run.task}`}
        onPress={back}
        style={({ hovered }: Press) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          minHeight: compact ? 44 : 36,
          paddingHorizontal: pad - 4,
          borderBottomWidth: 1,
          borderColor: theme.colors.border,
          backgroundColor: hovered ? thin(theme.colors.foreground, 0.05) : "transparent",
        })}
      >
        <Icon name="ChevronLeft" size={16} color={theme.colors.foregroundMuted} />
        <Text numberOfLines={1} style={{ ...type(theme).meta, flex: 1 }}>
          {run.task}
        </Text>
      </Pressable>
      <ScrollView contentContainerStyle={{ padding: pad, paddingBottom: pad * 2 }}>
        <View style={{ width: "100%", maxWidth: 720, alignSelf: "center", gap: 26 }}>
          {data ? (
            <Page {...props} page={data.page} />
          ) : data === null || isError ? (
            <Text style={type(theme).quiet}>
              {isError
                ? "The agent could not be read. It is tried again."
                : "Claude Code no longer has the files of this agent."}
            </Text>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const MARK = { working: "working", done: "done", failed: "failed", stopped: "skipped" } as const;

/** The mark says the state: only a stopped one, which looks like a skipped one, has its word. */
function Head({ page, now, theme }: { page: AgentPage; now: number; theme: Theme }) {
  const look = type(theme);
  const { state, label, phase } = page;
  const facts = [state === "stopped" ? STATE_WORD[state] : "", phase ?? "", took(page, now)];
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
        <View style={{ height: look.title.lineHeight, justifyContent: "center" }}>
          <Mark state={MARK[state]} box={20} theme={theme} />
        </View>
        <Text
          accessibilityRole="header"
          accessibilityLabel={`${label}. ${STATE_WORD[state]}`}
          style={{ ...look.title, flex: 1 }}
        >
          {label}
        </Text>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 12, paddingLeft: 30 }}>
        {facts.filter(Boolean).map((fact) => (
          <Text key={fact} style={look.fact}>
            {fact}
          </Text>
        ))}
      </View>
    </View>
  );
}

function Section({
  icon,
  title,
  theme,
  aside,
  children,
}: {
  icon: string;
  title: string;
  theme: Theme;
  aside?: string;
  children: ReactNode;
}) {
  return (
    <View style={{ gap: 10 }}>
      <Heading icon={icon} title={title} theme={theme}>
        {aside ? <Text style={type(theme).fact}>{aside}</Text> : null}
      </Heading>
      {children}
    </View>
  );
}

const card = (theme: Theme) => ({
  borderRadius: 12,
  borderWidth: 1,
  borderColor: theme.colors.border,
  backgroundColor: cardColor(theme),
  overflow: "hidden" as const,
});

/** Folded, its blank lines would take the room of its words, and end it on a lone ellipsis. */
const folded = (prompt: string) => prompt.replace(/\n\s*\n/g, "\n");

/** What it was asked: the start of a long prompt, and the rest once it is asked for. */
function Asked({ prompt, theme }: { prompt: string; theme: Theme }) {
  const [all, setAll] = useState(false);
  const long = prompt.length > LONG || prompt.split("\n").length > LINES;
  return (
    <View style={card(theme)}>
      <Smooth>
        <View style={{ padding: 14 }}>
          <Text
            selectable
            numberOfLines={all || !long ? undefined : LINES}
            style={type(theme).body}
          >
            {all || !long ? prompt : folded(prompt)}
          </Text>
        </View>
      </Smooth>
      {long ? (
        <Pressable
          accessibilityRole="button"
          aria-expanded={all}
          onPress={() => setAll(!all)}
          style={({ hovered }: Press) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            minHeight: 36,
            paddingHorizontal: 14,
            borderTopWidth: 1,
            borderColor: theme.colors.border,
            backgroundColor: hovered ? thin(theme.colors.foreground, 0.05) : "transparent",
          })}
        >
          <Icon
            name={all ? "ChevronUp" : "ChevronDown"}
            size={14}
            color={theme.colors.foregroundMuted}
          />
          <Text style={type(theme).meta}>{all ? "Show less" : "Show all"}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Answer({ answer, theme }: { answer: NonNullable<AgentPage["answer"]>; theme: Theme }) {
  return (
    <View style={{ ...card(theme), padding: 14 }}>
      {answer.data === undefined ? (
        <Markdown>{answer.words ?? ""}</Markdown>
      ) : (
        <Value value={answer.data} theme={theme} />
      )}
    </View>
  );
}

/** What was given and what came back, as the machine wrote it. */
function Code({ text, theme, quiet }: { text: string; theme: Theme; quiet?: boolean }) {
  const look = type(theme);
  return (
    <View style={{ borderRadius: 8, padding: 10, backgroundColor: wellColor(theme) }}>
      <Text
        selectable
        style={{
          ...look.meta,
          fontFamily: MONO,
          lineHeight: 17,
          color: quiet ? theme.colors.foregroundMuted : theme.colors.foreground,
        }}
      >
        {text}
      </Text>
    </View>
  );
}

function Opened({ step, theme, ...at }: Props & { step: Step }) {
  const read = useRpc(readRunStep);
  const { data, isPending } = useQuery({
    // One that runs has no answer yet: it is read again once it has failed or the run has moved on.
    queryKey: ["run-step", at.agentId, at.run.id, at.agent, step.id, step.failed, at.run.state],
    queryFn: () => read({ agentId: at.agentId, run: at.run.id, agent: at.agent, step: step.id }),
    refetchInterval: (query) =>
      at.run.state === "working" && query.state.data?.result === undefined ? EVERY : false,
  });
  if (isPending) return null;
  return (
    <View style={{ gap: 6, paddingHorizontal: 12, paddingBottom: 12 }}>
      {data ? (
        <>
          <Code text={data.input} theme={theme} />
          {data.result ? <Code text={data.result} theme={theme} quiet /> : null}
        </>
      ) : (
        <Text style={type(theme).quiet}>Claude Code no longer has this step.</Text>
      )}
    </View>
  );
}

/** A tool call is one line, which a press unfolds. Its own words between calls are read whole. */
function StepLine({ step, first, ...props }: Props & { step: Step; first: boolean }) {
  const { theme, compact } = props;
  const [open, setOpen] = useState(false);
  const { colors } = theme;
  const look = type(theme);
  const line = { borderTopWidth: first ? 0 : 1, borderColor: colors.border };
  if (step.kind === "words")
    return (
      <View style={{ ...line, paddingHorizontal: 12, paddingVertical: 8 }}>
        <Markdown>{step.words}</Markdown>
      </View>
    );
  return (
    <View style={line}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${step.words}${step.failed ? ", failed" : ""}`}
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        style={({ hovered }: Press) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          minHeight: compact ? 44 : 36,
          paddingHorizontal: 12,
          backgroundColor: hovered ? thin(colors.foreground, 0.05) : "transparent",
        })}
      >
        <Icon name={ICON_OF[step.kind]} size={14} color={colors.foregroundMuted} />
        <Text numberOfLines={open ? undefined : 1} style={{ ...look.body, flex: 1 }}>
          {step.words}
        </Text>
        {step.failed ? <Icon name="X" size={14} color={inkColor(theme, "failed")} /> : null}
      </Pressable>
      <Smooth>{open ? <Opened {...props} step={step} /> : null}</Smooth>
    </View>
  );
}

function Page({ page, ...props }: Props & { page: AgentPage }) {
  const { theme, now, run } = props;
  const look = type(theme);
  const { state, prompt, steps, earlier, partly, answer, why, doing } = page;
  // Of one that is watched at work, the answer comes under the steps: nothing that is read moves.
  const [watched] = useState(state === "working");
  const outcome = (
    <>
      {state === "failed" ? (
        <Section icon="TriangleAlert" title="Why it failed" theme={theme}>
          <Text selectable style={why ? look.body : look.quiet}>
            {why ??
              (run.state === "working"
                ? "Claude Code writes why once the workflow ends."
                : "Claude Code gave no reason.")}
          </Text>
        </Section>
      ) : null}
      {answer ? (
        <Section icon="CircleCheck" title="Answer" theme={theme}>
          <Answer answer={answer} theme={theme} />
        </Section>
      ) : null}
    </>
  );
  const nothing = !prompt && !steps.length;
  return (
    <>
      <View style={{ gap: 8 }}>
        <Head page={page} now={now} theme={theme} />
        {watched ? (
          <Text
            numberOfLines={1}
            style={{ ...look.meta, minHeight: look.meta.lineHeight, paddingLeft: 30 }}
          >
            {state === "working" && doing ? `Now: ${doing.words}` : ""}
          </Text>
        ) : null}
      </View>
      {watched ? null : outcome}
      {prompt ? (
        <Section icon="MessageSquareText" title="Asked" theme={theme}>
          <Asked prompt={prompt} theme={theme} />
        </Section>
      ) : null}
      {steps.length ? (
        <Section
          icon="ListChecks"
          title="Steps"
          theme={theme}
          {...(partly ? {} : { aside: String(steps.length + earlier) })}
        >
          {partly || earlier ? (
            <Text style={look.quiet}>
              {partly ? "The earlier ones are not shown." : `The first ${earlier} are not shown.`}
            </Text>
          ) : null}
          <View style={card(theme)}>
            {steps.map((step, index) => (
              <StepLine key={step.id} {...props} step={step} first={index === 0} />
            ))}
          </View>
        </Section>
      ) : null}
      {nothing ? (
        <Text style={look.quiet}>
          {state === "working"
            ? "It is starting."
            : "Claude Code kept no transcript of this agent."}
        </Text>
      ) : null}
      {watched ? outcome : null}
    </>
  );
}
