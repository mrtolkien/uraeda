import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { headlineOf, partsIn } from "../shared/reply.ts";

const FOLDER = join(import.meta.dirname, "replies");

test("each text is read as Moyo Code reads it", () => {
  const texts = readdirSync(FOLDER).filter((name) => name.endsWith(".md"));
  assert.ok(texts.length >= 16);
  for (const name of texts) {
    const text = readFileSync(join(FOLDER, name), "utf8");
    const { headline, blocks } = JSON.parse(
      readFileSync(join(FOLDER, name.replace(".md", ".json")), "utf8"),
    );
    // What is wrong with a block is told to its agent by Moyo Code alone.
    const wanted = blocks.map(({ line, part }: { line: number; part: object }) => ({ line, part }));
    assert.deepEqual(
      { headline: headlineOf(text), blocks: partsIn(text) },
      { headline, blocks: wanted },
      name,
    );
  }
});
