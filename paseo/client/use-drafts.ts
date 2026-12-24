import { type PluginSidebarViewProps, useWorkspace, useWorkspaces } from "@getpaseo/plugin/client";
import { useEffect, useMemo, useRef } from "react";
import { draftOf, dropDrafts, useDrafts } from "./draft-store.ts";
import { type Draft, DRAFT } from "./drafts.ts";
import type { Folders } from "./use-folders.ts";
import { isBlank, openDraft, startDraft, useOpenDraftId } from "./web-drafts.ts";

type Start = Pick<Draft, "host" | "project">;

/** The drafts as the sidebar shows them, and what opens one. */
export interface Drafts {
  all: readonly Draft[];
  /** The one on screen. */
  open: string | null;
  show(draft: Draft): void;
  start(place: Start): void;
  /** Starts one where the user is, unless the one on screen is empty still. */
  next(): void;
}

/** One that is sent is a workspace now, which carries its id. */
function useSent(all: readonly Draft[]) {
  const ids = new Set(all.map(({ id }) => id));
  const groups = useWorkspaces({
    where: ({ metadata }) => ids.has(String(metadata[DRAFT] ?? "")),
    groupBy: ({ metadata }) => String(metadata[DRAFT]),
  });
  const sent = groups.map(({ key }) => key);
  useEffect(() => {
    if (sent.length) dropDrafts(sent);
  }, [sent.join(" ")]);
}

export function useSidebarDrafts(view: PluginSidebarViewProps, folders: Folders): Drafts {
  const known = useDrafts();
  const open = useOpenDraftId();
  useSent(known);
  const folderOf = ({ host, project }: Start) => folders(host, project)?.folder ?? null;
  const show = (draft: Draft) => {
    openDraft(draft, folderOf(draft));
    view.dismiss();
  };
  const start = (place: Start) => {
    startDraft(place, folderOf(place));
    view.dismiss();
  };
  // Where a new one starts: with what is on screen, or was there last.
  const active = view.active.workspace;
  const project = useWorkspace(active ?? "", (workspace) => workspace.project);
  const last = useRef<Start>({ host: "", project: null });
  const drawn = open === null ? undefined : draftOf(open);
  if (active) last.current = { host: active.hostId, project: project?.id ?? null };
  else if (drawn?.host) last.current = { host: drawn.host, project: drawn.project };
  const all = useMemo(() => known.filter(({ host }) => host), [known]);
  const next = () => {
    if (open === null || !isBlank(open)) start(last.current);
  };
  return { all, open, show, start, next };
}
