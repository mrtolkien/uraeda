import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cursorAfter,
  namesIn,
  openMention,
  withMention,
  withoutMention,
} from "../client/mention-words.ts";
import { idOf, itemOf, labelled, matching, type Target } from "../shared/mention.ts";

const target = (title: string, over: Partial<Target> = {}): Target => ({
  title,
  workspaceId: `w ${title}`,
  agentId: `a ${title}`,
  project: "todo",
  branch: "main",
  path: "/work/todo",
  status: "idle",
  settled: false,
  createdAt: "2026-12-01T10:00:00Z",
  ...over,
});
const at = (text: string) => openMention(text.replace("|", ""), text.indexOf("|"));

test("two brackets open a mention, up to the cursor", () => {
  assert.deepEqual(at("See [[|"), { from: 4, to: 6, query: "" });
  assert.deepEqual(at("See [[add rec|"), { from: 4, to: 13, query: "add rec" });
  assert.equal(at("See [|"), null);
  assert.equal(at("|[[add"), null);
  assert.equal(at("See [[Add]] and|"), null);
  assert.equal(at("See [[add\nand|"), null);
});

test("a test of the shell opens nothing", () => {
  assert.equal(at("if [[ -f x|"), null);
});

test("a mention written over a closed one takes its place, and the cursor goes after it", () => {
  const open = at("See [[Ad|d a list]] now");
  assert.ok(open);
  assert.deepEqual(withMention("See [[Add a list]] now", open, "Sync"), {
    text: "See [[Sync]] now",
    cursor: 13,
  });
  assert.deepEqual(withMention("See [[", { from: 4, to: 6, query: "" }, "Sync"), {
    text: "See [[Sync]] ",
    cursor: 13,
  });
});

test("a mention that is taken out leaves one space", () => {
  assert.equal(withoutMention("See [[Sync]] now", "Sync"), "See now");
  assert.equal(withoutMention("[[Sync]] now", "Sync"), "now");
  assert.equal(withoutMention("See [[Sync]]", "Sync"), "See ");
});

test("the cursor of an app that does not say it is at the end of the change", () => {
  assert.equal(cursorAfter("See  now", "See [[ now"), 6);
  assert.equal(cursorAfter("See [", "See [["), 6);
});

test("a title with brackets, or on two lines, can be written between brackets", () => {
  const [one] = labelled([target("Fix a[[0]]\nand b")]);
  assert.ok(one);
  assert.equal(one.label, "Fix a((0)) and b");
  assert.deepEqual([...namesIn(`See [[${one.label}]].`)], [one.label]);
});

test("two workspaces with one title have two names, and what the message has keeps its own", () => {
  const list = [
    target("main", { agentId: "new", createdAt: "2026-12-03T10:00:00Z" }),
    target("main", { agentId: "old" }),
    target("main", { agentId: "other", project: "recipes" }),
  ];
  const names = (taken?: Map<string, string>) =>
    Object.fromEntries(labelled(list, taken).map((one) => [idOf(one), one.label]));
  assert.deepEqual(names(), { new: "main (todo) 2", old: "main (todo)", other: "main (recipes)" });
  assert.deepEqual(names(new Map([["main", "new"]])), {
    new: "main",
    old: "main (todo)",
    other: "main (recipes)",
  });
  const [later] = labelled([target("main", { agentId: "b" })], new Map([["main", "gone"]]));
  assert.equal(later?.label, "main (todo) 2");
});

test("the words are found in a title first, then in a project and a branch", () => {
  const list = [
    target("Sync", { project: "recipes" }),
    target("Print a recipe"),
    target("Add a list", { branch: "2027-recurring" }),
  ];
  const found = (query: string) => matching(list, query).map(({ title }) => title);
  assert.deepEqual(found("RECIPE"), ["Print a recipe", "Sync"]);
  assert.deepEqual(found("list 2027"), ["Add a list"]);
  assert.deepEqual(found(""), ["Sync", "Print a recipe", "Add a list"]);
  assert.deepEqual(found("nothing"), []);
});

test("the agent reads which workspace the words name", () => {
  const [one] = labelled([target('Say "hi" <now>', { settled: true, branch: null })]);
  assert.ok(one);
  const { text, id, url } = itemOf(one, "host");
  assert.equal(id, 'a Say "hi" <now>');
  assert.equal(new URL(url).protocol, "paseo:");
  assert.ok(text.startsWith('[[Say "hi" <now>]] in the user\'s message is this workspace'));
  assert.ok(
    text.endsWith(
      '<workspace name="Say &quot;hi&quot; &lt;now&gt;" id="w Say &quot;hi&quot; &lt;now&gt;" agent="a Say &quot;hi&quot; &lt;now&gt;" project="todo" path="/work/todo" status="idle" settled="true" />',
    ),
  );
});
