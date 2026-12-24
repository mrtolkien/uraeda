import { type Noted, notesIn, type Pin } from "./pins.ts";
import { written } from "./use-pins.ts";
import {
  chatIsShown,
  comesTrue,
  type Picture,
  readPicture,
  sameBytes,
  type Shown,
  wordsIn,
} from "./web-annotate.ts";
import { boxOf } from "./web-dock.ts";
import type { PageNode } from "./web.ts";

/** A picture to write notes on. */
export interface Job {
  id: number;
  picture: Picture;
  /** The bytes that were on the screen: with `had`, `picture` is the one without its numbers. */
  shown: Blob;
  /** The session whose message box takes it, asked when it goes there. */
  agentId(): string | null;
  /** Its place in the message box, when it is taken from there, and what is written about it. */
  place: number | null;
  noted: ReturnType<typeof notesIn>;
  /** How many notes it came with, that can no longer be moved or taken out. */
  marked: number;
  /** The notes of a picture that was annotated here, to go on with. */
  had: Made | null;
  /** What is written so far, for a view that is drawn again elsewhere. */
  kept?: readonly Pin[];
  /** The user wrote or took out a note, and it did not go in the message box yet. */
  changed?: boolean;
}
export interface Made extends Noted {
  picture: Picture;
  /** The picture with its numbers, as it was sent. */
  blob: Blob;
}

/** The chats on the page, by the place of their pills. */
export const chats = new Map<string, unknown>();
/** What was annotated since the app started: its notes can still be changed. */
const made: Made[] = [];
const KEPT = 10;
export function remember(one: Made) {
  made.push(one);
  made.splice(0, made.length - KEPT);
}

/** Pictures whose tab was closed, or given to another file, before their notes were sent. */
const unsent: Job[] = [];
export function keepUnsent(jobs: readonly Job[]) {
  unsent.push(...jobs.filter(({ kept }) => written(kept ?? []).length));
  unsent.splice(0, unsent.length - KEPT);
}
/** The notes of a picture that is opened again. */
export async function takeUnsent({ blob }: Picture): Promise<Job["kept"]> {
  for (const one of unsent)
    if (await sameBytes(one.picture.blob, blob))
      return unsent.splice(unsent.indexOf(one), 1)[0]!.kept;
  return undefined;
}

let ids = 0;
export async function jobOf(
  uri: string,
  agentId: Job["agentId"],
  { place = null, marked = 0 }: Partial<Shown> = {},
): Promise<Job> {
  const read = await readPicture(uri);
  let had: Made | null = null;
  for (const one of made) if (await sameBytes(one.blob, read.blob)) had = one;
  const box = place === null ? null : boxOf(chats.get(agentId() ?? ""));
  const noted = place === null ? null : notesIn(wordsIn(box), place);
  const picture = had?.picture ?? read;
  return { id: ++ids, picture, shown: read.blob, agentId, place, noted, marked, had };
}
let reveal: (agentId: string) => void = () => {};
export const revealWith = (how: typeof reveal) => void (reveal = how);

/** Brings a chat to the front. Another tab can cover it. */
export async function bring(agentId: string): Promise<void> {
  const isShown = () => chatIsShown(chats.get(agentId));
  if (isShown()) return;
  reveal(agentId);
  await comesTrue(isShown);
}

/** The message box that takes the picture, with its chat in front. */
export async function boxFor({ agentId }: Job): Promise<PageNode> {
  const chat = agentId();
  if (!chat) throw new Error("Open a chat first.");
  await bring(chat);
  const box = boxOf(chats.get(chat));
  if (!box) throw new Error("The message box is not on the page.");
  return box;
}
