import type { PluginClientContext } from "@getpaseo/plugin/client";
import { useSyncExternalStore } from "react";
import { addDraft, changeDraft, draftOf, drafts, dropDrafts } from "./draft-store.ts";
import { type Draft, keptOf, PASEOS_OWN, tidied, titleOf } from "./drafts.ts";
import { SIDEBAR_VIEW } from "./pages.ts";
import {
  BOX,
  LINE,
  page as dom,
  type PageEvent,
  type PageNode,
  remember,
  remembered,
  type TextBox,
  TRAY,
} from "./web.ts";

type Heard = (event: { navigationType?: string | null }) => void;
/** The parts of the page this file uses, over those of `web.ts`. */
interface Page {
  location: { pathname: string; search: string };
  history: {
    state: unknown;
    pushState(state: unknown, unused: string, address: string): void;
    replaceState(state: unknown, unused: string, address: string): void;
  };
  PopStateEvent: new (name: string, options: object) => object;
  dispatchEvent(event: object): void;
  addEventListener(name: string, listener: Heard): void;
  removeEventListener(name: string, listener: Heard): void;
  /** Says each change of address. Paseo's app has it, and an older browser may not. */
  navigation?: Pick<Page, "addEventListener" | "removeEventListener">;
}
const page = dom as unknown as Page | null;

/** Paseo's own app on a phone has no address to change: the sidebar opens its page there. */
export const keepsDrafts = page !== null;

const NEW = "/new";
const PASEOS_STORE = "paseo-drafts";

type Place = Pick<Draft, "id" | "host" | "project">;

/** The draft on screen, from the address of Paseo's page for a new workspace. */
function here(): Place | null {
  if (page?.location.pathname !== NEW) return null;
  const params = new URLSearchParams(page.location.search);
  return {
    id: params.get("draftId") ?? PASEOS_OWN,
    host: params.get("serverId") ?? "",
    project: params.get("projectId"),
  };
}
export const openDraftId = () => here()?.id ?? null;

function watchAddress(heard: Heard) {
  page?.navigation?.addEventListener("currententrychange", heard);
  page?.addEventListener("popstate", heard);
  return () => {
    page?.navigation?.removeEventListener("currententrychange", heard);
    page?.removeEventListener("popstate", heard);
  };
}
export const useOpenDraftId = () => useSyncExternalStore(watchAddress, openDraftId);

/** Paseo reads the folder of the project from the address, until it has the host's projects. */
function addressOf({ id, host, project }: Place, folder: string | null) {
  const params = new URLSearchParams();
  if (host) params.set("serverId", host);
  if (project) params.set("projectId", project);
  else if (host) params.set("noProject", "1");
  if (project && folder) params.set("dir", folder);
  if (id !== PASEOS_OWN) params.set("draftId", id);
  return `${NEW}?${params}`;
}

/**
 * Paseo gives a plugin no way to open its page on a draft, though the page takes one in its
 * address. It follows the address as it does when the user goes back. The state is the current
 * one, so that Paseo goes forward from there, and going back finds the page that was left.
 */
let ours = false;
function follow(address: string, how: "pushState" | "replaceState") {
  if (!page) return;
  ours = true;
  page.history[how](page.history.state, "", address);
  ours = false;
  page.dispatchEvent(new page.PopStateEvent("popstate", { state: page.history.state }));
}

export function openDraft(place: Place, folder: string | null) {
  if (openDraftId() !== place.id) follow(addressOf(place, folder), "pushState");
}

const newId = () =>
  `draft_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10).padEnd(8, "0")}`;

export function startDraft(place: Omit<Place, "id">, folder: string | null) {
  const draft = { ...place, id: newId() };
  addDraft(draft);
  openDraft(draft, folder);
}

/** The draft on screen starts elsewhere now: the page opens there again after a reload. */
export function moveDraft(place: Place, folder: string | null) {
  changeDraft(place.id, { ...place, isolation: undefined, base: undefined });
  if (page && openDraftId() === place.id)
    page.history.replaceState(page.history.state, "", addressOf(place, folder));
}

