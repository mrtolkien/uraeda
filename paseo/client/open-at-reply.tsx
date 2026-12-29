import type { PluginChatFooterItemProps } from "@getpaseo/plugin/client";
import { useAgent } from "@getpaseo/plugin/client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { View } from "react-native";
import { AT_END, type Opening, openingOf, replyTop } from "./open-at.ts";
import { isByHand } from "./web-place.ts";
import { CHAT, goes, page, type PageEvent, type PageNode, rowOf, scrollUp } from "./web.ts";

/** How long an opened chat has to show the reply: a history of a slow host takes a moment. */
const WAITS = 3000;
/** What the user does ends the wait: the chat is theirs. */
const ACTS = ["keydown", "pointerdown", "wheel", "touchstart"] as const;

const UNKNOWN: Opening = { running: false, unread: null, unnoted: false, last: null, newest: null };
/** The sessions whose chat the user scrolled up, and did not bring back to its end since. */
const keptUp = new Set<string>();

/**
 * Opens the chat of a session at the first line of its reply, while that one is unread.
 *
 * WORKAROUND: Paseo opens a chat at its end, and gives no plugin a way to move it, so the page is
 * moved as `scrollUp` does, which Paseo takes for the user's own scroll. A Paseo that draws its chat
 * another way leaves this with nothing to find, and the chat opens at its end. Replace it once a
 * plugin can scroll a chat.
 */
export function OpenAtReply({ agentId }: PluginChatFooterItemProps) {
  const read = useAgent(agentId, openingOf) ?? UNKNOWN;
  /** As the session is now, which the watch of its chat reads outside of what is drawn. */
  const [known] = useState<Opening>(() => ({ ...UNKNOWN }));
  const view = useRef<View>(null);
  // Paseo freezes a chat that is out of sight, and draws it anew as it comes back. A layout effect
  // notes what it then reads before the chat's size is seen to change, which a later one can miss.
  useLayoutEffect(() => {
    Object.assign(known, read);
  }, [known, read]);
  useEffect(() => watchOpening(view.current, known, agentId), [known, agentId]);
  return <View ref={view} />;
}

/**
 * A chat opens when it is first drawn, and each time it comes back on screen: Paseo keeps the ones
 * that are left, out of sight. One that the user left scrolled up stays where it is. Where it stands
 * does not tell that: Paseo, the cards, and this watch move it too.
 */
function watchOpening(view: unknown, known: Opening, agentId: string): () => void {
  const chat = page && view ? (view as PageNode).closest(CHAT) : null;
  if (!page || !chat) return () => {};
  const from = page;
  let shown = false;
  let stop = () => {};
  /** It goes up to an answer that is not drawn yet. */
  let seeks = false;

  const under = (row: PageNode) =>
    row.getBoundingClientRect().top - chat.getBoundingClientRect().top;
  const isAway = () => chat.scrollHeight - chat.clientHeight - chat.scrollTop > AT_END;
  const note = () => {
    if (!shown) return;
    if (!isAway()) keptUp.delete(agentId);
    else if (isByHand()) keptUp.add(agentId);
  };
  /** Moves the chat as the user asked for: what holds a card in its place lets it go. */
  const moveUp = (by: number) => {
    goes();
    scrollUp(chat, by, from);
  };

  /** The end says more than the middle of nowhere, where a search that finds nothing stops. */
  const toEnd = () => {
    seeks = false;
    moveUp(chat.scrollTop - chat.scrollHeight);
  };

  /** Moves the chat once it has the reply, and keeps the first line in place while it settles. */
  const goTo = (wanted: () => string | null) => {
    let frame = 0;
    const look = () => {
      // A turn that starts meanwhile is followed to its end.
      if (known.running) {
        end();
        if (seeks) toEnd();
        return;
      }
      const reply = wanted();
      const row = reply ? rowOf(chat, reply) : undefined;
      const { height } = chat.getBoundingClientRect();
      if (!reply || !height) return;
      if (!row) {
        // Paseo draws and loads what is above as the chat comes near it. That waits until the chat
        // has its newest reply: the end of an old state is no place to look from.
        seeks ||= Boolean(known.newest && rowOf(chat, known.newest));
        if (seeks) moveUp(Math.min(height, chat.scrollTop));
        return;
      }
      seeks = false;
      const top = chat.scrollTop;
      const to = replyTop({ top, height, total: chat.scrollHeight, start: under(row) + top });
      // What is above it may still grow, or Paseo go to the end: it is looked at again.
      if (to !== null) moveUp(top - to);
    };
    const each = () => {
      frame = requestAnimationFrame(each);
      look();
    };
    // Before anything is drawn, where the rows are new.
    const rows = new from.MutationObserver(look);
    // The plugin turns the wheel too, to move the chat: that is no act of the user's.
    const act = ({ isTrusted, target }: PageEvent) => {
      if (!isTrusted) return;
      end();
      // One in the chat, or on its bar beside it, takes the chat from where it is.
      if (seeks && !chat.parentElement?.contains(target)) toEnd();
      seeks = false;
    };
    const end = () => {
      cancelAnimationFrame(frame);
      clearTimeout(late);
      rows.disconnect();
      for (const name of ACTS) from.removeEventListener(name, act, { capture: true });
    };
    const late = setTimeout(() => {
      end();
      if (seeks) toEnd();
    }, WAITS);
    for (const name of ACTS) from.addEventListener(name, act, { capture: true, passive: true });
    rows.observe(chat, { childList: true, subtree: true });
    stop = end;
    each();
  };

  const open = () => {
    if (keptUp.has(agentId)) return;
    if (known.running) {
      // It may stand where an opening put it, and no longer follows its end.
      if (isAway()) moveUp(chat.scrollTop - chat.scrollHeight);
      return;
    }
    const { unread, unnoted } = known;
    if (unnoted) goTo(() => known.last);
    else if (unread) goTo(() => unread);
    // It was left during a search.
    else if (seeks) toEnd();
  };

  const sizes = new from.ResizeObserver(() => {
    const now = chat.getBoundingClientRect().height > 0;
    if (now === shown) return;
    shown = now;
    stop();
    if (now) open();
  });
  sizes.observe(chat);
  chat.addEventListener("scroll", note, { passive: true });
  return () => {
    sizes.disconnect();
    chat.removeEventListener("scroll", note);
    stop();
  };
}
