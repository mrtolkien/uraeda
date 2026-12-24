import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import {
  comeBack,
  isSend,
  isUnsure,
  leave,
  leaveAlone,
  leftHere,
  paseoShows,
  wasQueued,
} from "../client/leaving.ts";

const MOST = 4000;
beforeEach(() => {
  mock.timers.reset();
  mock.timers.enable({ apis: ["setTimeout"] });
});

test("a send takes all, a cross takes one, and a phone cannot always tell", () => {
  const look = { others: 0, typed: false, crossed: false, touch: false, gone: 1, arrived: false };
  const phone = { ...look, touch: true };
  const cases: [string, typeof look, boolean, boolean][] = [
    ["the last chip and no words", look, true, false],
    ["some chips are left", { ...look, others: 1 }, false, false],
    ["the words are left", { ...look, typed: true }, false, false],
    ["its cross was pressed", { ...look, crossed: true }, false, false],
    ["on a phone, one alone", phone, false, true],
    ["on a phone, one alone, and a message came", { ...phone, arrived: true }, true, false],
    ["on a phone, two at once", { ...phone, gone: 2 }, true, false],
    ["on a phone, beside another", { ...phone, others: 1 }, false, false],
  ];
  for (const [name, one, send, unsure] of cases)
    assert.deepEqual([isSend(one), isUnsure(one)], [send, unsure], name);
});

test("the row of sent comments comes once: with their message, or after a while", () => {
  const rows: string[] = [];
  const show = (row: string) => rows.push(row);
  const arrived = leave(["a", "b"], show, MOST);
  assert.deepEqual(rows, []);
  arrived();
  mock.timers.tick(MOST);
  arrived();
  assert.deepEqual(rows, ["sent-a"]);
  leave(["c"], show, MOST);
  mock.timers.tick(MOST);
  assert.deepEqual(rows, ["sent-a", "sent-c"]);
  assert.ok(leftHere("b") && leftHere("c") && !leftHere("d"));
});

test("comments whose message failed wait again, and their row goes or never comes", () => {
  const rows: string[] = [];
  const hidden: string[] = [];
  const show = (row: string) => rows.push(row);
  const hide = (row: string) => hidden.push(row);
  const arrived = leave(["e", "f"], show, MOST);
  comeBack(["e", "f"], hide);
  arrived();
  mock.timers.tick(MOST);
  assert.deepEqual([rows, hidden, leftHere("e")], [[], [], false]);
  leave(["e"], show, MOST)();
  comeBack(["e"], hide);
  assert.deepEqual([rows, hidden], [["sent-e"], ["sent-e"]]);
  leaveAlone(["g"]);
  assert.ok(leftHere("g"));
  comeBack(["g"], hide);
  assert.deepEqual([hidden, leftHere("g")], [["sent-e"], false]);
});

test("Paseo shows what this device sent, but for a message that waited behind a turn", () => {
  leaveAlone(["h", "i"]);
  assert.deepEqual([paseoShows("h"), paseoShows("j")], [true, false]);
  wasQueued(["h", "i", "j"]);
  assert.deepEqual([paseoShows("h"), leftHere("h"), leftHere("j")], [false, true, false]);
});
