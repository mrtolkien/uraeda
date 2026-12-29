import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { answerPictures, foldedIn, picturesIn, type Row } from "../server/pictures.ts";
import { listPictures, readChatPicture } from "../shared/pictures.ts";
import { TURN } from "../shared/turn.ts";
import { fakePaseo } from "./paseo.ts";
import { fakeServer } from "./server.ts";

const said = (text: string): Row => ({ type: "assistant_message", text });
const call = (type: string, filePath: string): Row => ({
  type: "tool_call",
  name: "Read",
  detail: { type, filePath },
});

test("a chat's pictures come in its order, each once", () => {
  const rows: Row[] = [
    { type: "user_message", text: "look", images: [{ path: "/a/pasted.png" }] },
    said("![One](shots/one.png) and [two](<shots/two wide.JPG>), then `shots/three.webp`."),
    call("write", "/p/made.gif"),
    call("edit", "shots/one.png"),
    {
      type: "tool_call",
      name: "mcp__paseo__send_user_message",
      detail: { type: "unknown", input: { message: "See ![sent](file:///t/a%20b.png)" } },
    },
    said("![home](~/shot.png)"),
  ];
  assert.deepEqual(picturesIn(rows, "/p"), [
    "/a/pasted.png",
    "/p/shots/one.png",
    "/p/shots/two wide.JPG",
    "/p/shots/three.webp",
    "/p/made.gif",
    "/t/a b.png",
    join(homedir(), "shot.png"),
  ]);
});

test("a chat holds the pictures that a block shows, and those of its answers", () => {
  const text = `# Two ways

:::ask Which?
- Wide | It fills the row | shots/wide.png
- Small | It leaves room
:::

:::show
/a/b c.png | Before
ui/Card.story.tsx#Empty | Live
:::`;
  assert.deepEqual(picturesIn([said(text)], "/p"), ["/p/shots/wide.png", "/a/b c.png"]);
});

test("what is no picture of this machine is left out", () => {
  const rows: Row[] = [
    said("![web](https://example.com/a.png) ![data](data:image/png;base64,AA.png)"),
    said("`src/main.ts`, `*.png`, `shots/<name>.png`, [the docs](docs/a.md), [50%](a%.txt)"),
    call("read", "/p/notes.md"),
    { type: "tool_call", name: "Shell", detail: { type: "shell" } },
    { type: "user_message", text: "![typed](typed.png)" },
  ];
  assert.deepEqual(picturesIn(rows, "/p"), []);
});

test("a picture that was read and then shown under Paseo's name is one", () => {
  const shown = (name: string) => said(`![Image](file:///h/.paseo/paseo-attachments/${name})`);
  const rows: Row[] = [
    call("read", "/p/first.png"),
    call("read", "/p/second.png"),
    shown("1.jpg"),
    shown("2.jpg"),
    // A screenshot, which no read asked for, and a read that nothing showed.
    shown("screen.png"),
    call("read", "/p/unseen.png"),
    { type: "user_message", text: "go on" },
    shown("later.png"),
  ];
  assert.deepEqual(picturesIn(rows, "/p"), [
    "/h/.paseo/paseo-attachments/1.jpg",
    "/h/.paseo/paseo-attachments/2.jpg",
    "/h/.paseo/paseo-attachments/screen.png",
    "/p/unseen.png",
    "/h/.paseo/paseo-attachments/later.png",
  ]);
});

test("only a picture that the chat holds is read, and while it is there", async (context) => {
  const cwd = mkdtempSync(join(tmpdir(), "pictures-"));
  context.after(() => rmSync(cwd, { recursive: true }));
  const save = (name: string, text: string) => {
    mkdirSync(dirname(join(cwd, name)), { recursive: true });
    writeFileSync(join(cwd, name), text);
  };
  save("shots/one.png", "one");
  save("shots/copy.png", "one");
  save("shots/two.png", "two");
  save("secret.png", "secret");
  save("shots/key.txt", "a key");
  symlinkSync(join(cwd, "shots/key.txt"), join(cwd, "shots/link.png"));
  const text =
    "![a](shots/one.png) ![b](shots/gone.png) ![c](shots/copy.png) ![d](shots/two.png) ![e](shots/link.png)";
  const item = { type: "assistant_message", text };
  const fake = fakePaseo({ id: "a", cwd, timeline: [{ item, timestamp: "" }] });
  const { server, ask } = fakeServer(fake.paseo);
  answerPictures(server);
  const one = { agentId: "a", path: join(cwd, "shots/one.png") };
  const read = `data:image/png;base64,${Buffer.from("one").toString("base64")}`;
  // Its row asks for it before anything listed it, by the name that the agent used.
  assert.equal(await ask(readChatPicture, { agentId: "a", path: "shots/one.png" }), read);
  const list = async () =>
    ((await ask(listPictures, { agentId: "a" })) as { path: string; name: string }[]).map(
      ({ path, name }) => [path, name],
    );
  // The copy of the first is the same picture.
  assert.deepEqual(await list(), [
    [one.path, "one.png"],
    [join(cwd, "shots/two.png"), "two.png"],
  ]);
  assert.equal(await ask(readChatPicture, one), read);
  assert.equal(await ask(readChatPicture, { agentId: "a", path: join(cwd, "secret.png") }), null);
  assert.equal(await ask(readChatPicture, { agentId: "b", path: one.path }), null);
  // Its name is a picture's, and what it leads to is not.
  assert.equal(await ask(readChatPicture, { agentId: "a", path: "shots/link.png" }), null);
  // Listed again without it, as when a copy of it takes its place: a view still has its path.
  item.text = "![c](shots/copy.png)";
  assert.deepEqual(await list(), [[join(cwd, "shots/copy.png"), "copy.png"]]);
  assert.notEqual(await ask(readChatPicture, one), null);
});

