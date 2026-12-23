import { readFeature } from "../shared/feature.ts";
import { type Kind, type Part, readProgress } from "../shared/progress.ts";
import type { Metadata } from "../shared/stored.ts";

/** What sort of work a session is, said by its icon: colour is kept for its state. */
export const KIND: Record<Kind, { icon: string; word: string }> = {
  feature: { icon: "Sparkles", word: "Feature" },
  change: { icon: "Pencil", word: "Change" },
  fix: { icon: "Bug", word: "Fix" },
  feedback: { icon: "Megaphone", word: "Feedback" },
  release: { icon: "Rocket", word: "Release" },
  build: { icon: "Hammer", word: "Build" },
  question: { icon: "CircleHelp", word: "Question" },
  job: { icon: "CalendarClock", word: "Job" },
};

const kindOfFolder = (folder: string | undefined): Kind | undefined =>
  folder === undefined ? undefined : folder.startsWith("specs/changes/") ? "change" : "feature";

export const kindOf = (metadata: Metadata): Kind | undefined =>
  readProgress(metadata).kind ?? kindOfFolder(readFeature(metadata)?.folder);

/** These have more to show than their chat: their overview opens by itself. */
export const opensOverview = (metadata: Metadata) => {
  const kind = kindOf(metadata);
  return kind !== undefined && kind !== "question" && kind !== "change";
};

export const partsTitle = (kind: Kind | undefined) =>
  kind === "release" || kind === "build" ? "Platforms" : kind === "job" ? "Jobs" : "Parts";

const isOver = ({ state }: Part) => state === "done" || state === "skipped";
export const over = (parts: readonly Part[]) => parts.filter(isOver).length;
export const allOver = (parts: readonly Part[]) => parts.every(isOver);

export const hasFailed = (parts: readonly Part[]) => parts.some(({ state }) => state === "failed");

/** How long something took, or takes. */
export function lasted(from: string, to: number): string {
  const minutes = Math.max(1, Math.round((to - Date.parse(from)) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours < 24) return rest ? `${hours} h ${rest} min` : `${hours} h`;
  const days = `${Math.floor(hours / 24)} d`;
  return hours % 24 ? `${days} ${hours % 24} h` : days;
}
