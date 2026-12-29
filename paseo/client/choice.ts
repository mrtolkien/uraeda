import { useSyncExternalStore } from "react";
import { keyOf, partsShown } from "./comments.ts";

/** What the next comment is about: a part of a reply, or some words that end in it. */
export interface Choice {
  key: string;
  words: string | null;
  /** Where the words are in the part: from its left, and from its top. */
  at: { left: number; top: number; under: boolean } | null;
}

let chosen: Choice | null = null;
const listeners = new Set<() => void>();
export function choose(next: Choice | null) {
  if (next === chosen) return;
  chosen = next;
  listeners.forEach((listener) => listener());
}
export const choosePart = (key: string) => choose({ key, words: null, at: null });
export const choice = () => chosen;
export const chosenPart = () => partsShown().find((part) => keyOf(part) === chosen?.key);

const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
/** Null for every part but the one that is chosen, so that only two are drawn again. */
export const useChoice = (key: string) =>
  useSyncExternalStore(listen, () => (chosen?.key === key ? chosen : null));

/** The arrows led to the field that is open: they go on from there once it closes. */
let keyed = false;
export const cameByKeys = () => keyed;

/** Opens the field of what is chosen, with the letter that was typed on it. */
export function commentOnChoice(byKeys: boolean, first = ""): boolean {
  const part = chosenPart();
  if (!part) return false;
  const words = chosen?.words ?? null;
  keyed = byKeys;
  choose(null);
  part.comment(words, first);
  return true;
}
export function commentOn(key: string, words: string | null) {
  keyed = false;
  choose(null);
  partsShown()
    .find((part) => keyOf(part) === key)
    ?.comment(words, "");
}

interface Field {
  view: unknown;
  /** The user pressed elsewhere: true when it had words, which are a comment now. */
  leave(): boolean;
}
let field: Field | null = null;
/** One field is open at a time. */
export function holdField(one: Field) {
  field = one;
  return () => {
    if (field === one) field = null;
  };
}
export const openField = () => field;

/** The comment that takes the message box with it as soon as it is in there. */
let toSend: { agentId: string; id: string } | null = null;
/** A press that nothing answered by then is over: it must not send what is typed later. */
const PATIENCE = 5000;
export function sendWith(agentId: string, id: string) {
  const asked = { agentId, id };
  toSend = asked;
  listeners.forEach((listener) => listener());
  setTimeout(() => {
    if (toSend === asked) toSend = null;
  }, PATIENCE);
}
/** What was asked to send, new at each press: the comment can be in the message box already. */
export const useToSend = (agentId: string) =>
  useSyncExternalStore(listen, () => (toSend?.agentId === agentId ? toSend : null));
/** True once, for the session whose message box has that comment now. */
export function takeSend(agentId: string, inBox: (id: string) => boolean): boolean {
  if (toSend?.agentId !== agentId || !inBox(toSend.id)) return false;
  toSend = null;
  return true;
}
