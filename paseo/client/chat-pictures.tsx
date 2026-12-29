import type { PluginChatFooterItemProps, PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { useAgent, useRpc } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { z } from "zod";
import { type ListedPicture, listPictures, readChatPicture } from "../shared/pictures.ts";
import { readTurn } from "../shared/turn.ts";
import { Gallery } from "./gallery.tsx";
import { Heading } from "./heading.tsx";
import type { Job } from "./jobs.ts";
import { type Theme, type } from "./look.ts";
import { pinsIn } from "./pins.ts";
import { type Props, useFile, useReader } from "./report.tsx";
import { Smooth } from "./smooth.tsx";
import { Small, Strip } from "./strip.tsx";
import { type Pictures, Walk } from "./walking.tsx";
import { findPicture } from "./web-annotate.ts";

/** A picture that was pressed over a chat, from which the arrows reach the others of the chat. */
export function PressedPicture({
  agentId,
  job,
  theme,
  compact,
  leave,
}: {
  agentId: string;
  job: Job;
  theme: Theme;
  compact: boolean;
  leave(): void;
}) {
  const list = useRpc(listPictures);
  const read = useRpc(readChatPicture);
  const [pictures, setPictures] = useState<Pictures | null>(null);
  useEffect(() => {
    // One of the message box is not in the chat yet.
    if (job.place !== null) return undefined;
    let gone = false;
    const find = async () => {
      const all = await list({ agentId });
      const readAt = (at: number) => read({ agentId, path: all[at]!.path });
      const at = await findPicture(job.shown, all, readAt);
      const marked = (at: number) => pinsIn(all[at]!.name);
      if (at !== null && !gone) setPictures({ at, many: all.length, read: readAt, marked });
    };
    // Without them it is the one picture, as it was pressed.
    find().catch((error) => console.error("The chat's pictures were not listed", error));
    return () => void (gone = true);
    // Once for each picture that is pressed.
  }, [job]);
  return (
    <Walk
      agentId={agentId}
      first={job}
      pictures={pictures}
      theme={theme}
      compact={compact}
      leave={leave}
    />
  );
}

/** How many of them the line has: the others are behind its first tile. */
const SHOWN = 8;

/** How much of the time of the last activity makes a list old: a minute, or ten seconds of a turn. */
const MINUTE = 16;
const TENTH = 18;

function useListed(agentId: string, folded = false) {
  const list = useRpc(listPictures);
  const until = folded ? TENTH : MINUTE;
  const at = useAgent(agentId, (agent) =>
    // The pictures of a turn are known once its end is stored, a moment after it stops.
    [agent.status, agent.lastActivityAt.slice(0, until), readTurn(agent.metadata)?.to].join(" "),
  );
  return useQuery({
    queryKey: ["chat-pictures", agentId, folded, at],
    placeholderData: (last, before) => (before?.queryKey[1] === agentId ? last : undefined),
    queryFn: () => list({ agentId, folded }),
  }).data;
}

const byPath = (data: readonly ListedPicture[]) => new Map(data.map((file) => [file.path, file]));

/** Every picture of the chat in one line, the latest at its end. */
export function ChatPictures(props: Props) {
  const { agentId, theme } = props;
  const data = useListed(agentId);
  if (!data?.length) return null;
  return (
    <View style={{ gap: 8 }}>
      <Heading icon="Images" title="Pictures" theme={theme} />
      <Strip {...props} names={data.map(({ path }) => path)} listed={byPath(data)} most={SHOWN} />
    </View>
  );
}

/**
 * At the end of the chat: the pictures of its last turn, once that is over and Paseo folds it into
 * one line, such as "Read 3 files". While it runs, each stands where it was read.
 */
export function TurnPictures({ agentId, theme, layout }: PluginChatFooterItemProps) {
  const folded = useListed(agentId, true);
  if (!folded?.length) return null;
  return (
    <View style={{ gap: 6, paddingTop: 16, paddingHorizontal: 8 }}>
      <Text style={type(theme).meta}>
        {folded.length > 1 ? `${folded.length} pictures of this turn` : "Picture of this turn"}
      </Text>
      <Strip
        inChat
        agentId={agentId}
        theme={theme}
        compact={layout.compact}
        names={folded.map(({ path }) => path)}
        listed={byPath(folded)}
        most={SHOWN}
      />
    </View>
  );
}

export const pictureRow = z.object({ path: z.string(), act: z.enum(["read", "write", "edit"]) });
const ACTS = { read: "Read", write: "Wrote", edit: "Changed" };
/** Paseo shows some pictures that are read as copies of its own, a moment later: the row then has none. */
const COPIED = 1200;

/** A picture that the agent read or made, small, in place of the line that names its file. */
export function PictureRow({
  item,
  theme,
  agentId,
  layout,
  timestamp,
}: PluginTimelineItemProps<z.output<typeof pictureRow>>) {
  const { path, act } = item.data;
  const [late, setLate] = useState(() => Date.now() - new Date(timestamp).getTime() > COPIED);
  useEffect(() => {
    const timer = setTimeout(() => setLate(true), COPIED);
    return () => clearTimeout(timer);
  }, []);
  const [at, setAt] = useState<number | null>(null);
  const read = useReader(agentId, true);
  // The file can be written again under its name: each row reads it once.
  const version = `${timestamp}`;
  const uri = useFile(agentId, path, late, true, version);
  const useUri = (id: string, name: string) => useFile(id, name, true, true, version);
  const look = type(theme);
  const props = { agentId, theme, compact: layout.compact };
  return (
    <Smooth>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginVertical: 6 }}>
        {uri ? <Small uri={uri} place={1} theme={theme} press={() => setAt(0)} /> : null}
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8 }}>
          {uri ? null : <Icon name="Image" size={14} color={theme.colors.foregroundMuted} />}
          <Text numberOfLines={uri ? 3 : 1} style={{ ...look.quiet, flexShrink: 1 }}>
            {`${ACTS[act]} `}
            <Text style={look.fact}>{path.split(/[\\/]/).at(-1)}</Text>
          </Text>
        </View>
        <Gallery {...props} inChat names={[path]} at={at} go={setAt} read={read} useUri={useUri} />
      </View>
    </Smooth>
  );
}