const seen = (node: PageNode) => node.getBoundingClientRect().width > 0;
const all = (selector: string) => Array.from(dom?.document.querySelectorAll(selector) ?? []);

/** Puts the cursor in the message box when the draft on screen is empty: it is new already. */
export function isBlank(id: string): boolean {
  if (draftOf(id)?.title || all(`${TRAY} ${LINE}`).some(seen)) return false;
  all(BOX).find(seen)?.focus();
  return true;
}

/** Paseo writes the words down a moment after its page is left. */
const WRITTEN = 1500;

function tidy(ids: readonly string[]) {
  const open = openDraftId();
  const raw = remembered(PASEOS_STORE);
  for (const draft of drafts().filter(({ id }) => ids.includes(id) && id !== open)) {
    const next = tidied(draft, keptOf(raw, draft.id));
    if (next) changeDraft(draft.id, next);
    else dropDrafts([draft.id]);
  }
}

/** In a narrow window, no part of this plugin is in the message box: its words are heard here. */
function typed({ target }: PageEvent) {
  const id = openDraftId();
  const box = target.closest?.(BOX) as TextBox | null;
  if (id !== null && box) changeDraft(id, { title: titleOf(box.value) });
}

let opened: { id: string | null; at: number } = { id: null, at: 0 };
/** Later than that, the user may have chosen a model, and the draft's own does not replace it. */
const JUST = 3000;
export const justOpened = () => Date.now() - opened.at < JUST;

/** What Paseo held with no id when the user discarded it: nothing outside its page empties it. */
const DISCARDED = "uraeda.drafts.discarded";
const paseosOwn = () => keptOf(remembered(PASEOS_STORE), PASEOS_OWN);

export function discardDraft(id: string) {
  dropDrafts([id]);
  if (id !== PASEOS_OWN) return;
  const note = () => {
    if (!draftOf(PASEOS_OWN)) remember(DISCARDED, JSON.stringify(paseosOwn()));
  };
  note();
  setTimeout(note, WRITTEN);
}

/** Paseo's draft with no id has words or pictures that the user still wants. */
function holdsOwn() {
  const kept = paseosOwn();
  if (typeof kept === "string" || kept.sent) return false;
  return (kept.words || kept.attached) && remembered(DISCARDED) !== JSON.stringify(kept);
}

/**
 * Each opening of Paseo's page is a draft of its own, however it was opened. Paseo would show the
 * same words again under another project. Words that it holds with no id already get a row, and
 * the next opening is a new draft.
 */
export function keepDrafts(client: PluginClientContext) {
  if (!page) return () => {};
  let last: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pushed = false;
  const look = () => {
    const now = here();
    const again = pushed && now?.id === PASEOS_OWN;
    pushed = false;
    const left = last;
    last = now?.id ?? null;
    if (left !== null && left !== last) setTimeout(() => tidy([left]), WRITTEN);
    if (!now || (draftOf(now.id) && !again)) return;
    if (now.id !== PASEOS_OWN || (holdsOwn() && !draftOf(now.id))) addDraft(now);
    else if (client.sidebarView.isActive(SIDEBAR_VIEW)) {
      const params = new URLSearchParams(page.location.search);
      const id = newId();
      params.set("draftId", id);
      addDraft({ ...now, id });
      follow(`${NEW}?${params}`, "replaceState");
    }
  };
  // Paseo is still in its own change of address when it is heard.
  const heard: Heard = ({ navigationType }) => {
    if (navigationType === "push" && !ours) pushed = true;
    const id = openDraftId();
    if (id !== opened.id) opened = { id, at: Date.now() };
    clearTimeout(timer);
    timer = setTimeout(look, 0);
  };
  const stop = watchAddress(heard);
  dom?.document.addEventListener("input", typed);
  heard({});
  tidy(drafts().map(({ id }) => id));
  return () => {
    stop();
    dom?.document.removeEventListener("input", typed);
    clearTimeout(timer);
  };
}
