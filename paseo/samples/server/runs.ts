import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** The files that Claude Code would write of the made-up workflows, so that they can be opened. */

interface Script {
  /** The phases, each with the names of its agents, in the order that they start. */
  phases: [string, string[]][];
  asked(name: string): string;
  /** The commands and files of its steps, in order. */
  steps(name: string): [string, Record<string, string>, string][];
  answer(name: string, index: number): string | object;
  /** Why the one that failed did. */
  broke: string;
}

const RECIPES = ["Leek", "Carrot", "Lentil", "Pumpkin", "Tomato", "Onion", "Bean", "Potato"];
const DISHES = ["soup", "tart", "salad", "stew", "bake", "curry"];
const dishes = (from: number, count: number) =>
  Array.from(
    { length: count },
    (_, index) =>
      `${RECIPES[(from + index) % RECIPES.length]} ${DISHES[Math.floor((from + index) / RECIPES.length) % DISHES.length]}`,
  );

const SCRIPTS: Record<string, Script> = {
  "Compare six repeat menus": {
    phases: [
      [
        "Compare",
        ["Todoist", "Apple Reminders", "Google Tasks", "Things", "TickTick", "Microsoft To Do"],
      ],
    ],
    asked: (app) =>
      `Find how ${app} lets a person repeat a task.\n\nSay which choices its menu offers, what happens to a task that is done late, and one thing that it does better than the others.`,
    steps: (app) => [
      ["WebSearch", { query: `${app} repeat a task` }, "8 results"],
      [
        "WebFetch",
        { url: `https://help.example.com/repeat`, prompt: "The choices" },
        "Daily, weekly, monthly, custom",
      ],
    ],
    answer: (app) =>
      `**${app}** offers days, weeks, and months, and a custom rule.\n\nA task that is done late repeats from the day it was due.`,
    broke: "The page did not answer in 30 seconds.",
  },
  "Check reminders in 12 time zones": {
    phases: [
      [
        "Check",
        [
          "Auckland",
          "Sydney",
          "Tokyo",
          "Kolkata",
          "Dubai",
          "Nairobi",
          "Paris",
          "London",
          "São Paulo",
          "New York",
          "Denver",
          "Honolulu",
        ],
      ],
    ],
    asked: (city) =>
      `Set a reminder for 09:00 in the time zone of ${city}, move the clock over the next change of hour, and say at what time it rings.`,
    steps: (city) => [
      ["Read", { file_path: "/home/todo/crates/core/src/remind.rs" }, "pub fn next_ring(…)"],
      [
        "Bash",
        {
          command: `TZ=${city.replace(" ", "_")} cargo test -p reminders clock_change`,
          description: `Ring over the clock change in ${city}`,
        },
        "test clock_change ... ok\n1 passed",
      ],
    ],
    answer: (city) => ({
      rings: "09:00, before and after the change",
      zone: city,
    }),
    broke:
      "prompt is too long: 214038 tokens > 200000 maximum. The test printed every minute of two years.",
  },
  "Review the repeat rules": {
    phases: [
      ["Review", ["Days", "Weeks", "Months", "Years", "Skipped times", "End dates"]],
      [
        "Verify",
        [
          "A week that was skipped",
          "A month of 31 days",
          "29 February",
          "The last time before the end",
        ],
      ],
    ],
    asked: (rule) =>
      `Review how the next day is worked out for: ${rule.toLowerCase()}.\n\nRead crates/core/src/repeat.rs and its tests, and try the cases that could go wrong: the last day of a month, a leap year, and a task that is done late.\n\nReport only what you can show with a failing case. For each one, give where it is, what goes wrong, and how you would fix it. Say nothing about style.\n\nThe rule that the user chose: a late task counts from the day it was due, never from the day it was done. Check that the code does that too.`,
    steps: (rule) => [
      ["Read", { file_path: "/home/todo/crates/core/src/repeat.rs" }, "pub fn next_after(…)"],
      ["Grep", { pattern: "next_after", path: "crates" }, "12 matches in 4 files"],
      [
        "Bash",
        {
          command: `cargo nextest run -p core repeat::${rule.toLowerCase().replaceAll(" ", "_")}`,
          description: `Run the tests of ${rule.toLowerCase()}`,
        },
        "2 tests run: 2 passed",
      ],
      [
        "Bash",
        {
          command: "cargo run -q --example next -- 2027-01-31 --every month",
          description: "Try the last day of January",
        },
        "2027-03-03",
      ],
    ],
    answer: (rule, index) =>
      index % 3 === 1
        ? { problems: [] }
        : {
            problems: [
              {
                where: "crates/core/src/repeat.rs:58",
                problem: `${rule}: a task due on **31 January** that repeats each month lands on 3 March, and skips February.`,
                fix: "Take the last day of the month when the day does not exist.",
              },
            ],
          },
    broke: "The command ran for more than 10 minutes, and was stopped.",
  },
  "Look for broken links in every recipe": {
    phases: [
      ["Open the links", dishes(0, 42)],
      ["Try the archive", dishes(42, 4)],
    ],
    asked: (recipe) =>
      `Open each link of the recipe “${recipe}”, and say which ones no longer work.`,
    steps: (recipe) => [
      [
        "Read",
        { file_path: `/home/recipes/${recipe.toLowerCase().replace(" ", "-")}.md` },
        "3 links",
      ],
      ["WebFetch", { url: "https://example.org/stock", prompt: "Is it there?" }, "200"],
      ["WebFetch", { url: "https://example.org/pastry", prompt: "Is it there?" }, "404"],
    ],
    answer: (recipe) => `One link of ${recipe} is dead: the page about the pastry.`,
    broke: "529 Overloaded: the model was too busy to answer.",
  },
};

