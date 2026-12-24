import { type PluginComposer, useComposer, useNewWorkspace } from "@getpaseo/plugin/client";
import { useEffect, useRef, useState } from "react";
import { changeDraft, draftOf } from "./draft-store.ts";
import { type Draft, DRAFT, PASEOS_OWN, titleOf } from "./drafts.ts";
import { useFolders } from "./use-folders.ts";
import { justOpened, moveDraft, openDraftId, useOpenDraftId } from "./web-drafts.ts";

/** Paseo draws the page of a draft a moment before the address is about it. */
const THERE = 50;

/** The draft that this page is about. The page can stay under another one, with another draft. */
function useOwnDraft(): string | null {
  const open = useOpenDraftId();
  const [own, setOwn] = useState<string | null>(null);
  useEffect(() => {
    if (own !== null || open === null) return;
    const timer = setTimeout(() => setOwn(openDraftId()), THERE);
    return () => clearTimeout(timer);
  }, [own, open]);
  return own;
}

const failed = (error: unknown) => console.error("The draft was not put back as it was", error);

/** In the message box of a new workspace. It draws nothing, and notes what the sidebar shows. */
export function DraftWords() {
  const composer = useComposer();
  return composer.context === "new-workspace" ? <Words composer={composer} /> : null;
}

/** Sending empties the box a moment before the session is there: its row keeps its title so long. */
const EMPTIED = 1000;

function Words({ composer }: { composer: PluginComposer }) {
  const id = useOwnDraft();
  const title = titleOf(composer.prompt);
  // Paseo shows an empty box before it has the words that it kept.
  const written = useRef(false);
  useEffect(() => {
    if (id === null) return;
    if (title) {
      written.current = true;
      changeDraft(id, { title });
    } else if (written.current) {
      const timer = setTimeout(() => changeDraft(id, { title }), EMPTIED);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [id, title]);
  useAgentOf(id, composer);
  return null;
}

/**
 * Paseo has one last model for every new session. A draft keeps the one that it was left with. In a
 * narrow window this is drawn once the user opens Paseo's sheet, too late to put a model back.
 */
function useAgentOf(id: string | null, composer: PluginComposer) {
  const { provider, model, mode, thinking } = composer.agent;
  const [ready, setReady] = useState(() => !justOpened());
  const began = useRef(false);
  useEffect(() => {
    if (id === null || !provider || !model) return;
    if (ready) return changeDraft(id, { agent: { provider, model, mode, thinking } });
    if (began.current) return;
    began.current = true;
    const kept = draftOf(id)?.agent;
    void (kept ? putBack(composer, kept) : Promise.resolve())
      .catch(failed)
      .finally(() => setReady(true));
  }, [id, ready, provider, model, mode, thinking]);
}

async function putBack(composer: PluginComposer, kept: NonNullable<Draft["agent"]>) {
  const { agent } = composer;
  const other = agent.provider !== kept.provider;
  if (other) await composer.setProvider(kept.provider);
  if (other || agent.model !== kept.model) await composer.setModel(kept.model);
  if (kept.mode && agent.mode !== kept.mode) await composer.setMode(kept.mode);
  if (kept.thinking && agent.thinking !== kept.thinking) await composer.setThinking(kept.thinking);
}

/** How long Paseo takes at most to know the project of a page: after that, the page has none. */
const KNOWN = 2000;

/** Beside the project and the branch of a new workspace. Paseo draws it again for each project. */
export function DraftPlace() {
  const { host, project, isolation, baseRef, ...page } = useNewWorkspace();
  const id = useOwnDraft();
  const folders = useFolders();
  const projectId = project?.id ?? null;
  const base = baseRef?.type === "branch" ? baseRef.name : undefined;
  const [ready, setReady] = useState(false);
  const began = useRef(false);
  useEffect(() => {
    if (id === null) return;
    const settle = () => {
      const draft = draftOf(id);
      if (!draft || (draft.host === host.id && draft.project === projectId)) return;
      moveDraft(
        { id, host: host.id, project: projectId },
        folders(host.id, projectId)?.folder ?? null,
      );
    };
    if (projectId) return settle();
    const timer = setTimeout(settle, KNOWN);
    return () => clearTimeout(timer);
  }, [id, host.id, projectId]);
  // The workspace that it becomes carries its id: its row then gives way to the session.
  useEffect(() => {
    if (id !== null && id !== PASEOS_OWN) page.setMetadata({ [DRAFT]: id }).catch(failed);
  }, [id, projectId]);
  useEffect(() => {
    if (id === null || !projectId || !baseRef) return;
    if (ready) return changeDraft(id, { isolation, base });
    if (began.current) return;
    began.current = true;
    const kept = draftOf(id);
    const putBack = async () => {
      if (kept?.isolation && kept.isolation !== isolation) await page.setIsolation(kept.isolation);
      if (kept?.isolation === "worktree" && kept.base && kept.base !== base)
        await page.setBaseRef({ type: "branch", name: kept.base });
    };
    void putBack()
      .catch(failed)
      .finally(() => setReady(true));
  }, [id, ready, projectId, isolation, base, baseRef !== null]);
  return null;
}
