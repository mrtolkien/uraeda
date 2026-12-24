import { useSyncExternalStore } from "react";
import { type Draft, readDrafts } from "./drafts.ts";
import { heardHere, remember, remembered, tellHere } from "./web.ts";

const KEY = "uraeda.drafts";

// The page is the one place where the drafts are: each host has its own copy of this plugin.
let last: { raw: string | null; drafts: readonly Draft[] } = { raw: null, drafts: [] };
export function drafts(): readonly Draft[] {
  const raw = remembered(KEY);
  if (raw !== last.raw) last = { raw, drafts: readDrafts(raw) };
  return last.drafts;
}
export const useDrafts = () => useSyncExternalStore((heard) => heardHere(KEY, heard), drafts);
export const draftOf = (id: string) => drafts().find((draft) => draft.id === id);

function keep(next: readonly Draft[]) {
  remember(KEY, JSON.stringify(next));
  tellHere(KEY);
}

export function addDraft(draft: Pick<Draft, "id" | "host" | "project">) {
  if (!draftOf(draft.id))
    keep([...drafts(), { ...draft, title: "", at: new Date().toISOString() }]);
}

export function changeDraft(id: string, change: Partial<Draft>) {
  const draft = draftOf(id);
  if (!draft) return;
  const next = { ...draft, ...change };
  if (JSON.stringify(next) === JSON.stringify(draft)) return;
  keep(drafts().map((one) => (one.id === id ? next : one)));
}

export function dropDrafts(ids: readonly string[]) {
  const left = drafts().filter(({ id }) => !ids.includes(id));
  if (left.length < drafts().length) keep(left);
}
