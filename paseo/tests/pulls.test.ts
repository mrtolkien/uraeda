import assert from "node:assert/strict";
import { test } from "node:test";
import { listenPulls, pullAt, pullOf, watchPulls, wordsOfPull } from "../client/pulls.ts";
import { until } from "./server.ts";

type Watched = ReturnType<Parameters<typeof watchPulls>[1]>;
type Workspace = Parameters<typeof pullOf>[0];

const URL = "https://github.com/example/todo/pull/";

const pull = (number: number, over: object = {}) => ({
  number,
  url: `${URL}${number}`,
  title: "Read due dates by one rule",
  state: "open",
  isMerged: false,
  mergeable: "MERGEABLE",
  checksStatus: "success",
  ...over,
});
const workspace = (id: string, pullRequest: object | null) =>
  ({ id, githubRuntime: { pullRequest } }) as unknown as Workspace & { id: string };

const read = (over: object) => pullOf(workspace("w", pull(41, over)));

test("an open pull request has a mark, which says what keeps it from being merged", () => {
  assert.deepEqual(read({}), { number: 41, url: `${URL}41`, trouble: null });
  assert.equal(read({ checksStatus: "pending" })?.trouble, null);
  assert.equal(read({ checksStatus: "failure" })?.trouble, "checks");
  assert.equal(read({ mergeable: "CONFLICTING" })?.trouble, "conflict");
  assert.equal(read({ mergeable: "CONFLICTING", checksStatus: "failure" })?.trouble, "conflict");
  assert.equal(read({ mergeable: "UNKNOWN" })?.trouble, null);
});

test("the mark goes away after the merge, and without a pull request", () => {
  assert.equal(read({ state: "merged", isMerged: true }), null);
  assert.equal(read({ state: "closed" }), null);
  assert.equal(pullOf(workspace("w", null)), null);
  assert.equal(pullOf({ githubRuntime: null }), null);
  assert.equal(pullOf({ githubRuntime: undefined }), null);
});

test("a screen reader hears what the icon shows", () => {
  assert.equal(wordsOfPull({ number: 41, url: "", trouble: null }), "Pull request 41");
  assert.equal(
    wordsOfPull({ number: 41, url: "", trouble: "checks" }),
    "Pull request 41: a check failed",
  );
});

/** A host that gives its workspaces in two pages, and then what changes in them. */
function fakeHost(first: Workspace[], rest: Workspace[] = []) {
  let observer: { snapshot(list: object): void; update(message: object): void };
  const calls: object[] = [];
  const snapshot = (entries: Workspace[]) => ({
    entries,
    pageInfo: { hasMore: rest.length > 0, nextCursor: rest.length ? "next" : null },
  });
  const api = {
    workspaces: {
      async list(options: { subscribe?: object }) {
        calls.push(options);
        if (!options.subscribe) return { entries: rest, pageInfo: { hasMore: false } };
        const subscription = {
          subscribe(one: typeof observer) {
            observer = one;
            one.snapshot(snapshot(first));
          },
        };
        return { subscription };
      },
    },
  } as unknown as Watched;
  return {
    api,
    calls,
    again: (entries: Workspace[]) => observer.snapshot(snapshot(entries)),
    change: (payload: object) => observer.update({ type: "workspace_update", payload }),
  };
}

test("a host's pull requests follow what it sends, and are listened to once", async () => {
  const host = fakeHost([workspace("a", pull(41))], [workspace("b", pull(42))]);
  let told = 0;
  const stop = listenPulls(() => told++);
  watchPulls("home", () => host.api);
  watchPulls("home", () => host.api);
  await until(() => Boolean(pullAt("home", "b")), "both pages were read");
  assert.equal(host.calls.length, 2);
  assert.equal(pullAt("home", "a")?.number, 41);
  assert.equal(pullAt("other", "a"), null);

  // The same words are the same object: its row is not drawn again.
  const before = pullAt("home", "a");
  const count = told;
  host.change({ kind: "upsert", workspace: workspace("a", pull(41)) });
  assert.equal(pullAt("home", "a"), before);
  assert.equal(told, count);

  host.change({ kind: "upsert", workspace: workspace("a", pull(41, { checksStatus: "failure" })) });
  assert.equal(pullAt("home", "a")?.trouble, "checks");
  host.change({
    kind: "upsert",
    workspace: workspace("a", pull(41, { state: "merged", isMerged: true })),
  });
  assert.equal(pullAt("home", "a"), null);
  host.change({ kind: "remove", id: "b" });
  assert.equal(pullAt("home", "b"), null);

  // The host is back after a while: what it gives then is all there is.
  host.again([workspace("c", pull(43))]);
  assert.equal(pullAt("home", "c")?.number, 43);
  assert.equal(pullAt("home", "a"), null);
  stop();
});

test("a host that cannot be read is tried again", async (t) => {
  const said = t.mock.method(console, "error", () => {});
  const host = fakeHost([workspace("a", pull(41))]);
  watchPulls("away", () => {
    throw new Error("Paseo host is disconnected");
  });
  await until(() => said.mock.callCount() > 0, "it said so");
  watchPulls("away", () => host.api);
  await until(() => Boolean(pullAt("away", "a")), "it was read");
});