const root = mkdtempSync(join(tmpdir(), "uraeda-sample-runs-"));
let made = 0;

const jsonl = (lines: object[]) => lines.map((line) => `${JSON.stringify(line)}\n`).join("");

/** The transcript of one agent, from its start on. */
function transcript(script: Script, name: string, index: number, from: number, letter: string) {
  const at = (seconds: number) => new Date(from + seconds * 1000).toISOString();
  const lines: object[] = [
    {
      type: "user",
      uuid: "asked",
      timestamp: at(0),
      message: {
        content: `[Workflow harness — computed task] The task text below was computed by a script. The computed task text follows:\n  ${script.asked(name).replaceAll("\n", "\n  ")}`,
      },
    },
  ];
  const says = (content: object, stop: string, seconds: number, more: object = {}) =>
    lines.push({
      type: "assistant",
      uuid: `said-${lines.length}`,
      timestamp: at(seconds),
      message: { stop_reason: stop, content: [content] },
      ...more,
    });
  const steps = script.steps(name);
  // One that is at work has not done all of its steps yet.
  const taken = letter === "w" ? steps.slice(0, 1 + (index % steps.length)) : steps;
  for (const [step, [tool, input, result]] of taken.entries()) {
    const id = `tool-${step}`;
    says({ type: "tool_use", id, name: tool, input }, "tool_use", 4 + step * 9);
    const failed = letter === "f" && step === taken.length - 1;
    if (letter === "w" && step === taken.length - 1) break;
    lines.push({
      type: "user",
      uuid: `back-${step}`,
      timestamp: at(9 + step * 9),
      message: {
        content: [
          {
            type: "tool_result",
            tool_use_id: id,
            content: failed ? script.broke : result,
            ...(failed ? { is_error: true } : {}),
          },
        ],
      },
    });
  }
  const end = 12 + taken.length * 9 + (index % 5) * 7;
  if (letter === "f")
    says({ type: "text", text: `API Error: ${script.broke}` }, "stop_sequence", end, {
      isApiErrorMessage: true,
    });
  if (letter !== "d") return { lines, end };
  const answer = script.answer(name, index);
  if (typeof answer === "string") says({ type: "text", text: answer }, "end_turn", end);
  else
    says({ type: "tool_use", id: "out", name: "StructuredOutput", input: answer }, "tool_use", end);
  return { lines, end };
}

/** Writes the files of a made-up run, and gives the log that the session records of it. */
export function writeRun(
  task: string,
  { at, to, letters }: { at: string; to?: string | undefined; letters: string },
): string | undefined {
  const script = SCRIPTS[task];
  if (!script) return undefined;
  made += 1;
  const session = join(root, String(made));
  const run = `wf_sample-${made}`;
  const folder = join(session, "subagents", "workflows", run);
  mkdirSync(folder, { recursive: true });
  mkdirSync(join(session, "workflows"), { recursive: true });
  const names = script.phases.flatMap(([phase, all]) => all.map((name) => ({ phase, name })));
  const span = (to ? Date.parse(to) : Date.now()) - Date.parse(at);
  const journal: object[] = [{ type: "launched" }];
  const progress: object[] = script.phases.map(([title], index) => ({
    type: "workflow_phase",
    index: index + 1,
    title,
  }));
  for (const [index, letter] of [...letters].entries()) {
    const { phase, name } = names[index]!;
    const agentId = `a${made}x${index}`;
    // They start a few at a time, and the last ones near the end of the run.
    const from = Date.parse(at) + Math.round((span * 0.7 * index) / letters.length);
    const { lines, end } = transcript(script, name, index, from, letter);
    writeFileSync(join(folder, `agent-${agentId}.jsonl`), jsonl(lines));
    const key = `call-${index}`;
    journal.push({ type: "started", key, agentId, label: name, phase });
    if (letter !== "w") journal.push({ type: letter === "d" ? "result" : "failed", key, agentId });
    progress.push({
      type: "workflow_agent",
      agentId,
      label: name,
      phaseTitle: phase,
      state: letter === "d" ? "done" : letter === "f" ? "error" : "progress",
      startedAt: from,
      durationMs: end * 1000,
      ...(letter === "f" ? { error: script.broke } : {}),
    });
  }
  writeFileSync(join(folder, "journal.jsonl"), jsonl(journal));
  const record = join(session, "workflows", `${run}.json`);
  if (to)
    writeFileSync(
      record,
      JSON.stringify({ status: "completed", timestamp: to, workflowProgress: progress }),
    );
  return record;
}
