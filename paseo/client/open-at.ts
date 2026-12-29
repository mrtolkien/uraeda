import type { PluginAgentSnapshot } from "@getpaseo/plugin";
import { readRead } from "../shared/inbox.ts";
import { readTurn } from "../shared/turn.ts";

/** What stays free over the first line, as Paseo leaves when it jumps to a message. */
export const ROOM = 8;
/** As close to its end as Paseo calls a chat that follows it. */
export const AT_END = 2;

type Reading = Pick<
  PluginAgentSnapshot,
  "status" | "requiresAttention" | "attentionReason" | "metadata"
>;

/**
 * The name of the answer to read, when a reply came that the user did not read. Null for a session that is read, or at
 * work. Paseo forgets its own mark as the chat comes up, and the sidebar notes its check a moment
 * later: either one says that the user was here.
 */
export function unreadReply(agent: Reading): string | null {
  if (agent.status === "running" || agent.status === "initializing") return null;
  if (!agent.requiresAttention || agent.attentionReason !== "finished") return null;
  const { to, reply } = readTurn(agent.metadata) ?? {};
  const { checked } = readRead(agent.metadata);
  return to && (!checked || Date.parse(to) > Date.parse(checked)) ? (reply ?? null) : null;
}

/** What a chat that comes on screen is opened by. */
export interface Opening {
  running: boolean;
  /** The answer to read, when a reply came that the user did not read. */
  unread: string | null;
  /** The turn is over for Paseo, and its end is not noted yet, which takes a moment. */
  unnoted: boolean;
  /** The answer that the noted turn left. */
  last: string | null;
  /** What was said last, at the end of the chat: the answer itself, or a small reply after it. */
  newest: string | null;
}

export function openingOf(agent: Reading): Opening {
  const turn = readTurn(agent.metadata);
  const finished = agent.requiresAttention === true && agent.attentionReason === "finished";
  return {
    running: agent.status === "running",
    unread: unreadReply(agent),
    unnoted: agent.status === "idle" && finished && turn !== null && !turn.to,
    last: (turn?.to && turn.reply) || null,
    newest: (turn?.to && (turn.since?.last ?? turn.reply)) || null,
  };
}

/** A chat, and where a reply starts in it. */
export interface Chat {
  top: number;
  height: number;
  /** The height of all of it. */
  total: number;
  start: number;
}

/** Where a chat goes so that the reply is read from its first line. Null where it stands there. */
export function replyTop({ top, height, total, start }: Chat): number | null {
  const end = Math.max(0, total - height);
  const to = Math.max(0, Math.min(end, start - ROOM));
  return Math.abs(to - top) > AT_END ? to : null;
}
