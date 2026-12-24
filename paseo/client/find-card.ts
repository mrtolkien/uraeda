import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, type View } from "react-native";
import type { Comment } from "../shared/comment.ts";
import { viewOf } from "./comments.ts";
import { nativeDriver } from "./look.ts";
import { bringInView } from "./web.ts";
import { holdCard } from "./web-place.ts";

/** Where each thing of the inbox stands in the chat, while the chat keeps it loaded. */
const cards = new Map<string, () => boolean>();
/** What opens one under the last reply, for each chat. */
const ends = new Map<string, (id: string) => void>();
const spot = (agentId: string, id: string) => JSON.stringify([agentId, id]);

/** How long the ring of a card that was looked for stays. */
const RING = 1800;

/** A card of the chat that the inbox's list can find, and the light of its ring once it does. */
export function useFound(agentId: string, id: string | null) {
  const card = useRef<View>(null);
  const [ring] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!id) return;
    const at = spot(agentId, id);
    const show = () => {
      if (!bringInView(card.current)) return false;
      ring.setValue(1);
      void AccessibilityInfo.isReduceMotionEnabled().then((still) =>
        Animated.timing(ring, {
          toValue: 0,
          delay: still ? RING : RING / 2,
          duration: still ? 0 : RING / 2,
          useNativeDriver: nativeDriver,
        }).start(),
      );
      return true;
    };
    cards.set(at, show);
    return () => {
      if (cards.get(at) === show) cards.delete(at);
    };
  }, [agentId, id, ring]);
  useLayoutEffect(
    () => (id ? holdCard(card.current, "chat", agentId, id) : undefined),
    [agentId, id],
  );
  return { card, ring };
}

/** The end of a chat opens what has no card above, such as what is in the fold of a finished turn. */
export function useEnd(agentId: string, open: (id: string) => void) {
  const latest = useRef(open);
  useEffect(() => {
    latest.current = open;
  });
  useEffect(() => {
    const end = (id: string) => latest.current(id);
    ends.set(agentId, end);
    return () => {
      if (ends.get(agentId) === end) ends.delete(agentId);
    };
  }, [agentId]);
}

/** Brings the chat to one thing of its inbox. */
export function findCard(agentId: string, id: string) {
  if (!cards.get(spot(agentId, id))?.()) ends.get(agentId)?.(id);
}

/** Brings the chat to what a comment is about: nothing when the chat does not have it on screen. */
export function finderOf(agentId: string, { question, reply, block }: Comment) {
  if (question) return () => findCard(agentId, question);
  const view = viewOf({ agentId, reply, block });
  return view ? () => void bringInView(view) : null;
}
