import type { RpcInput } from "@getpaseo/plugin";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { type Comment, isQueued, keepSent, keptComments, nameOf, SENT } from "../shared/comment.ts";
import { sessionOf } from "./session.ts";
import { heldPaseo, type Paseo, placeComments } from "./store.ts";

/** Paseo records a message a moment before or after a device says that its comments left. */
const RECENT = 15_000;
const TRIES = [0, 300, 1000, 3000];
/** Enough to reach the reply before a message that was just sent. */
const LAST = 40;

const toPlace = (metadata: Record<string, unknown>) =>
  keptComments.read(metadata).some(({ after }) => after === "");

/** The rows of the chat up to the last message of the human, when it was just recorded. */
async function upToMessage(paseo: Paseo, agentId: string) {
  const { entries } = await paseo.agents
    .ref(agentId)
    .timeline.refetch({ direction: "tail", limit: LAST, wholeTurns: true });
  const at = entries.findLastIndex(({ item }) => item.type === "user_message");
  const message = entries[at];
  if (message?.item.type !== "user_message") return null;
  if (Date.now() - Date.parse(message.timestamp) > RECENT) return null;
  return { typed: message.item.text.trim(), before: entries.slice(0, at) };
}

/** Shows comments under the reply before the message with no words that was just recorded. */
async function place(paseo: Paseo, agentId: string): Promise<boolean> {
  const message = await upToMessage(paseo, agentId);
  if (!message || message.typed) return false;
  for (const { item } of message.before.toReversed())
    if (item.type === "assistant_message" && item.text.trim()) {
      await placeComments(paseo, agentId, nameOf(item.messageId, item.text));
      return true;
    }
  return false;
}

/** Tries now, and for a few seconds: Paseo takes a moment to record a message. */
async function comesTrue(holds: () => Promise<boolean>): Promise<boolean> {
  for (const wait of TRIES) {
    await new Promise((resolve) => setTimeout(resolve, wait));
    if (await holds()) return true;
  }
  return false;
}

/** For comments that just left. A message that is queued comes later, and its turn places it. */
export async function placeSent(agentId: string) {
  const paseo = await heldPaseo;
  await comesTrue(async () => {
    const { metadata } = await sessionOf(paseo, agentId);
    return !toPlace(metadata) || (await place(paseo, agentId));
  });
}

/** Waits until the queue of a session has none of these comments. */
async function outOfQueue(paseo: Paseo, agentId: string, own: Comment[], { signal }: Row) {
  const { queue } = paseo.agents.ref(agentId);
  let release = () => {};
  await new Promise<void>((resolve, reject) => {
    signal.addEventListener("abort", () => resolve());
    release = queue.subscribe(({ items }) => isQueued(items, own) || resolve(), {
      onError: reject,
    });
  }).finally(() => release());
}

type Row = AbortController;
/** The rows on their way to the chat: one whose message came back does not arrive. */
const coming = new Map<string, Row>();

/**
 * The row of comments that left with typed words goes under their message. A message in the queue
 * can wait for hours: its row comes with it, or never when it is taken out.
 */
async function showSent({ agentId, id, ids, comments }: RpcInput<typeof keepSent>) {
  const name = `${agentId} ${id}`;
  const last = coming.get(name);
  last?.abort();
  if (last && comments.length === 0) return;
  const row: Row = new AbortController();
  coming.set(name, row);
  try {
    const paseo = await heldPaseo;
    const ref = paseo.agents.ref(agentId);
    const { metadata } = await sessionOf(paseo, agentId);
    const own = keptComments.read(metadata).filter((one) => ids.includes(one.id));
    if (isQueued((await ref.queue.list()).items, own)) {
      await outOfQueue(paseo, agentId, own, row);
      const isThere = async () => Boolean((await upToMessage(paseo, agentId))?.typed);
      if (row.signal.aborted || !(await comesTrue(isThere))) return;
    }
    if (row.signal.aborted) return;
    const data = { typed: "", ids, comments };
    await ref.timeline.append({ type: "plugin", id, kind: SENT, version: 1, data });
  } finally {
    if (coming.get(name) === row) coming.delete(name);
  }
}

/**
 * Paseo's app shows a message without what was attached to it, and leaves out one that has no words:
 * its comments go under it, or under the reply before it.
 */
export function showComments(server: PluginServerContext) {
  server.addHook("agent.turn.before", async ({ agent }, { paseo }) => {
    if (toPlace(agent.metadata)) await place(paseo, agent.id);
  });
  server.handle(keepSent, async (input) => {
    // A message can wait for hours: the device does not.
    showSent(input).catch((error) => console.error("The chat does not show the comments", error));
    return {};
  });
}