test("a picture is found by the name that a tool gave it, whatever signs it has", async (context) => {
  const cwd = mkdtempSync(join(tmpdir(), "pictures-"));
  context.after(() => rmSync(cwd, { recursive: true }));
  const names = ["$id.png", "shot {1}.png", "what?.png", "a%20b.png", "100%.png"];
  for (const name of names) writeFileSync(join(cwd, name), name);
  const timeline = names.map((name) => ({ item: call("read", name), timestamp: "" })) as never;
  const { server, ask } = fakeServer(fakePaseo({ id: "a", cwd, timeline }).paseo);
  answerPictures(server);
  for (const name of names)
    assert.equal(
      await ask(readChatPicture, { agentId: "a", path: name }),
      `data:image/png;base64,${Buffer.from(name).toString("base64")}`,
    );
});

test("the end of the chat has the pictures of a turn that is over, without those of its reply", async (context) => {
  const cwd = mkdtempSync(join(tmpdir(), "pictures-"));
  context.after(() => rmSync(cwd, { recursive: true }));
  for (const name of ["one.png", "two.png", "old.png"]) writeFileSync(join(cwd, name), name);
  const rows = [
    call("read", "one.png"),
    call("read", "two.png"),
    call("read", "old.png"),
    said("# Done\n\n:::show\ntwo.png | Now\n:::"),
  ];
  const listIn = async (turn: object) => {
    const metadata = { [TURN]: turn };
    const timeline = rows.map((item) => ({ item, timestamp: "" })) as never;
    const { server, ask } = fakeServer(fakePaseo({ id: "a", cwd, metadata, timeline }).paseo);
    answerPictures(server);
    const list = await ask(listPictures, { agentId: "a", folded: true });
    return (list as { name: string }[]).map(({ name }) => name);
  };
  const from = "2026-12-01T10:00:00Z";
  assert.deepEqual(await listIn({ from }), []);
  assert.deepEqual(await listIn({ from, to: "2026-12-01T10:06:00Z" }), ["one.png", "old.png"]);
});

test("pictures behind the line of a fold are found, and those in sight are left out", () => {
  const read = (filePath: string): Row => ({
    type: "tool_call",
    name: "Read",
    detail: { type: "read", filePath },
  });
  const rows = [
    { type: "user_message", text: "Look", images: [{ path: "/sent.png" }] },
    read("one.png"),
    said("![A look](two.png)"),
    read("three.png"),
    said("Done: ![The result](three.png)"),
  ];
  assert.deepEqual(foldedIn(rows, "/p"), ["/p/one.png", "/p/two.png"]);
  assert.deepEqual(foldedIn(rows.slice(0, 2), "/p"), []);
  // The last words only name it: nobody has seen it.
  const named = [read("one.png"), said("`one.png` is wider than [the other](two.png).")];
  assert.deepEqual(foldedIn(named, "/p"), ["/p/one.png", "/p/two.png"]);
  // Paseo shows what was read as a copy of its own: it is the picture that the last reply names.
  const copies = [
    read("one.png"),
    read("two.png"),
    said("![Image](file:///x/paseo-attachments/a1.png)"),
    said("![Image](file:///x/paseo-attachments/b2.png)"),
    said("Done."),
  ];
  const [first, second] = ["/x/paseo-attachments/a1.png", "/x/paseo-attachments/b2.png"];
  assert.deepEqual(foldedIn(copies, "/p"), [first, second]);
  const shows = said("Done.\n\n:::show\none.png | The list\n:::");
  assert.deepEqual(foldedIn([...copies.slice(0, -1), shows], "/p"), [second]);
});
