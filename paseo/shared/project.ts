import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

const project = z.object({ projectId: z.string() });

/** The project's main branch here, next to the one of its remote. */
const mainState = z.object({
  branch: z.string(),
  /** The remote's commits that are not here, and those that are here alone. */
  behind: z.number(),
  ahead: z.number(),
  /** The newest of the commits to pull. */
  coming: z.array(z.object({ hash: z.string(), title: z.string() })),
  /** What git said, when the remote was asked and did not answer. */
  unreached: z.string().optional(),
});
export type MainState = z.output<typeof mainState>;

/** Null when the project has no remote to pull from. */
export const readMain = defineRpc({
  name: "project.main",
  input: project.extend({ ask: z.boolean() }),
  output: mainState.nullable(),
});

/** Pulls as `git pull` does, with the user's own settings. What does not fit is undone, and said. */
export const pullMain = defineRpc({
  name: "project.pull",
  input: project,
  output: z.object({ state: mainState.nullable(), refused: z.string().optional() }),
});

/** Pictures of the project that look like its icon, as `data:` addresses. */
export const findIcons = defineRpc({
  name: "project.icons",
  input: project,
  output: z.array(
    z.object({
      path: z.string(),
      uri: z.string(),
      /** Paseo takes it as it is. Any other must be made a small square first. */
      fits: z.boolean(),
    }),
  ),
});

/** Gives Paseo a project's icon, in base64, or takes it back with null. */
export const setIcon = defineRpc({
  name: "project.icon",
  input: project.extend({ data: z.string().nullable() }),
  output: z.object({ refused: z.string().optional() }),
});
