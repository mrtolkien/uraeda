import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

/** Each app says hello as it loads the plugin, so that what a script said meanwhile is shown at once. */
export const hello = defineRpc({ name: "hello", input: z.object({}), output: z.object({}) });
