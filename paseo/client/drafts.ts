import { z } from "zod";

/**
 * A session that is written and not started yet. Paseo keeps its words and its pictures, on this
 * device alone, under its id. The rest is here: Paseo forgets it as soon as its page is left.
 */
const draftSchema = z.object({
  id: z.string(),
  /** The host and the project it starts in. Empty and null until its page has them. */
  host: z.string(),
  project: z.string().nullable(),
  /** The first line of its words. */
  title: z.string(),
  at: z.string(),
  agent: z
    .object({
      provider: z.string(),
      model: z.string(),
      mode: z.string().nullable(),
      thinking: z.string().nullable(),
    })
    .optional(),
  isolation: z.enum(["local", "worktree"]).optional(),
  /** The branch that its worktree starts from. */
  base: z.string().optional(),
});
export type Draft = z.infer<typeof draftSchema>;

/** On a workspace: the draft that it was. */
export const DRAFT = "uraeda.draft";
/** Paseo has one draft with no id, for a page that names none. */
export const PASEOS_OWN = "";

const TITLE = 200;

export function readDrafts(raw: string | null): Draft[] {
  try {
    const list = z.array(z.unknown()).parse(JSON.parse(raw ?? "[]"));
    return list.flatMap((one) => draftSchema.safeParse(one).data ?? []);
  } catch {
    return [];
  }
}

/** This plugin writes it where a picture is pasted. */
const PICTURES = /^(\s*\[Image \d+\])+/;

/** The first line with words of the user's own. With pictures alone, it is the first of them. */
export function titleOf(words: string): string {
  const own = words.split("\n").map((line) => line.replace(PICTURES, "").trim());
  const picture = words.match(/\[(Image \d+)\]/)?.[1];
  return (own.find(Boolean) ?? picture ?? "").slice(0, TITLE);
}

/** What Paseo keeps of a draft: nothing at all, or a form that this plugin does not know. */
export type Kept = "unknown" | "nothing" | { words: string; attached: boolean; sent: boolean };

const paseos = z.object({ state: z.object({ drafts: z.record(z.string(), z.unknown()) }) });
const paseosDraft = z.object({
  lifecycle: z.string(),
  input: z.object({ text: z.string(), attachments: z.array(z.unknown()) }),
});

/** Paseo has no way to ask for a draft that is not on screen: its own copy on the page is read. */
export function keptOf(raw: string | null, id: string): Kept {
  try {
    const all = paseos.parse(JSON.parse(raw ?? "")).state.drafts;
    const one = all[id === PASEOS_OWN ? "new-workspace" : `new-workspace:draft:${id}`];
    if (!one) return "nothing";
    const { lifecycle, input } = paseosDraft.parse(one);
    const attached = input.attachments.length > 0;
    return { words: input.text, attached, sent: lifecycle !== "active" };
  } catch {
    return "unknown";
  }
}

/**
 * A draft once its page is left. Null when it holds nothing, so that no press on ⌘N leaves a row
 * behind. In doubt, it stays: the user can discard it, and could not find it again.
 */
export function tidied(draft: Draft, kept: Kept): Draft | null {
  if (kept === "unknown") return draft;
  if (kept === "nothing") return draft.title ? draft : null;
  if (kept.sent) return null;
  // Its words can be on the page still, before Paseo writes them down: the row has their title.
  const title = titleOf(kept.words) || draft.title;
  return title || kept.attached ? { ...draft, title } : null;
}
