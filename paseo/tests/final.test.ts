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

test("a turn that ends with other words leaves its reply to the end of the chat", async () => {
  for (const [text, loose] of [
    ["**The widget shows whole names**", undefined],
    ["All done!", true],
  ] as const) {
    const row = { type: "assistant_message", text, messageId: "m" };
    const { paseo, reply, now } = session([{ item: row, timestamp: "2026-12-01T10:01:00Z" }]);
    const { server, run } = fakeServer(paseo);
    recordTurns(server);
    await reply({ headline });
    await run("agent.turn.after", { agent: { id: "a" } });
    assert.equal(readReplies(now())[0]?.loose, loose, text);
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

test("two replies with one headline are told apart by their time", () => {
  const list = ["10", "12"].map((hour): FinalReply => ({
    id: hour,
    at: `2026-12-01T${hour}:00:00Z`,
    headline,
  }));
  const at = (time: string) => finalOf(list, headline, { at: Date.parse(time) })?.final.id;
  assert.equal(at("2026-12-01T10:00:05Z"), "10");
  assert.equal(at("2026-12-01T12:00:05Z"), "12");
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
