import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";
import { keptComments, withCrossed, withFinal, without, withSent, withWritten } from "./comment.ts";
import { keptRead, withAnswer, withArchived, withChecked, withDraft, withSeen } from "./inbox.ts";
import { withSettled } from "./settled.ts";
import type { Metadata } from "./stored.ts";

/** What the human's side stores under one key of a session, and how it is read. */
export interface Key<T> {
  name: string;
  read(metadata: Metadata): T;
  /** What is left out when it is stored, from what the rest of the session says. */
  tidy?(value: T, metadata: Metadata): T;
}

const act = <T, Args extends unknown[]>(key: Key<T>, rule: (value: T, ...args: Args) => T) => ({
  key,
  rule,
});

/**
 * All that the human does on a session. An act is a rule on what is stored, and not a new value: the
 * server makes them one at a time, so what another device did stays. Made twice, it changes nothing
 * more, since a device tries again when it does not know whether the first time arrived.
 */
export const ACTS = {
  see: act(keptRead, withSeen),
  check: act(keptRead, withChecked),
  archive: act(keptRead, withArchived),
  draft: act(keptRead, withDraft),
  answer: act(keptRead, withAnswer),
  settle: act(keptRead, withSettled),
  write: act(keptComments, withWritten),
  finish: act(keptComments, withFinal),
  remove: act(keptComments, without),
  cross: act(keptComments, withCrossed),
  send: act(keptComments, withSent),
};
export type Name = keyof typeof ACTS;
export type ArgsOf<N extends Name> =
  Parameters<(typeof ACTS)[N]["rule"]> extends [unknown, ...infer Args] ? Args : never;

/** An act without its types, for what goes through all of them. */
export const actOf = (name: Name) =>
  ACTS[name] as unknown as {
    key: Key<unknown>;
    rule(value: unknown, ...args: readonly unknown[]): unknown;
  };

/** An act of the human, on one of their devices. */
export const doAct = defineRpc({
  name: "act",
  input: z.object({
    agentId: z.string(),
    name: z.enum(Object.keys(ACTS) as [Name, ...Name[]]),
    args: z.array(z.unknown()),
  }),
  output: z.object({}),
});
