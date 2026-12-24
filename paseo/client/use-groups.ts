import { type ProjectRef, useWorkspaces, type WorkspaceRef } from "@getpaseo/plugin/client";
import { useMemo } from "react";
import type { Draft } from "./drafts.ts";
import { byPlace, NO_PROJECT } from "./order.ts";
import type { Folders } from "./use-folders.ts";

/** A project of the sidebar, with what is in it. */
export interface Group {
  key: string;
  items: readonly WorkspaceRef[];
  drafts: readonly Draft[];
  /** Missing where a workspace says it: a project can have drafts alone. */
  project?: ProjectRef;
}

const NONE: readonly Draft[] = [];

/** The projects, in the order that the user gave them. */
export function useGroups(
  order: readonly string[],
  drafts: readonly Draft[],
  folders: Folders,
): readonly Group[] {
  const compare = useMemo(() => byPlace(order), [order]);
  const groups = useWorkspaces({
    orderBy: (a, b) => compare(a, b) || (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
    groupBy: (workspace) => workspace.projectId ?? NO_PROJECT,
  });
  return useMemo(() => {
    const written = new Map<string, Draft[]>();
    const alone = new Map<string, { project?: ProjectRef; name: string | null }>();
    const known = new Set(groups.map(({ key }) => key));
    for (const draft of drafts) {
      const found = folders(draft.host, draft.project);
      // A project that Paseo has no more keeps no draft out of reach.
      const key = draft.project && (found || known.has(draft.project)) ? draft.project : NO_PROJECT;
      written.set(key, [draft, ...(written.get(key) ?? [])]);
      if (!known.has(key)) alone.set(key, { project: found?.ref, name: found?.name ?? null });
    }
    const all: Group[] = groups.map(({ key, items }) => ({
      key,
      items,
      drafts: written.get(key) ?? NONE,
    }));
    const placeOf = (key: string, name: string | null) => ({
      projectId: key === NO_PROJECT ? null : key,
      projectDisplayName: name,
    });
    const nameOf = (key: string) => {
      const [first] = groups.find((group) => group.key === key)?.items ?? [];
      return alone.get(key)?.name ?? (first && folders(first.hostId, key)?.name) ?? null;
    };
    for (const [key, { project }] of alone)
      all.push({ key, items: [], drafts: written.get(key) ?? NONE, project });
    if (alone.size)
      all.sort((a, b) => compare(placeOf(a.key, nameOf(a.key)), placeOf(b.key, nameOf(b.key))));
    return all;
  }, [groups, drafts, folders, compare]);
}
