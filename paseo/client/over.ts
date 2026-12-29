import { useSyncExternalStore } from "react";
import type { Pictures } from "./walking.tsx";

/** Pictures of a chat that are open over the page. */
interface Over {
  id: number;
  agentId: string;
  pictures: Pictures;
}

let over: Over | null = null;
let ids = 0;
const listeners = new Set<() => void>();
const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/**
 * Opens them where the chat stays: see `Annotator`. The row or the reply where they were pressed
 * leaves the page when a turn starts or ends, and would take the notes along that are written.
 */
export function walkOver(agentId: string, pictures: Pictures | null) {
  over = pictures && { id: ++ids, agentId, pictures };
  listeners.forEach((listener) => listener());
}
export const useOver = (agentId: string) =>
  useSyncExternalStore(listen, () => (over?.agentId === agentId ? over : null));
