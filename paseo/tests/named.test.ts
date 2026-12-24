import assert from "node:assert/strict";
import { test } from "node:test";
import { isAddress, keptIn } from "../client/named.ts";

const links = (text: string) => keptIn([text]).map(({ name, target }) => [name, target]);

test("the pages, the files and the diagrams of a reply, the latest first", () => {
  const text = [
    "See https://example.com/team/app/pull/41, and `src/app/main.ts:12`.",
    "This is what one edit does:",
    "```mermaid\ngraph TD\n```",
  ].join("\n\n");
  assert.deepEqual(keptIn([text, "It is on http://localhost:4430/a/?b=c."]), [
    {
      kind: "link",
      target: "http://localhost:4430/a/?b=c",
      name: "localhost:4430/a",
      note: "",
    },
    { kind: "file", target: "src/app/main.ts", name: "main.ts", note: "src/app" },
    {
      kind: "link",
      target: "https://example.com/team/app/pull/41",
      name: "app #41",
      note: "example.com",
    },
    { kind: "diagram", target: "graph TD", name: "This is what one edit does", note: "" },
  ]);
});

test("an address that leads nowhere is left out, and the others stay", () => {
  const places = [
    "http://localhost:$PORT/health",
    "http://localhost:PORT",
    "https://example.com:{port}/x",
    "https://${HOST}/x",
    "http://[::1",
    "start with http:// or https://.",
  ];
  for (const place of places)
    assert.deepEqual(
      links(`${place} and https://example.com`),
      [["example.com", "https://example.com"]],
      place,
    );
});

test("only a page is opened", () => {
  const all = [
    "https://example.com/a b",
    "file:///etc/hosts",
    "javascript:alert(1)",
    "tel:1",
    "a.ts",
  ];
  assert.deepEqual(all.filter(isAddress), []);
  assert.ok(
    ["http://127.0.0.1:80", "https://münchen.example/ß", "http://[::1]:80/"].every(isAddress),
  );
});
