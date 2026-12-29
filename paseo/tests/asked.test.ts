import assert from "node:assert/strict";
import { test } from "node:test";
import { blocks, plain } from "../client/blocks.ts";
import { HEADING, replyInstructions } from "../server/reply.ts";
import { recordTurns } from "../server/turn.ts";
import { askedId, endsOf, isAskedSince, withEnds } from "../shared/asked.ts";
import { answerTo, keptComments, waiting } from "../shared/comment.ts";
import {
  DECISIONS,
  INBOX,
  openQuestions,
  READ,
  readDecisions,
  readItems,
  readRead,
} from "../shared/inbox.ts";
import { partOf } from "../shared/reply.ts";
import { readTurn, TURN } from "../shared/turn.ts";
import { fakePaseo } from "./paseo.ts";
import { fakeServer } from "./server.ts";

const ask = (question: string, ...answers: string[]) =>
  `:::ask ${question}\n${answers.map((one) => `- ${one} | It is so.`).join("\n")}\nPick: ${answers[0]}, because it is shorter.\n:::`;
const row = (type: string, clock: string, text = "", messageId = "") => ({
  item: { type, text, ...(messageId ? { messageId } : {}) },
  timestamp: `2026-12-01T${clock}:00Z`,
});
const REPLY = `# Done\n\n${ask("Cut it?", "Yes", "No")}\n\nWords.\n\n${ask("Ship it?", "Now", "Later")}`;
const TURN_ROWS = [
  row("user_message", "10:00", "Do it"),
  row("assistant_message", "10:01", ask("Too early?", "A", "B"), "first"),
  row("assistant_message", "10:05", REPLY, "last"),
];

/** A turn that ends in a session with these rows. */
async function ended(timeline: object[], metadata: Record<string, unknown> = {}) {
  const from = "2026-12-01T10:00:00Z";
  const fake = fakePaseo({
    id: "a",
    metadata: { [TURN]: { from }, ...metadata },
    timeline: timeline as never,
  });
  const { server, run } = fakeServer(fake.paseo);
  recordTurns(server);
  const end = () => run("agent.turn.after", { agent: { id: "a" }, outcome: { kind: "completed" } });
  await end();
  return { now: () => fake.metadata("a"), end };
}

test("the questions of the last message wait once its turn is over, each by its place", async () => {
  const { now, end } = await ended(TURN_ROWS);
  const open = openQuestions(now());
  assert.deepEqual(
    open.map(({ id, question }) => [id, question]),
    [
      ["reply:last:0", "Cut it?"],
      ["reply:last:1", "Ship it?"],
    ],
  );
  assert.equal(open[0]?.options[0]?.recommended, "It is shorter.");
  assert.equal(open[0]?.options[1]?.recommended, undefined);
  assert.ok(open.every((one) => isAskedSince(one, readTurn(now())?.from)));
  assert.ok(readTurn(now())?.to);
  await end();
  assert.equal(readItems(now()).length, 2);
});

test("a question that Moyo Code stored first stays as it is", () => {
  const metadata = {
    [INBOX]: [
      {
        kind: "question",
        id: askedId("last", 0),
        at: "",
        question: "Cut it?",
        why: "",
        context: "",
        options: [],
      },
    ],
  };
  const items = readItems(withEnds(metadata, endsOf(TURN_ROWS))!);
  assert.deepEqual(
    items.map(({ id }) => id),
    ["reply:last:0", "reply:last:1"],
  );
  assert.deepEqual(items[0], metadata[INBOX][0]);
});

test("a question that is asked again waits once, with the answer that was picked", async () => {
  const { now } = await ended(TURN_ROWS);
  const [cut, ship] = openQuestions(now());
  const picked = answerTo(cut!, "B. No");
  const sent = { ...answerTo(ship!, "A. Now"), id: "old", sentAt: "2026-12-01T09:00:00Z" };
  const metadata = {
    ...now(),
    [keptComments.name]: [picked, sent],
    [READ]: { seen: [], answers: {}, drafts: { [ship!.id]: { option: 1, words: "On Monday" } } },
  };
  const again = `${ask("Ship it?", "Now", "Later")}\n${ask("Cut it?", "Yes", "No")}`;
  const rows = [row("user_message", "11:00"), row("assistant_message", "11:01", again, "next")];
  const next = { ...metadata, ...withEnds(metadata, endsOf(rows)) };
  assert.deepEqual(
    openQuestions(next).map(({ id }) => id),
    ["reply:next:0", "reply:next:1"],
  );
  assert.ok(
    readItems(next).every(
      (one) => one.kind === "question" && (one.id.includes("next") || one.again),
    ),
  );
  assert.deepEqual(
    waiting(keptComments.read(next)).map(({ id, question, text }) => [id, question, text]),
    [["answer-reply:next:1", "reply:next:1", "B. No"]],
  );
  assert.deepEqual(readRead(next).drafts, { "reply:next:0": { option: 1, words: "On Monday" } });
});

test("a turn that the next message overtook keeps its questions, and its choices", () => {
  const made = (id: string, at: string) => ({ id, at, decision: id, why: "So", instead: ["Not"] });
  const metadata = {
    [DECISIONS]: [
      made("before", "2026-12-01T09:00:00Z"),
      made("one", "2026-12-01T10:02:00Z"),
      made("two", "2026-12-01T10:07:00Z"),
    ],
  };
  const rows = [
    ...TURN_ROWS,
    row("user_message", "10:06", "And this"),
    row("assistant_message", "10:08", "On it.", "new"),
  ];
  const next = withEnds(metadata, endsOf(rows))!;
  assert.equal(readItems(next).length, 2);
  assert.deepEqual(
    readDecisions(next).map(({ reply }) => reply),
    [undefined, "last", "new"],
  );
  // Nothing is left to note.
  assert.equal(withEnds({ ...metadata, ...next }, endsOf(rows)), null);
});

test("a block is one part of a reply, and one that is still written has whole lines alone", () => {
  const parts = blocks(REPLY).map(({ text }) => plain(text));
  assert.deepEqual(parts, ["Done", "Cut it?", "Words.", "Ship it?"]);
  const half = blocks("Words.\n\n:::ask Cut it?\n- Yes | It is so.\n- No | It", false);
  const drawn = partOf(half.at(-1)!.text);
  assert.ok(drawn?.is === "ask");
  assert.deepEqual(
    drawn.of.answers.map(({ words }) => words),
    ["Yes"],
  );
  // Until its first line is there, there is nothing to draw.
  assert.equal(blocks("Words.\n\n:::ask Cut", false).length, 1);
});

test("a session that has the text of another app for its last reply gets no second one", () => {
  assert.equal(replyInstructions([]).length, 1);
  assert.equal(replyInstructions(["# Notes", `${HEADING}\n\nWrite it so.`]).length, 0);
});
