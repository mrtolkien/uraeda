import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

/** The order the user gave the projects of the sidebar, kept on the host for all their devices. */
export const projectOrder = defineSettings({
  id: "projects",
  scope: "host",
  version: 1,
  schema: z.object({ order: z.array(z.string()).default([]) }),
});
