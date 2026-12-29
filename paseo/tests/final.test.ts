import type { AgentToolContext } from "@getpaseo/plugin/server";
import assert from "node:assert/strict";
import { test } from "node:test";
import { finalTool } from "../server/final.ts";
import { foldedIn, type Row } from "../server/pictures.ts";
import { recordTurns } from "../server/turn.ts";
import {
  afterHeadline,
  finalInput,
  finalOf,
  type FinalReply,
  readReplies,
  rowShows,
  wordsChanged,
} from "../shared/final.ts";
import { openQuestions, readItems } from "../shared/inbox.ts";
import { TURN } from "../shared/turn.ts";
import { fakePaseo } from "./paseo.ts";
import { fakeServer } from "./server.ts";

const headline = "The widget shows whole names.";
const options = ["Cut it", "Show all"].map((answer) => ({ answer, effect: "It is so." }));
const ask = (question: string) => ({ question, options });

/** A session whose turn started a while ago, and its tool. */
function session(timeline: object[] = []) {
  const metadata = { [TURN]: { from: "2026-12-01T10:00:00.000Z" } };
  const fake = fakePaseo({ id: "a", metadata, timeline: timeline as never });
  const context = { agent: { id: "a" }, paseo: fake.paseo } as unknown as AgentToolContext;
  const reply = (input: object) => finalTool.execute(finalInput.parse(input), context);
  return { ...fake, reply, now: () => fake.metadata("a") };
}

test("the questions of a final reply wait in the inbox, and know the reply that shows them", async () => {
  const { reply, now } = session();
  await reply({ headline, questions: [{ ...ask("How long?"), holds: "For the widget only" }] });
  const [final] = readReplies(now());
  const [question] = openQuestions(now());
  assert.equal(final?.headline, headline);
  assert.equal(question?.reply, final?.id);
  assert.equal(question?.holds, "For the widget only");
});

test("a second reply in one turn takes the place of the first, with its questions", async () => {
  const { reply, now } = session();
  await reply({ headline: "One.", questions: [ask("First?")] });
  await reply({ headline: "Two.", questions: [ask("Second?")] });
  assert.deepEqual(
    readReplies(now()).map((one) => one.headline),
    ["Two."],
  );
  assert.deepEqual(
    openQuestions(now()).map(({ question }) => question),
    ["Second?"],
  );
  assert.equal(readItems(now()).length, 2);
});

test("a question that is asked again in the turn keeps its answer, and the others close", async () => {
  const { reply, now } = session();
  await reply({ headline: "One.", questions: [ask("Ship it?"), ask("Rename it?")] });
  const [ship] = openQuestions(now());
  await reply({ headline: "Two.", questions: [ask("Which colour?"), ask("Ship it?")] });
  const [final] = readReplies(now());
  const open = openQuestions(now());
  assert.deepEqual(
    open.map(({ question }) => question),
    ["Which colour?", "Ship it?"],
  );
  assert.equal(open[1]?.id, ship?.id);
  assert.ok(open.every((one) => one.reply === final?.id));
});

test("a turn that ends with other words, or with none, still shows its reply", async () => {
  const said = (text: string) => ({ type: "assistant_message", text, messageId: "m" });
  const tool = { type: "tool_call", name: "final_reply" };
  for (const [row, loose, after] of [
    [said("**The widget shows whole names**"), undefined, undefined],
    [said("All done!"), true, "m"],
    [tool, true, undefined],
  ] as const) {
    const { paseo, reply, now } = session([{ item: row, timestamp: "2026-12-01T10:01:00Z" }]);
    const { server, run } = fakeServer(paseo);
    recordTurns(server);
    await reply({ headline });
    await run("agent.turn.after", { agent: { id: "a" } });
    const [final] = readReplies(now());
    assert.deepEqual([final?.loose, final?.after], [loose, after]);
    assert.ok(final?.to);
  }
});

test("the last words of a turn are its headline, with marks, and while they are written", () => {
  assert.equal(afterHeadline(headline, "**The widget** shows whole names"), "");
  assert.equal(afterHeadline(headline, `${headline}\n\nOne thing more.`), "One thing more.");
  assert.equal(afterHeadline(headline, "The widget shows"), null);
  assert.equal(afterHeadline(headline, "The widget shows", false), "");
  assert.equal(afterHeadline(headline, "", false), null);
  assert.equal(afterHeadline(headline, "The window", false), null);
});

const kept = (hour: number, more: Partial<FinalReply> = {}): FinalReply => ({
  id: `${hour}`,
  from: `2026-12-01T${hour}:00:00Z`,
  at: `2026-12-01T${hour}:10:00Z`,
  to: `2026-12-01T${hour}:10:30Z`,
  headline,
  ...more,
});
const time = (clock: string) => Date.parse(`2026-12-01T${clock}Z`);

test("the same words are a final reply in its own turn alone, after its call", () => {
  const list = [kept(10), kept(12)];
  const at = (clock: string) => finalOf(list, headline, { at: time(clock) })?.final.id;
  assert.equal(at("10:10:05"), "10");
  assert.equal(at("12:10:05"), "12");
  assert.equal(at("10:02:00"), undefined);
  assert.equal(at("11:00:00"), undefined);
  assert.equal(at("18:00:00"), undefined);
});

