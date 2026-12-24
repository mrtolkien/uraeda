import { type Read, readRead } from "./inbox.ts";
import type { Metadata } from "./stored.ts";
import { readTurn } from "./turn.ts";

interface Session {
  status: string;
  metadata: Metadata;
}

const isRunning = ({ status }: Session) => status === "running";

/** A command left running by a turn that ended, such as a server, does not count as work. */
export const canSettle = (session: Session) => !isRunning(session);

/** The human was done with it, and no turn started since: a later one is another turn. */
export function isSettled(session: Session): boolean {
  const { settled } = readRead(session.metadata);
  return (
    settled !== undefined &&
    !isRunning(session) &&
    settled.turn === (readTurn(session.metadata)?.from ?? "")
  );
}

export const settledAt = (metadata: Metadata) => readRead(metadata).settled?.at ?? "";

/** The mark names the last turn, and not only a time: the clocks of two devices can differ. */
export const markOf = (metadata: Metadata, at: string): NonNullable<Read["settled"]> => ({
  at,
  turn: readTurn(metadata)?.from ?? "",
});

/** Settles, or takes back without a mark. */
export function withSettled(read: Read, mark: Read["settled"] | null): Read {
  const { settled: _, ...rest } = read;
  return mark ? { ...rest, settled: mark } : rest;
}

/** What a press does to some sessions: all of them come back when all are settled, or else the rest leaves. */
export function sorted<T extends { status: string; metadata: Metadata }>(sessions: readonly T[]) {
  const back = sessions.length > 0 && sessions.every(isSettled);
  return {
    back,
    moved: sessions.filter((one) => back || (canSettle(one) && !isSettled(one))),
    /** Their turn runs. */
    refused: back ? [] : sessions.filter((one) => !canSettle(one)),
  };
}
