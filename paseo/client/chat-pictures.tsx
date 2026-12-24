import { useAgent, useRpc } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { listPictures, readChatPicture } from "../shared/pictures.ts";
import { Heading } from "./heading.tsx";
import type { Job } from "./jobs.ts";
import type { Theme } from "./look.ts";
import { pinsIn } from "./pins.ts";
import type { Props } from "./report.tsx";
import { Strip } from "./strip.tsx";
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

/** Every picture of the chat in one line, the latest at its end. */
export function ChatPictures(props: Props) {
  const { agentId, theme } = props;
  const list = useRpc(listPictures);
  const at = useAgent(agentId, (agent) => `${agent.status} ${agent.lastActivityAt.slice(0, 16)}`);
  const { data } = useQuery({
    queryKey: ["chat-pictures", agentId, at],
    placeholderData: (last) => last,
    queryFn: () => list({ agentId }),
  });
  if (!data?.length) return null;
  return (
    <View style={{ gap: 8 }}>
      <Heading icon="Images" title="Pictures" theme={theme} />
      <Strip
        {...props}
        names={data.map(({ path }) => path)}
        listed={new Map(data.map((file) => [file.path, file]))}
        most={SHOWN}
      />
    </View>
  );
}
