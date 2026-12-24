import { useCallback, useSyncExternalStore } from "react";

/** What is written in a sheet over a chat: the answer to a question, or a comment. */
export interface OpenField {
  kind: "answer" | "comment";
  id: string;
}

const fields = new Map<string, OpenField>();
const listeners = new Set<() => void>();
const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
function set(agentId: string, field: OpenField | null) {
  if (field) fields.set(agentId, field);
  else if (!fields.delete(agentId)) return;
  listeners.forEach((listener) => listener());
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
