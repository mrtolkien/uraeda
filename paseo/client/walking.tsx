import { useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import { type Job, jobOf } from "./jobs.ts";
import type { Theme } from "./look.ts";
import { Editor } from "./notes-view.tsx";

/** Pictures that the arrows go through. */
export interface Pictures {
  /** The place of the one that is shown first. */
  at: number;
  many: number;
  /** One of them as a `data:` address. */
  read(at: number): Promise<string | null>;
  /** How many numbers one has in it already, when it was sent with notes. */
  marked?(at: number): number;
}

/**
 * A picture over the page, from which the arrows reach the others. What is written on one stays on it
 * while the user looks at another. The picture before stays until the next is read.
 */
export function Walk({
  agentId,
  first,
  pictures,
  theme,
  compact,
  leave,
  otherwise,
}: {
  agentId: string;
  /** What is open before the others are known: a picture that was pressed in the chat. */
  first?: Job;
  pictures: Pictures | null;
  theme: Theme;
  compact: boolean;
  leave(): void;
  /** What to do when the one that was asked for cannot be shown, in place of saying so. */
  otherwise?: (() => void) | undefined;
}) {
  const jobs = useRef(new Map<number, Job>()).current;
  /** Those that are being read: a second press waits for the same one, which keeps its notes. */
  const coming = useRef(new Map<number, Promise<Job>>()).current;
  const [shown, setShown] = useState<{ job: Job; at: number } | null>(null);
  const wanted = useRef(0);
  const toast = useToast();

  const read = async (at: number) => {
    const uri = await pictures!.read(at);
    if (!uri) throw new Error("It is gone.");
    const job = await jobOf(uri, () => agentId, { marked: pictures!.marked?.(at) ?? 0 });
    jobs.set(at, job);
    return job;
  };
  const show = async (at: number) => {
    wanted.current = at;
    try {
      let next = jobs.get(at) ?? coming.get(at);
      if (!next) {
        next = read(at).finally(() => coming.delete(at));
        coming.set(at, next);
      }
      const job = await next;
      // Another press came meanwhile.
      if (wanted.current === at) setShown({ job, at });
    } catch {
      if (shown) wanted.current = shown.at;
      else if (!first) {
        leave();
        if (otherwise) return otherwise();
      }
      toast.error("The picture cannot be shown.");
    }
  };

  useEffect(() => {
    if (!pictures) return;
    if (first) jobs.set(pictures.at, first);
    void show(pictures.at);
    // Once, when they are known.
  }, [pictures]);

  const job = shown?.job ?? first;
  if (!job) return null;
  const others =
    shown && pictures
      ? {
          at: shown.at,
          many: pictures.many,
          go: (by: 1 | -1) => void show((wanted.current + pictures.many + by) % pictures.many),
          all: () => [...jobs].sort(([one], [other]) => one - other).map(([, each]) => each),
        }
      : undefined;
  return <Editor job={job} theme={theme} compact={compact} others={others} leave={leave} />;
}
