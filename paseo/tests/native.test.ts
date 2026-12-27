import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

// Paseo's app on a phone: there is no page, and a view has none of the methods of a page's node.
registerHooks({
  resolve: (name, context, next) =>
    name === "react-native"
      ? { url: "data:text/javascript,export const Platform = { OS: 'ios' };", shortCircuit: true }
      : next(name, context),
});
const { holdCard, holdWriting, putAt } = await import("../client/web-place.ts");

// An error in one of them takes the whole app down, not the plugin alone.
test("a phone draws a card and an open comment, whose place only a page can hold", () => {
  const view = {};
  assert.doesNotThrow(() => holdWriting(view)());
  assert.doesNotThrow(() => holdCard(view, "chat", "agent", "card", () => view)());
  assert.doesNotThrow(() => putAt(view, { mark: 0, top: 0, field: null }, view));
});
