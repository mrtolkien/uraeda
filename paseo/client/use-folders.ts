import { type ProjectRef, useProjects } from "@getpaseo/plugin/client";
import { useMemo } from "react";

interface Folder {
  ref: ProjectRef;
  name: string;
  folder: string;
}
export type Folders = (host: string, project: string | null) => Folder | undefined;

const keyOf = (host: string, project: string) => `${host} ${project}`;

/** The projects of every host, by the ids that a draft keeps. */
export function useFolders(): Folders {
  // A query gives the names of its groups with no other hook: each project is one here.
  const groups = useProjects({
    groupBy: ({ ref, displayName, rootPath }) => ({
      key: ref.key,
      title: `${displayName}\n${rootPath}`,
    }),
  });
  return useMemo(() => {
    const folders = new Map<string, Folder>();
    for (const { title, items } of groups) {
      const [name = "", folder = ""] = (title ?? "").split("\n");
      for (const ref of items) folders.set(keyOf(ref.hostId, ref.id), { ref, name, folder });
    }
    return (host, project) => (project === null ? undefined : folders.get(keyOf(host, project)));
  }, [groups]);
}
