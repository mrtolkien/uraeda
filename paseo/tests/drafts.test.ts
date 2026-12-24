import assert from "node:assert/strict";
import { test } from "node:test";
import { type Draft, keptOf, PASEOS_OWN, readDrafts, tidied, titleOf } from "../client/drafts.ts";

const draft: Draft = { id: "a", host: "h", project: "p", title: "", at: "2026-12-24" };
const written: Draft = { ...draft, title: "Add a map" };
/** Paseo's own copy of its drafts, as Paseo 0.22.4 writes it. */
const paseos = (key: string, text: string, more: object = {}) =>
  JSON.stringify({
    state: {
      drafts: { [key]: { input: { text, attachments: [] }, lifecycle: "active", ...more } },
    },
    version: 5,
  });
const kept = (text: string, more?: object) =>
  keptOf(paseos("new-workspace:draft:a", text, more), "a");
const picture = { input: { text: "", attachments: [{ kind: "image" }] } };

test("an empty draft goes once it is left, and any other stays", () => {
  assert.equal(tidied(draft, kept(" \n")), null);
  assert.equal(tidied(draft, keptOf(paseos("other", "Words"), "a")), null);
  assert.equal(tidied(draft, kept("\nAdd a map\nof Lyon"))?.title, "Add a map");
  assert.deepEqual(tidied(draft, kept("", picture)), draft);
  // The page still has its words, and Paseo did not write them down yet.
  assert.deepEqual(tidied(written, kept("")), written);
});

test("a draft that was sent goes, whatever its row says", () => {
  assert.equal(tidied(written, kept("", { lifecycle: "sent" })), null);
});

test("a draft stays when Paseo keeps its own in another form", () => {
  for (const raw of [null, "{", "{}", JSON.stringify({ state: { drafts: [1] } })])
    assert.deepEqual(tidied(draft, keptOf(raw, "a")), draft);
  assert.deepEqual(tidied(draft, kept("", { input: "Words" })), draft);
});

test("the draft that Paseo keeps with no id is found too", () => {
  assert.deepEqual(keptOf(paseos("new-workspace", "Words"), PASEOS_OWN), {
    words: "Words",
    attached: false,
    sent: false,
  });
});

test("one broken draft does not take the others away", () => {
  assert.deepEqual(readDrafts(JSON.stringify([written, { id: 3 }])), [written]);
  assert.deepEqual(readDrafts("{"), []);
  assert.equal(titleOf("\n  Fix the map  \nIt is late"), "Fix the map");
});

test("the marks of pasted pictures do not name a draft that has words", () => {
  assert.equal(titleOf("[Image 1] [Image 2] Fix the map"), "Fix the map");
  assert.equal(titleOf("[Image 1] \nFix the map"), "Fix the map");
  assert.equal(titleOf("Make it like [Image 1] but wider"), "Make it like [Image 1] but wider");
  assert.equal(titleOf("[Image 1] "), "Image 1");
});
