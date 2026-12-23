import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  appendFileSync,
  chmodSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { readProgress } from "../shared/progress.ts";
import { fakePaseo } from "./paseo.ts";
import { until } from "./server.ts";

// The command's folder is under the temporary one: a run of the tests never meets a real session.
const folder = mkdtempSync(join(tmpdir(), "script-"));
process.env.TMPDIR = folder;
const { followScripts, SCRIPT } = await import("../server/script.ts");
const { holdPaseo } = await import("../server/store.ts");

const { paseo, metadata } = fakePaseo({ id: "a" }, { id: "b" });
const say = (id: string, ...words: string[]) =>
  execFileSync("sh", [SCRIPT, ...words], { env: { ...process.env, PASEO_AGENT_ID: id } });
const progress = (id = "a") => readProgress(metadata(id));
const part = (name: string, id = "a") => progress(id).parts?.find((one) => one.name === name);
const said = (id: string) => join(dirname(SCRIPT), "said", id);

let scripts: ReturnType<typeof followScripts>;
before(async () => {
  holdPaseo(paseo);
  scripts = followScripts();
  assert.equal(await scripts.command, SCRIPT);
  // A watcher hears nothing of what was said before it listened, so the first words are repeated.
  await until(() => {
    if (spawnSync("test", ["-x", SCRIPT]).status === 0) say("b", "--now", "Listens");
    return progress("b").now === "Listens";
  }, "the plugin listens");
});
after(async () => {
  await scripts.stop();
  rmSync(folder, { recursive: true });
});

test("a script's words reach the parts", async () => {
  say("a", "--title", "Release Todo 2.4");
  say("a", "Android", "working", "Builds\tthe\npackage");
  await until(() => part("Android")?.state === "working", "a first state");
  assert.equal(part("Android")?.now, "Builds the package");
  say("a", "Android", "ok", "On the store", "https://example.com/todo");
  await until(() => part("Android")?.state === "done", "a state in the script's own words");
  assert.equal(part("Android")?.link, "https://example.com/todo");
  assert.equal(progress().title, "Release Todo 2.4");
});

test("a state that means nothing is left out, and what follows it is read", async () => {
  say("a", "Linux", "perhaps");
  say("a", "--kind", "party");
  say("a", "Mac", "failed", "Ünsigned ✗");
  say("a", "Web", "waiting");
  await until(() => part("Web") !== undefined, "the last words");
  assert.equal(part("Linux"), undefined);
  assert.equal(progress().kind, undefined);
  assert.equal(part("Mac")?.now, "Ünsigned ✗");
});

test("a line that no command wrote is left out, and long words are cut", async () => {
  appendFileSync(said("a"), "\u0000\u0001 no time\tBad\tdone\n9e99\tBad\tdone\n\tBad\tdone\n");
  say("a", "Long", "working", "x".repeat(5000));
  say("a", "--now", "y".repeat(5000));
  await until(() => progress().now?.startsWith("y") ?? false, "the last words");
  assert.equal(part("Bad"), undefined);
  assert.deepEqual([part("Long")?.now?.length, progress().now?.length], [300, 300]);
});

test("words that could not be stored are there with the next ones", async (context) => {
  const logged = context.mock.method(console, "error", () => {});
  const { list } = paseo.agents;
  const ref = context.mock.method(paseo.agents, "ref", () => {
    throw new Error("The host is away");
  });
  say("a", "First", "done");
  await until(() => logged.mock.callCount() > 0, "a failure");
  ref.mock.restore();
  assert.equal(paseo.agents.list, list);
  say("a", "Second", "done");
  await until(() => part("Second") !== undefined, "the next words");
  assert.equal(part("First")?.state, "done");
});

test("megabytes at once are all read", async () => {
  const noise = `1764583200\tNoise\tperhaps\t${"x".repeat(1000)}\n`.repeat(1500);
  appendFileSync(said("b"), `${noise}${"x".repeat(1_200_000)}\n`);
  say("b", "After", "done");
  await until(() => part("After", "b") !== undefined, "what follows them");
});

test("a line that is still being written is read once it is whole", async () => {
  appendFileSync(said("a"), "1764583200\tServer\twork");
  say("b", "Server", "working");
  await until(() => part("Server", "b") !== undefined, "the other session's words");
  assert.equal(part("Server"), undefined);
  appendFileSync(said("a"), "ing\n");
  await until(() => part("Server")?.state === "working", "the whole line");
});

test("a file that was cleared is read from its start", async () => {
  writeFileSync(said("a"), "");
  say("a", "Windows", "done");
  await until(() => part("Windows") !== undefined, "the words after the clearing");
});

test("the plugin's page shows a function that never stops a script", () => {
  const page = readFileSync(join(import.meta.dirname, "../../docs/paseo.md"), "utf8");
  const [, shown = ""] = /```sh\n(say\(\)[^`]+)```/.exec(page) ?? [];
  assert.ok(shown, "the page has the function");
  for (const command of [undefined, SCRIPT, join(folder, "gone")]) {
    const { URAEDA_PROGRESS: _, ...env } = process.env;
    const { status, stdout, stderr } = spawnSync("sh", ["-euc", `${shown}\necho reached`], {
      env: command ? { ...env, URAEDA_PROGRESS: command } : env,
      encoding: "utf8",
    });
    assert.deepEqual([status, stdout, stderr], [0, "reached\n", ""], command ?? "outside");
  }
});

test("a folder that is not the plugin's own is never used", async (context) => {
  context.mock.method(console, "error", () => {});
  const shared = join(folder, "shared");
  mkdirSync(shared);
  symlinkSync(folder, join(shared, basename(dirname(SCRIPT))));
  const code = `
    const { followScripts } = await import(${JSON.stringify(join(import.meta.dirname, "../server/script.ts"))});
    const scripts = followScripts();
    console.log(await scripts.command);
    await scripts.stop();`;
  const { stdout } = spawnSync(process.execPath, ["--input-type=module", "-e", code], {
    env: { ...process.env, TMPDIR: shared },
    encoding: "utf8",
  });
  assert.equal(stdout.trim(), "null");
});

test("the command never stops a script", () => {
  const away = join(folder, "away");
  cpSync(dirname(SCRIPT), away, { recursive: true });
  const run = (id: string | undefined, ...words: string[]) => {
    const { PASEO_AGENT_ID: _, ...env } = process.env;
    const { status, stdout, stderr } = spawnSync("sh", [join(away, "progress"), ...words], {
      env: id ? { ...env, PASEO_AGENT_ID: id } : env,
      encoding: "utf8",
    });
    return { status, said: stdout + stderr };
  };
  const quiet = { status: 0, said: "" };
  assert.deepEqual(run(undefined, "Mac", "done"), quiet, "outside of a session");
  assert.deepEqual(run("a"), quiet, "with no words");
  chmodSync(join(away, "said"), 0o500);
  assert.deepEqual(run("new", "Mac", "done"), quiet, "a folder that cannot be written");
  chmodSync(join(away, "said"), 0o700);
  rmSync(join(away, "said"), { recursive: true });
  assert.deepEqual(run("a", "Mac", "done"), quiet, "no folder");
});
