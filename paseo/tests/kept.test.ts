import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { change, changesOf, flush, heard, shown, WRITTEN } from "../client/kept.ts";
import { type Comment, keptComments, waiting, withFinal, withWritten } from "../shared/comment.ts";
import {
  INBOX,
  keptRead,
  READ,
  readRead,
  withAnswer,
  withArchived,
  withDraft,
  withSeen,
} from "../shared/inbox.ts";
import { fakePaseo } from "./paseo.ts";

const at = "2026-12-01T10:00:00Z";
const message = (id: string) => ({ kind: "message", id, at, about: "", message: "" });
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
  for (let turn = 0; turn < 30; turn++) await new Promise((resolve) => setImmediate(resolve));
};
/** The plugin's changes are drawn for a moment more: each test has a session of its own. */
let last = 0;
let id = "";
const host = (metadata: Record<string, unknown> = {}) => {
  const { paseo, metadata: of } = fakePaseo({ id, metadata });
  return { paseo: paseo as never, stored: () => of(id) };
};
beforeEach(() => {
  id = `session ${last++}`;
  mock.timers.reset();
  mock.timers.enable({ apis: ["setTimeout"] });
});

test("two quick acts on one session are both kept", async () => {
  const { paseo, stored } = host({ [INBOX]: [message("1"), message("2")] });
  await Promise.all([
    change(paseo, id, keptRead, (read) => withSeen(read, ["1"])),
    change(paseo, id, keptRead, (read) => withArchived(read, ["2"], true)),
  ]);
  const { seen, archived } = readRead(stored());
  assert.deepEqual([seen, archived], [["1", "2"], ["2"]]);
});

test("what another device did meanwhile stays", async () => {
  const { paseo, stored } = host();
  const text = { ...field("Mine"), id: "mine" };
  const done = change(paseo, id, keptComments, (list) => withFinal(list, text));
  stored()["uraeda.comments"] = [{ ...field("Theirs"), id: "theirs", open: undefined }];
  await done;
  assert.deepEqual(
    waiting(keptComments.read(stored())).map((one) => one.text),
    ["Theirs", "Mine"],
  );
});

test("the words of a field are shown at each key, and stored once the typing rests", async () => {
  const { paseo, stored } = host();
  const type = (text: string) =>
    change(paseo, id, keptComments, (list) => withWritten(list, field(text)), {
      name: "f",
      wait: WRITTEN,
    });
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
  const { paseo, stored } = host({ [INBOX]: [message("1")] });
  const old = structuredClone(stored());
  await change(paseo, id, keptRead, (read) => withSeen(read, ["1"]));
  heard(id, keptRead, old);
  assert.deepEqual(shown(id, keptRead, old).seen, ["1"]);
  heard(id, keptRead, stored());
  assert.equal(changesOf(id), undefined);
});

test("a host that is away for a moment loses nothing", async () => {
  mock.method(console, "error", () => {});
  const { paseo, stored } = host({ [INBOX]: [message("1")] });
  let away = true;
  const { agents } = paseo as { agents: { ref(id: string): object } };
  const flaky = {
    agents: {
      ref: (one: string) => {
        if (away) throw new Error("The host is away");
        return agents.ref(one);
      },
    },
  } as never;
  void change(flaky, id, keptRead, (read) => withSeen(read, ["1"]));
  await rest();
  assert.deepEqual(shown(id, keptRead, stored()).seen, ["1"]);
  away = false;
  mock.timers.tick(3000);
  await rest();
  assert.deepEqual(readRead(stored()).seen, ["1"]);
});

test("an answer picked and not sent is there again, and gone once sent", async () => {
  const { paseo, stored } = host({ [INBOX]: [question] });
  const pick = { option: 1, words: "but only" };
  await change(paseo, id, keptRead, (read) => withDraft(read, "q", pick));
  assert.deepEqual(readRead(stored()).drafts, { q: pick });
  await change(paseo, id, keptRead, (read) => withAnswer(read, "q", "B. Tuesday", at));
  const { drafts, answers } = readRead(stored());
  assert.deepEqual([drafts, answers.q?.answer], [undefined, "B. Tuesday"]);
});

test("nothing is kept of what left the inbox", async () => {
  const gone = { seen: ["old", "1"], archived: ["old"], answers: { old: { answer: "", at } } };
  const { paseo, stored } = host({ [INBOX]: [message("1")], [READ]: gone });
  await change(paseo, id, keptRead, (read) => ({ ...read, checked: at }));
  assert.deepEqual(stored()[READ], { seen: ["1"], answers: {}, checked: at });
});
