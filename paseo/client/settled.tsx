import type { PluginAgentSnapshot } from "@getpaseo/plugin";
import type { AgentRef, PluginSidebarViewProps } from "@getpaseo/plugin/client";
import { useAgent, useAgents, usePaseo, useRpc, useWorkspace } from "@getpaseo/plugin/client";
import { ScrollView } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Text, View } from "react-native";
import { doAct } from "../shared/acts.ts";
import { isSettled, settledAt } from "../shared/settled.ts";
import { Archived } from "./archived.tsx";
import { Fold, Line, lineOf, More, STEP } from "./lines.tsx";
import { settle, useAct } from "./settle.ts";
import { Smooth } from "./smooth.tsx";
import { isShown, linesOf } from "./state.ts";

/** The part of the sidebar that it takes at most, once open: the sessions keep the rest. */
const MOST = 0.5;

/** What is done with: one line at the foot of the sidebar, always in reach, and folded. */
export function Settled({
  view,
  height,
  active,
}: {
  view: PluginSidebarViewProps;
  /** The height of the whole sidebar. */
  height: number;
  /** How many workspaces are not archived. */
  active: number;
}) {
  const [open, setOpen] = useState(false);
  const [most, setMost] = useState(STEP);
  const agents = useAgents({
    where: (agent) => isShown(agent) && isSettled(agent),
    orderBy: (a, b) => settledAt(b.metadata).localeCompare(settledAt(a.metadata)),
  });
  const { colors } = view.theme;
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingVertical: 4 }}>
      <Fold
        view={view}
        icon="CheckCheck"
        title="Settled"
        open={open}
        press={() => setOpen(!open)}
      />
      <Smooth>
        {open ? (
          <ScrollView
            style={{ flexGrow: 0, maxHeight: height * MOST }}
            contentContainerStyle={{ paddingBottom: 4 }}
          >
            {agents.length ? null : (
              <Text style={{ ...lineOf(view).muted, paddingLeft: 36, paddingVertical: 6 }}>
                Nothing is settled.
              </Text>
            )}
            {agents.slice(0, most).map((agent) => (
              <SettledLine key={agent.key} agent={agent} view={view} />
            ))}
            {agents.length > most ? (
              <More
                view={view}
                left={agents.length - most}
                press={() => setMost(most + STEP * 2)}
              />
            ) : null}
            <Archived view={view} active={active} />
          </ScrollView>
        ) : null}
      </Smooth>
    </View>
  );
}

function SettledLine({ agent: ref, view }: { agent: AgentRef; view: PluginSidebarViewProps }) {
  const agent = useAgent(ref);
  return agent ? <FilledLine agent={agent} view={view} /> : null;
}

function FilledLine({ agent, view }: { agent: PluginAgentSnapshot; view: PluginSidebarViewProps }) {
  const send = useRpc(doAct);
  const paseo = usePaseo();
  const project = useWorkspace(agent.workspace, (one) => one.projectDisplayName);
  const act = useAct(agent.id);
  return (
    <Line
      view={view}
      item={{
        title: linesOf(agent, false).title,
        project: project ?? "",
      }}
      word="settled"
      on={view.active.agent?.key === agent.ref.key}
      leaves={act === "returns"}
      press={() => view.navigation.openAgent(agent.ref)}
      back={() => void settle({ paseo, send }, [agent])}
    />
  );
}