test("words that are still written are only the reply of the turn that runs", () => {
  const running = kept(12);
  delete running.to;
  const said = (list: FinalReply[]) =>
    finalOf(list, "The", { at: time("12:10:05"), whole: false })?.final.id;
  assert.equal(said([kept(10), running]), "12");
  assert.equal(said([kept(12)]), undefined);
  assert.equal(said([kept(10)]), undefined);
});

test("the row of a call is empty, but when nothing else shows its reply", () => {
  const at = time("12:10:00");
  const [before, now] = ["2026-12-01T14:00:00Z", "2026-12-01T12:00:00Z"];
  const shows = (list: FinalReply[], from = before, said = headline) =>
    rowShows(list, said, at, from);
  assert.equal(shows([kept(12)]), false);
  assert.equal(shows([kept(12, { loose: true, after: "m" })]), false);
  assert.equal(shows([kept(12, { loose: true })], now), false);
  assert.equal(shows([kept(12, { loose: true })]), true);
  // Another one took its place, and one that is no longer kept.
  assert.equal(shows([kept(12)], before, "One."), false);
  assert.equal(shows([kept(14)]), true);
  assert.equal(shows([]), true);
});

test("a changed text keeps every word that it had, and every one that it has", () => {
  const [before, after] = ["A row is one line high, and is cut.", "A row is two lines high."];
  const pieces = wordsChanged(before, after);
  const without = (kind: string) =>
    pieces
      .filter((one) => one.kind !== kind)
      .map(({ text }) => text)
      .join("")
      .replace(/\s+/g, " ")
      .trim();
  assert.equal(without("new").replace(" .", "."), before);
  assert.equal(without("gone").replace(" .", "."), after);
  assert.deepEqual(wordsChanged("", "New."), [{ text: "New.", kind: "new" }]);
  assert.deepEqual(wordsChanged("Same.", "Same."), [{ text: "Same.", kind: "same" }]);
  assert.deepEqual(
    wordsChanged("a: b", "a:  b").map(({ kind }) => kind),
    ["gone", "new"],
  );
});

test("no letter of a changed text is lost beside spaces that changed too", () => {
  for (const [before, after] of [
    ["one\n\nfoo", "one bar"],
    ["a:\n    old: 1", "a:\n  new: 1"],
    ["a  b c", "a d c"],
    ["cut  ", "whole"],
  ] as const) {
    const text = (without: string) =>
      wordsChanged(before, after)
        .filter(({ kind }) => kind !== without)
        .map((one) => one.text)
        .join("");
    assert.equal(text("gone"), after);
    assert.equal(text("new").replace(/\s/g, ""), before.replace(/\s/g, ""));
  }
});

test("a reply whose turn was overtaken by the next message stands under its own words", async () => {
  const said = (text: string, messageId: string, timestamp: string) => ({
    item: { type: "assistant_message", text, messageId },
    timestamp,
  });
  const { paseo, reply, now } = session([
    said("All done!", "first", "2026-12-01T10:00:30Z"),
    said("On it.", "second", "2099-12-01T10:00:00Z"),
  ]);
  await reply({ headline });
  const { server, run } = fakeServer(paseo);
  recordTurns(server);
  // The next turn began before the end of this one was noted.
  const from = "2099-12-01T09:00:00Z";
  await paseo.agents.ref("a").setMetadata({ [TURN]: { from } });
  await run("agent.turn.after", { agent: { id: "a" } });
  const [final] = readReplies(now());
  assert.deepEqual([final?.to, final?.loose, final?.after], [from, true, "first"]);
});

test("pictures behind the line of a fold are found, and those in sight are left out", () => {
  const read = (filePath: string): Row => ({
    type: "tool_call",
    name: "Read",
    detail: { type: "read", filePath },
  });
  const say = (text: string): Row => ({ type: "assistant_message", text });
  const rows = [
    { type: "user_message", text: "Look", images: [{ path: "/sent.png" }] },
    read("one.png"),
    say("![A look](two.png)"),
    read("three.png"),
    say("Done: ![The result](three.png)"),
  ];
  assert.deepEqual(foldedIn(rows, "/p"), ["/p/one.png", "/p/two.png"]);
  assert.deepEqual(foldedIn(rows.slice(0, 2), "/p"), []);
  // The last words only name it: nobody has seen it.
  const named = [read("one.png"), say("`one.png` is wider than [the other](two.png).")];
  assert.deepEqual(foldedIn(named, "/p"), ["/p/one.png", "/p/two.png"]);
  // Paseo shows what was read as a copy of its own: it is the picture that a final reply names.
  const copies = [
    read("one.png"),
    read("two.png"),
    say("![Image](file:///x/paseo-attachments/a1.png)"),
    say("![Image](file:///x/paseo-attachments/b2.png)"),
    say("Done."),
  ];
  const [first, second] = ["/x/paseo-attachments/a1.png", "/x/paseo-attachments/b2.png"];
  assert.deepEqual(foldedIn(copies, "/p"), [first, second]);
  assert.deepEqual(foldedIn(copies, "/p", ["/p/one.png"]), [second]);
});
