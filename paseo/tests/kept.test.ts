import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { change, changesOf, type Do, flush, heard, shown, WRITTEN } from "../client/kept.ts";
import { answerActs } from "../server/acts.ts";
import { doAct } from "../shared/acts.ts";
import { type Comment, keptComments, waiting } from "../shared/comment.ts";
import { INBOX, keptRead, READ, readRead } from "../shared/inbox.ts";
import { fakePaseo } from "./paseo.ts";
import { fakeServer } from "./server.ts";

const at = "2026-12-01T10:00:00Z";
const message = (id: string) => ({ kind: "message", id, at, about: "Subject", message: "Words" });
const question = {
  kind: "question",
  id: "q",
  at,
  question: "Which day?",
  why: "",
  context: "",
  options: ["Monday", "Tuesday"].map((answer) => ({ answer, effect: "", pros: [], cons: [] })),
};
const field = (text: string): Comment => ({
  id: "f",
  reply: "r",
  block: 0,
  passage: "Passage",
  text,
  sentAt: null,
  open: "chat",
});
/** Lets the queue of a session go through what is due. */
const rest = async () => {
  for (let turn = 0; turn < 10; turn++) await new Promise((resolve) => setImmediate(resolve));
};
/** The plugin's changes are drawn for a moment more: each test has a session of its own. */
let last = 0;
let id = "";
const host = (metadata: Record<string, unknown> = {}) => {
  const { paseo, metadata: of } = fakePaseo({ id, metadata });
  const { server, ask } = fakeServer(paseo);
  answerActs(server);
  const send: Do = (act) => ask(doAct, act);
  return { send, stored: () => of(id) };
};
beforeEach(() => {
  id = `session ${last++}`;
  mock.timers.reset();
  mock.timers.enable({ apis: ["setTimeout"] });
});

test("two quick acts on one session are both kept", async () => {
  const { send, stored } = host({ [INBOX]: [message("1"), message("2")] });
  await Promise.all([change(send, id, "see", [["1"]]), change(send, id, "archive", [["2"], true])]);
  const { seen, archived } = readRead(stored());
  assert.deepEqual([seen, archived], [["1", "2"], ["2"]]);
});

test("two devices that act at the same time both keep what they did", async () => {
  const { send, stored } = host({ [INBOX]: [message("1"), question] });
  const other = (await import(`${"../client/kept.ts"}?another`)) as { change: typeof change };
  await Promise.all([
    change(send, id, "answer", ["q", "B. Tuesday", at]),
    other.change(send, id, "check", [at]),
    change(send, id, "finish", [field("Mine")]),
    other.change(send, id, "finish", [{ ...field("Theirs"), id: "theirs" }]),
  ]);
  const { answers, checked } = readRead(stored());
  assert.deepEqual([answers.q?.answer, checked], ["B. Tuesday", at]);
  const texts = waiting(keptComments.read(stored())).map((one) => one.text);
  assert.deepEqual(texts.sort(), ["Mine", "Theirs"]);
});

test("the words of a field are shown at each key, and stored once the typing rests", async () => {
  const { send, stored } = host();
  const type = (text: string) =>
    change(send, id, "write", [field(text)], { name: "f", wait: WRITTEN });
  const seen = () => shown(id, keptComments, stored())[0]?.text;
  const kept = () => keptComments.read(stored())[0]?.text;
  void type("Hal");
  mock.timers.tick(WRITTEN - 1);
  void type("Half a");
  assert.equal(seen(), "Half a");
  mock.timers.tick(WRITTEN - 1);
  await rest();
  assert.equal(kept(), undefined);
  mock.timers.tick(1);
  await rest();
  assert.equal(kept(), "Half a");
  // The host says older words than those that were typed since.
  void type("Half a comment");
  heard(id, keptComments, stored());
  assert.equal(seen(), "Half a comment");
  flush(id);
  await rest();
  assert.equal(kept(), "Half a comment");
});

test("a change is drawn until the host has it", async () => {
  const { send, stored } = host({ [INBOX]: [message("1")] });
  const old = structuredClone(stored());
  await change(send, id, "see", [["1"]]);
  heard(id, keptRead, old);
  assert.deepEqual(shown(id, keptRead, old).seen, ["1"]);
  heard(id, keptRead, stored());
  assert.equal(changesOf(id), undefined);
});

test("a host that is away for an hour loses nothing", async () => {
  mock.method(console, "warn", () => {});
  const { send, stored } = host();
  let away = true;
  const flaky: Do = async (act) => {
    if (away) throw new Error("The host is away");
    return send(act);
  };
  void change(flaky, id, "finish", [field("Words")]);
  for (let second = 0; second < 3600; second += 15) {
    await rest();
    mock.timers.tick(15_000);
  }
  assert.deepEqual(waiting(shown(id, keptComments, stored())).length, 1);
  away = false;
  await rest();
  mock.timers.tick(15_000);
  await rest();
  assert.equal(waiting(keptComments.read(stored()))[0]?.text, "Words");
});

test("an answer picked and not sent is there again, and gone once sent", async () => {
  const { send, stored } = host({ [INBOX]: [question] });
  const pick = { option: 1, words: "but only" };
  await change(send, id, "draft", ["q", pick]);
  assert.deepEqual(readRead(stored()).drafts, { q: pick });
  await change(send, id, "answer", ["q", "B. Tuesday", at]);
  const { drafts, answers } = readRead(stored());
  assert.deepEqual([drafts, answers.q?.answer], [undefined, "B. Tuesday"]);
  // Its message failed: the question waits again.
  await change(send, id, "answer", ["q", null, ""]);
  assert.deepEqual(readRead(stored()).answers, {});
});

test("an answer that cannot be read leaves the others", () => {
  const good = { q: { answer: "Yes", at } };
  const read = readRead({
    [READ]: { answers: { ...good, p: "No" }, drafts: { q: { option: 1, words: "" }, p: 4 } },
  });
  assert.deepEqual([read.answers, Object.keys(read.drafts ?? {})], [good, ["q"]]);
});

test("nothing is kept of what left the inbox", async () => {
  const gone = { seen: ["old", "1"], archived: ["old"], answers: { old: { answer: "", at } } };
  const { send, stored } = host({ [INBOX]: [message("1")], [READ]: gone });
  await change(send, id, "check", [at]);
  assert.deepEqual(stored()[READ], { seen: ["1"], answers: {}, checked: at });
});
