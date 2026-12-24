import assert from "node:assert/strict";
import { test } from "node:test";
import { leftBy, type Paseo, readAgain, stopAll } from "../client/running.ts";
import { READ } from "../shared/inbox.ts";

interface Agent {
  id: string;
  workspaceId?: string;
  status?: string;
  parent?: string;
  background?: boolean;
  archivedAt?: string;
  settled?: boolean;
  /** What it left running, by id. */
  left?: string[];
  /** `none`: no process of it said what runs, so Paseo refuses the list. `lost`: the host does not answer. */
  inventory?: "none" | "lost";
}
const PARENT = "paseo.parent-agent-id";
const settled = { [READ]: { settled: { at: "2026-12-01T10:00:00Z", turn: "" } } };

/** Paseo's client with sessions, and terminals by their workspace. `stuck` ones do not stop. */
function host(agents: Agent[], terminals: Record<string, string[]> = {}, stuck: string[] = []) {
  const items = new Map(agents.map(({ id, left = [] }) => [id, left]));
  const stops: string[] = [];
  const end = (id: string, list: string[]) => {
    if (stuck.includes(id)) throw new Error("It does not stop");
    stops.push(id);
    list.splice(list.indexOf(id), 1);
  };
  const seen = agents.map(({ parent, settled: done, workspaceId = "w", ...agent }) => ({
    status: "idle",
    ...agent,
    ...(agent.inventory ? {} : { backgroundWork: { count: agent.left?.length ?? 0 } }),
    workspaceId,
    labels: parent ? { [PARENT]: parent } : {},
    metadata: done ? settled : {},
  }));
  const paseo = {
    agents: {
      list: async ({ filter }: { filter: { workspaceId: string } }) => ({
        entries: seen
          .filter(({ workspaceId }) => workspaceId === filter.workspaceId)
          .map((agent) => ({ agent })),
      }),
      ref: (id: string) => ({
        refresh: async () => {
          const agent = seen.find((one) => one.id === id);
          if (agent?.inventory === "lost") throw new Error("Timeout");
          return { agent };
        },
        backgroundWork: {
          list: async () => {
            if (seen.find((one) => one.id === id)?.inventory)
              throw new Error("Background work inventory is unavailable");
            return items.get(id)!.map((one) => ({
              id: one,
              kind: "shell",
              description: `Runs ${one}`,
              command: `./${one}`,
            }));
          },
          stop: async (item: { id: string }) => end(item.id, items.get(id)!),
        },
      }),
    },
    terminals: {
      list: async ({ workspaceId }: { workspaceId: string }) => ({
        entries: (terminals[workspaceId] ?? []).map((id) => ({ id, name: `Terminal ${id}` })),
      }),
      ref: (id: string) => ({
        kill: async () =>
          end(
            id,
            Object.values(terminals).find((list) => list.includes(id))!,
          ),
      }),
    },
  };
  return { paseo: paseo as unknown as Paseo, stops, items };
}
const own = (id: string, workspaceId = "w") => ({ id, workspaceId });
const idsOf = (list: { id: string }[]) => list.map(({ id }) => id).sort();

test("a session leaves its commands and the terminals of its workspace, and not its schedules", async () => {
  const { paseo } = host([{ id: "a", left: ["server", "heartbeat:1", "daemon:checks:2"] }], {
    w: ["t"],
    other: ["u"],
  });
  assert.deepEqual(await leftBy(paseo, [own("a")]), [
    { id: "server", kind: "command", name: "Runs server", command: "./server", owner: "a" },
    { id: "t", kind: "terminal", name: "Terminal t", owner: "w" },
  ]);
});

test("the terminals stay while another session of the workspace goes on", async () => {
  const left = async (...others: Agent[]) => {
    const { paseo } = host([{ id: "a", left: ["server"] }, ...others], { w: ["t"] });
    return idsOf(await leftBy(paseo, [own("a")]));
  };
  assert.deepEqual(await left({ id: "b", left: ["build"] }), ["server"]);
  assert.deepEqual(await left({ id: "b", settled: true }), ["server", "t"]);
  assert.deepEqual(await left({ id: "b", archivedAt: "2026-12-01" }), ["server", "t"]);
  assert.deepEqual(await left({ id: "b", background: true }), ["server", "t"]);
});

test("sessions settled together count as one for their terminals", async () => {
  const { paseo } = host([{ id: "a" }, { id: "b" }], { w: ["t"] });
  assert.deepEqual(idsOf(await leftBy(paseo, [own("a"), own("b")])), ["t"]);
});

test("a workspace whose list does not have the session keeps its terminals", async () => {
  const { paseo, items } = host([{ id: "b", settled: true }], { w: ["t"] });
  items.set("a", ["server"]);
  assert.deepEqual(idsOf(await leftBy(paseo, [own("a")])), ["server"]);
});

test("what a subagent left counts, unless its turn still runs", async () => {
  const { paseo } = host([
    { id: "a" },
    { id: "done", parent: "a", left: ["one"] },
    { id: "under", parent: "done", left: ["two"] },
    { id: "works", parent: "a", status: "running", left: ["three"] },
  ]);
  assert.deepEqual(idsOf(await leftBy(paseo, [own("a")])), ["one", "two"]);
});

test("a session whose process never said what runs left nothing, and its terminals still count", async () => {
  const agents: Agent[] = [
    { id: "a", inventory: "none" },
    { id: "under", parent: "a", status: "closed", inventory: "none" },
  ];
  assert.deepEqual(await leftBy(host(agents).paseo, [own("a")]), []);
  assert.deepEqual(idsOf(await leftBy(host(agents, { w: ["t"] }).paseo, [own("a")])), ["t"]);
});

test("a host that does not answer is not taken for a session that left nothing", async () => {
  const { paseo } = host([{ id: "a", inventory: "lost" }]);
  await assert.rejects(leftBy(paseo, [own("a")]), /inventory is unavailable/);
});

test("only what was shown is stopped, and what does not stop is given back", async () => {
  const { paseo, stops, items } = host([{ id: "a", left: ["server", "stuck"] }], { w: ["t"] }, [
    "stuck",
  ]);
  const shown = await leftBy(paseo, [own("a")]);
  items.get("a")!.push("later");
  assert.deepEqual(idsOf(await stopAll(paseo, shown)), ["stuck"]);
  assert.deepEqual(stops.sort(), ["server", "t"]);
  assert.deepEqual(items.get("a"), ["stuck", "later"]);
});

test("what ended by itself before the answer is as good as stopped", async () => {
  const terminals = { w: ["t"] };
  const { paseo, stops, items } = host([{ id: "a", left: ["build"] }], terminals, ["t"]);
  const shown = await leftBy(paseo, [own("a")]);
  items.set("a", []);
  terminals.w = [];
  assert.deepEqual(await stopAll(paseo, shown), []);
  assert.deepEqual(stops, []);
});

test("a session is read again after the answer, since a turn can start meanwhile", async () => {
  const { paseo } = host([{ id: "a", status: "running" }]);
  const [now] = await readAgain(paseo, [{ ...own("a"), status: "idle", metadata: {} }]);
  assert.equal(now!.status, "running");
});
