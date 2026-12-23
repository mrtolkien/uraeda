import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

/** A Mermaid diagram as an SVG, whose colours are the variables of Pele. */
export const drawDiagram = defineRpc({
  name: "diagram.draw",
  /** With a width, a diagram that is wider turns from left to right into top to bottom. */
  input: z.object({ source: z.string(), width: z.number().optional() }),
  output: z.discriminatedUnion("ok", [
    z.object({
      ok: z.literal(true),
      svg: z.string(),
      width: z.number(),
      height: z.number(),
      type: z.string(),
    }),
    z.object({ ok: z.literal(false), why: z.string() }),
  ]),
});

/** What a reply names, read when the pointer rests on it: some lines of a file, or a pull request. */
export const peekFile = defineRpc({
  name: "peek.file",
  input: z.object({ agentId: z.string(), path: z.string(), line: z.number().optional() }),
  output: z
    .object({
      path: z.string(),
      first: z.number(),
      total: z.number(),
      lines: z.array(z.string()),
    })
    .nullable(),
});

export const peekPull = defineRpc({
  name: "peek.pull",
  input: z.object({ agentId: z.string(), url: z.string() }),
  output: z
    .object({
      title: z.string(),
      number: z.number(),
      state: z.string(),
      additions: z.number().nullable(),
      deletions: z.number().nullable(),
    })
    .nullable(),
});
