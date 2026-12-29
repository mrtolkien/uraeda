import type { PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { View } from "react-native";
import type { z } from "zod";
import { nameOf } from "../shared/comment.ts";
import { DecisionCard, useDecisions } from "./decisions.tsx";
import { Heading } from "./heading.tsx";
import { steady, type Theme } from "./look.ts";
import { PutAway } from "./messages.tsx";
import { Reply, type replySchema } from "./reply.tsx";
import { Since } from "./since.tsx";

/** How many of the choices are in sight: the others fold. */
const SHOWN = 3;

/** A reply of the chat, under the small ones that came after it. Under the last one of a turn stands what the agent chose in it without asking. */
export function LastReply(props: PluginTimelineItemProps<z.output<typeof replySchema>>) {
  const { item, agentId, layout } = props;
  const { id, text } = item.data;
  return (
    <>
      <Since id={id} agentId={agentId} theme={steady(props.theme)} />
      <Reply {...props} />
      <Chosen
        reply={nameOf(id, text)}
        agentId={agentId}
        theme={steady(props.theme)}
        compact={layout.compact}
      />
    </>
  );
}

function Chosen({
  reply,
  ...props
}: {
  reply: string;
  agentId: string;
  theme: Theme;
  compact: boolean;
}) {
  const list = useDecisions(props.agentId).filter((one) => one.reply === reply);
  if (!list.length) return null;
  const card = (decision: (typeof list)[number]) => (
    <DecisionCard key={decision.id} decision={decision} {...props} />
  );
  return (
    <View style={{ gap: 10, paddingTop: 22 }}>
      <Heading icon="Signpost" title="Decided for you" theme={props.theme} />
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
    </View>
  );
}
