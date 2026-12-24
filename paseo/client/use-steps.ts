import { useAgent, useRpc } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { readFiles, readPicture, readSubagents } from "../shared/flow.ts";
import type { Progress } from "../shared/progress.ts";
import { type Step, stepsOf } from "./steps.ts";

/** The steps of a session. Null until the files of its folder are known. */
export function useSteps(agentId: string, progress: Progress, now: number): Step[] | null {
  const read = useRpc(readFiles);
  const metadata = useAgent(agentId, (agent) => agent.metadata) ?? {};
  const at = useAgent(agentId, (agent) => `${agent.status} ${agent.lastActivityAt.slice(0, 16)}`);
  const { data: written, isPending } = useQuery({
    queryKey: ["flow", agentId, at, progress.stage],
    queryFn: () => read({ agentId }),
    placeholderData: (last) => last,
  });
  return isPending ? null : stepsOf(progress, written ?? [], readSubagents(metadata), now);
}

/** A picture's `data:` address, once it is read. */
export function usePicture(agentId: string, path: string) {
  const read = useRpc(readPicture);
  return useQuery({
    queryKey: ["flow-picture", agentId, path],
    queryFn: () => read({ agentId, path }),
    staleTime: Infinity,
  }).data;
}
