import assert from "node:assert/strict";
import { test } from "node:test";
import { type Box, focusBox, select, selectionOf, wordsOf, write } from "../client/web-box.ts";

/** A stand-in for the nodes of a page, with what the message box is read by. */
class Part {
  readonly childNodes: Part[];
  readonly nodeType: number;
  readonly text: string;
  readonly attributes: Record<string, string>;
  constructor(
    nodeType: number,
    text: string,
    childNodes: Part[] = [],
    attributes: Record<string, string> = {},
  ) {
    [this.nodeType, this.text, this.childNodes] = [nodeType, text, childNodes];
    this.attributes = attributes;
  }
  get textContent(): string {
    return this.nodeType === 3 ? this.text : this.childNodes.map((one) => one.textContent).join("");
  }
  getAttribute(name: string) {
    return this.attributes[name] ?? null;
  }
  contains(other: unknown): boolean {
    return other === this || this.childNodes.some((one) => one.contains(other));
  }
}
const text = (words: string) => new Part(3, words);
const element = (children: Part[] = [], attributes?: Record<string, string>) =>
  new Part(1, "", children, attributes);
/** As the editor draws one: a short name, and the words it stands for. */
const pill = (source: string, name: string) =>
  element([element([text(name)])], { "data-token-source": source });
/** What the editor adds to a line, to keep the cursor in sight. */
const mark = () => element();

interface Selected {
  anchorNode: Part | null;
  anchorOffset: number;
  focusNode: Part | null;
  focusOffset: number;
}

/** A page with one box, which writes down what it is told. */
function page() {
  const told: string[] = [];
  const selection: Selected & { setBaseAndExtent(...to: [Part, number, Part, number]): void } = {
    anchorNode: null,
    anchorOffset: 0,
    focusNode: null,
    focusOffset: 0,
    setBaseAndExtent(anchorNode, anchorOffset, focusNode, focusOffset) {
      Object.assign(selection, { anchorNode, anchorOffset, focusNode, focusOffset });
    },
  };
  class Data {
    words = "";
    setData(_type: string, words: string) {
      this.words = words;
    }
  }
  class Named {
    readonly name: string;
    readonly clipboardData?: Data;
    constructor(name: string, options: { clipboardData?: Data } = {}) {
      this.name = name;
      this.clipboardData = options.clipboardData;
    }
  }
  const ownerDocument = {
    defaultView: { Event: Named, ClipboardEvent: Named, DataTransfer: Data },
    getSelection: () => selection,
    dispatchEvent: (event: Named) => void told.push(`page ${event.name}`),
    execCommand: (name: string, _ui: boolean, words: string) =>
      Boolean(told.push(`${name} ${JSON.stringify(words)}`)),
  };
  return { told, selection, ownerDocument };
}

/** The editor that the message box is after Paseo 0.22.4. */
function editor(...lines: Part[][]) {
  const { told, selection, ownerDocument } = page();
  const root = element(lines.map((line) => element(line)));
  const box = Object.assign(root, {
    tagName: "DIV",
    ownerDocument,
    focus: () => void told.push("focus"),
    dispatchEvent(event: { name: string; clipboardData: { words: string } }) {
      const { start, end } = selectionOf(box);
      told.push(`${event.name} ${JSON.stringify(event.clipboardData.words)} over ${start}-${end}`);
    },
  }) as unknown as Box;
  return { box, told, selection, lines: root.childNodes };
}

/** "Read @src/app.ts now", an empty line, and "then [[Sync]]". */
const written = () =>
  editor(
    [text("Read "), pill("@src/app.ts", "app.ts"), mark(), text(" now"), mark()],
    [mark()],
    [text("then "), element([text("[[Sync]]")])],
  );
const WORDS = "Read @src/app.ts now\n\nthen [[Sync]]";

test("the editor's words are those that Paseo sends: a pill as its source, a line a paragraph", () => {
  assert.equal(wordsOf(written().box), WORDS);
  assert.equal(wordsOf(editor([mark()]).box), "");
});

test("each place of the words is found again in the editor", () => {
  const { box } = written();
  const pillFrom = WORDS.indexOf("@");
  const pillTo = WORDS.indexOf(" now");
  for (let place = 0; place <= WORDS.length; place++) {
    select(box, place);
    // A pill is one step for the cursor.
    const at = place > pillFrom && place < pillTo ? pillTo : place;
    assert.deepEqual(selectionOf(box), { start: at, end: at }, `place ${place}`);
  }
  select(box, 2, WORDS.length - 3);
  assert.deepEqual(selectionOf(box), { start: 2, end: WORDS.length - 3 });
});

test("a selection dragged backwards, and one of the whole editor, start at their start", () => {
  const { box, selection, lines } = written();
  const [first, , last] = lines as [Part, Part, Part];
  selection.setBaseAndExtent(last.childNodes[0]!, 2, first.childNodes[0]!, 1);
  assert.deepEqual(selectionOf(box), { start: 1, end: WORDS.indexOf("then") + 2 });
  const root = box as unknown as Part;
  selection.setBaseAndExtent(root, 0, root, 3);
  assert.deepEqual(selectionOf(box), { start: 0, end: WORDS.length });
});

test("with the cursor elsewhere, what comes next goes to the end of the editor", () => {
  const { box, selection } = written();
  assert.deepEqual(selectionOf(box), { start: WORDS.length, end: WORDS.length });
  const elsewhere = text("A reply");
  selection.setBaseAndExtent(elsewhere, 0, elsewhere, 3);
  assert.deepEqual(selectionOf(box), { start: WORDS.length, end: WORDS.length });
});

test("the editor hears of the cursor at once, when it is moved and when it gets the keys", () => {
  const { box, told } = written();
  select(box, 3);
  focusBox(box);
  assert.deepEqual(told, ["page selectionchange", "focus", "page selectionchange"]);
});

test("the editor is written to as by a paste, and emptied as by a cut", () => {
  const { box, told } = written();
  select(box, 0, 4);
  write(box, "Open\nnow");
  write(box, "");
  assert.deepEqual(told.slice(1), ['paste "Open\\nnow" over 0-4', 'cut "" over 0-4']);
});

test("a text area is read, written and moved through as the user types", () => {
  const { told, ownerDocument } = page();
  const area = {
    tagName: "TEXTAREA",
    value: "Read the map",
    selectionStart: 4,
    selectionEnd: 8,
    setSelectionRange(start: number, end: number) {
      [area.selectionStart, area.selectionEnd] = [start, end];
    },
    focus: () => void told.push("focus"),
    ownerDocument,
  };
  const box = area as unknown as Box;
  assert.equal(wordsOf(box), "Read the map");
  assert.deepEqual(selectionOf(box), { start: 4, end: 8 });
  select(box, 2);
  assert.deepEqual(selectionOf(box), { start: 2, end: 2 });
  focusBox(box);
  write(box, "[Image 1] ");
  write(box, "");
  assert.deepEqual(told, ["focus", 'insertText "[Image 1] "', 'delete ""']);
});
