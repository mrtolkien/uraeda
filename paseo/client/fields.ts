import { useCallback, useSyncExternalStore } from "react";

/** What is written in a sheet over a chat: the answer to a question, or a comment. */
export interface OpenField {
  kind: "answer" | "comment";
  id: string;
}

const fields = new Map<string, OpenField>();
/** The questions whose answer is changed, once it is in the message box: in each card of theirs. */
const changed = new Set<string>();
const listeners = new Set<() => void>();
const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const tell = () => listeners.forEach((listener) => listener());
function set(agentId: string, field: OpenField | null) {
  if (field) fields.set(agentId, field);
  else if (!fields.delete(agentId)) return;
  tell();
}

/**
 * Asks the chat for the sheet of a field. A card does not draw it: Paseo folds the card away when
 * the turn ends, and the sheet would close on the words that are typed. See `ChatSheets`.
 */
export const openField = (agentId: string, field: OpenField) => set(agentId, field);

export function useOpenField(agentId: string) {
  const field = useSyncExternalStore(listen, () => fields.get(agentId) ?? null);
  const shut = useCallback(() => set(agentId, null), [agentId]);
  return { field, shut };
}

/** Whether an answer is being changed. The card that stands in for a folded one goes on with it. */
export function useChanging(agentId: string, id: string) {
  const name = JSON.stringify([agentId, id]);
  const changing = useSyncExternalStore(listen, () => changed.has(name));
  const setChanging = (on: boolean) => {
    if (on) changed.add(name);
    else changed.delete(name);
    tell();
  };
  return [changing, setChanging] as const;
}
