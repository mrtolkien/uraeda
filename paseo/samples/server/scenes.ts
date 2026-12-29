type Option = {
  answer: string;
  effect: string;
  pros: string[];
  cons: string[];
  recommended?: string;
};

/** What the final reply's tool takes. A plugin's folder ends here, so its own type is out of reach. */
export interface Final {
  headline: string;
  lead: string;
  questions: {
    question: string;
    why?: string;
    holds: string;
    options: Pick<Option, "answer" | "effect" | "recommended">[];
  }[];
  pictures: { path: string; title: string }[];
  measures: { name: string; before: number; after: number; unit: string }[];
  result: string;
  changes: { where: string; before: string; after: string }[];
  missing: string[];
}

/** Made-up sessions, one per state the views show. No name or text is a real session's. */
export interface Scene {
  /** Its folder in `projects/`. */
  project: string;
  /** Where it works, in a worktree of its own: `main` by default. */
  branch?: string;
  prompt: string;
  replies: string[];
  /** A picture that goes with the prompt, from the project's sample folder. */
  attached?: string;
  /** Pictures that the agent reads before it answers. */
  reads?: string[];
  /** Put in the user's inbox during the turn, each before some commands. */
  inbox?: ({ hoursAgo: number } & (
    | { about: string; message: string }
    | { question: string; why: string; context: string; options: Option[] }
  ))[];
  /** What it chose without asking, each recorded during the turn. */
  decisions?: {
    hoursAgo: number;
    decision: string;
    why: string;
    instead: string[];
  }[];
  /** The last call of the turn, as the tool takes it. The sandbox stores it as the plugin does. */
  final?: Final;
  commands?: string[];
  end: "running" | "completed" | "failed" | "permission";
  /** The open pull request of its branch, or a merged one, as the sandbox's `gh` answers it. */
  pull?: { number: number; checks?: "failure" | "pending"; conflicts?: true; merged?: true };
  /** The human was done with it so many hours ago. */
  settledHoursAgo?: number;
  subagents?: {
    stage: string;
    task: string;
    state: "working" | "apart" | "done" | "failed";
    /** An agent of Paseo's own: the end of the turn is not its end. */
    own?: boolean;
    /** When it started, and when it ended. */
    minutesAgo: number[];
    /** Of a workflow: a letter for each agent that it started, done, failed, or at work. */
    run?: { agents: string; phases?: string };
  }[];
  /** Its turn ended only to wait for its subagents. */
  waits?: boolean;
  progress?: Record<string, unknown> & {
    /** When a part started and ended. */
    parts?: { minutesAgo?: number[]; [key: string]: unknown }[];
  };
}

const DUE = `I moved the due date parser into the core, and the command line and the pages now read the same rule.

There are two things to know before you review:

1. A date without a year means the next one that comes, so "3 March" typed in December is next year.
2. An empty date is no longer an error: the task simply has none.

The parser is one function, and it returns a reason when it refuses a date:

\`\`\`rust
pub fn parse_due(text: &str, today: Date) -> Result<Due, Refusal> {
    match split(text).as_slice() {
        [] => Ok(Due::None),
        [day, month] => next_after(today, day, month),
        words => Err(Refusal::TooManyWords(words.len())),
    }
}
\`\`\`

| Typed | Read as | Before |
| --- | --- | --- |
| 3 March | 3 March 2027 | an error |
| (empty) | no date | an error |
| 31 February | refused, with a reason | 3 March |

I did not change how a repeating task finds its next day. It still counts from the day you complete it, and I think it should count from the day it was due.

The rule and its cases are in \`crates/core/src/due.rs:15\`. You can try it on any date:

\`\`\`sh
./due "3 March"
./due "31 February"
\`\`\``;

const DISK = `Old logs fill it: 61 GB of them. I now keep 14 days, and the disk is back under half.

\`\`\`mermaid
pie showData title What the disk held, 214 GB
  "Photos" : 82
  "Old logs" : 61
  "Backups" : 34
  "Films" : 21
  "Containers" : 9
  "The system" : 4
  "Everything else" : 3
\`\`\`

The logs came from four places:

| Service | Size | Why it wrote so much | What I changed |
| --- | --- | --- | --- |
| Photo library | 38 GB | It logged each picture that it looked at, every night, since the update of September | It logs the errors alone, and the old files are gone |
| Reverse proxy | 14 GB | One line for each request, never rotated | A new file each day, and 14 of them stay |
| Backups | 6.5 GB | The list of all the files, twice a day | The list goes to \`/var/log/backups/nightly/full-listing.log\`, written over each time |
| Everything else | 2.5 GB | Eleven services, none over 400 MB | Nothing |

Two folders have a limit now:

| Folder | Kept | When it is full |
| --- | --- | --- |
| Logs | 14 days | The oldest day goes first, and a message tells you when a service writes ten times more than the day before |
| Backups | 30 days | The next backup waits, and you are asked what can go |`;

const REPEAT = `The repeat menu works, and every case of the spec passes, except one that the spec does not settle. I asked you about it, and I go on with the reminders.`;

const LATE = {
  hoursAgo: 3,
  question: "When a late task repeats, which day does it count from?",
  why: "It decides where every repeating task lands after a late week. Changing it later moves tasks that you already rely on.",
  context: `The spec says “every Monday”, and never speaks of a task that is done late.

Example: “Water the plants” repeats every Monday. It was due on Monday 4 January, and you do it on Wednesday 6 January.

I ran both rules on your list of last month, and 4 of its 31 tasks change day:

| Task | From the due day | From the day you did it |
| --- | --- | --- |
| Water the plants | Mon 11 Jan | Wed 13 Jan |
| Take the bins out | Thu 7 Jan | Fri 8 Jan |
| Call home | Sun 10 Jan | Tue 12 Jan |
| Clean the filter | Fri 5 Feb | Mon 8 Feb |`,
  options: [
    {
      answer: "Count from the due day",
      effect: "The plants come back on Monday 11 January.",
      pros: ["“Every Monday” stays on Mondays, however late you are."],
      cons: ["A task done on Sunday can come back the next morning."],
      recommended: "Three of the four tasks are tied to a day of the week, like the bins.",
    },
    {
      answer: "Count from the day you did it",
      effect: "The plants come back on Wednesday 13 January.",
      pros: ["You always get the whole week between two."],
      cons: ["The day drifts: after a late month, the bins are on Saturday."],
    },
    {
      answer: "Let each task say which one it uses",
      effect: "The plants keep Mondays, and the filter counts from the day you cleaned it.",
      pros: ["Both kinds of task are right."],
      cons: ["One more choice to make on every repeating task."],
    },
  ],
};

const STAGES = ["Proposal", "Questions", "Views", "Spec", "Plan", "Build", "Pull request"];
/** Hours since each stage started. */
const since = (...hours: number[]) => ({ stages: STAGES, startedHoursAgo: hours });

const OFFLINE = [
  {
    about: "What happens when both are offline",
    hoursAgo: 50,
    message: `Nothing is lost: each device keeps its own changes, and they merge when both are back.

\`\`\`mermaid
flowchart LR
  A[Edit on the Mac] --> M{Same field?}
  B[Edit on the phone] --> M
  M -->|no| K[Keep both]
  M -->|yes| L[Keep the later one]
  L --> H[(The other stays in the history)]
\`\`\`

The rule is one function, \`crates/sync/src/merge.rs\`.`,
  },
  {
    about: "The first copy takes 40 seconds",
    hoursAgo: 21,
    message: `With your 12,000 tasks, a new device copies the list in 40 seconds, and I can get it to 6 by sending it in one piece. I do that now, before the history.`,
  },
  {
    about: "Two devices already work together",
    hoursAgo: 0,
    message: `You can try it: \`just two-devices\` opens two lists side by side, and an edit takes under a second to cross.

The history view is not there yet: I build it next.`,
  },
];

const DUE_CHOICES = [
  {
    hoursAgo: 2,
    decision: "Read a date with no year as the next one that comes.",
    why: "“3 March” typed in December almost always means next year.",
    instead: ["Always this year", "Ask for the year"],
  },
  {
    hoursAgo: 1,
    decision: "Made an empty date mean **no date**, and no longer an error.",
    why: "Emptying the field is how you take a date away on the phone.",
    instead: ["Refuse it, as before"],
  },
];

const SYNC_CHOICES = [
  {
    hoursAgo: 49,
    decision: "Merged two edits field by field, not task by task.",
    why: "You often change the name of a task on the Mac and its date on the phone, and both should stay.",
    instead: ["Keep the later task whole", "Ask you at each conflict"],
  },
  {
    hoursAgo: 30,
    decision: "Named the setting “Home server”, not “Sync server”.",
    why: "It is the word that your own notes use.",
    instead: ["Sync server", "Hub"],
  },
  {
    hoursAgo: 26,
    decision: "Kept a deleted task for 30 days, out of sight.",
    why: "A phone that was off for a week would otherwise send the task back.",
    instead: ["Delete it at once", "Keep it for good"],
  },
  {
    hoursAgo: 20,
    decision: "Added `zstd` to shrink the first copy.",
    why: "It takes your 12,000 tasks from 9 MB to 1.2 MB, and the copy from 40 seconds to 6.",
    instead: ["Send it as it is", "gzip, which the server has already"],
  },
  {
    hoursAgo: 5,
    decision: "Left the history view out of the phone for now.",
    why: "It needs a screen of its own, which the spec does not draw.",
    instead: ["A short list under each task"],
  },
  {
    hoursAgo: 0,
    decision: "Stopped trying to reach the server after ten minutes without it.",
    why: "Trying for longer drains the battery of a phone that is away from home.",
    instead: ["Try for as long as the app is open", "Try once a minute for good"],
  },
];

const subagent = (
  stage: string,
  task: string,
  state: "working" | "apart" | "done" | "failed",
  ...minutesAgo: number[]
) => ({ stage, task, state, minutesAgo });

/** A workflow, which is one subagent with many agents. */
const workflow = (
  stage: string,
  task: string,
  state: "working" | "done" | "failed",
  agents: string,
  phases: string,
  ...minutesAgo: number[]
) => ({
  ...subagent(stage, task, state, ...minutesAgo),
  run: { agents, ...(phases ? { phases } : {}) },
});

const DELETED = {
  hoursAgo: 0,
  question: "How long should a photo you delete stay in the backup?",
  why: "It decides how long you can undo a mistake, and how fast the disk fills. A longer time only helps from the day you set it.",
  context: `The backup now copies every photo, and keeps what you delete until you say otherwise.

I measured your last three months: you delete about 2 GB a month, and the disk has 410 GB free.

| Kept for | Space it takes | Undo a mistake of |
| --- | --- | --- |
| 30 days | 2 GB | last month |
| 1 year | 24 GB | last summer |`,
  options: [
    {
      answer: "Keep them for a year",
      effect: "A photo deleted by mistake in July can still come back at Christmas.",
      pros: ["It covers a mistake that you notice late", "24 GB is 6% of the free space"],
      cons: ["A photo that you want gone stays there for a year"],
      recommended: "The space costs you nothing today, and a lost photo cannot be made again.",
    },
    {
      answer: "Keep them for 30 days",
      effect: "A photo deleted in July is gone for good in August.",
      pros: ["What you delete is soon gone everywhere"],
      cons: ["A mistake noticed after a month cannot be undone"],
    },
  ],
};

const AWAY = {
  hoursAgo: 0,
  question: "Where should the second copy of the photos go?",
  why: "It decides what is left after a fire or a theft. Changing it later means one more copy of 84 GB.",
  context: `The backup is on a disk **in the same room** as the server. I looked for a place outside of your home that takes 84 GB, and about 3 GB more each month.

| Place | Cost | The first copy |
| --- | --- | --- |
| Your brother's server | nothing | 9 hours |
| Online storage | €1.20 a month | 9 hours |`,
  options: [
    {
      answer: "On your brother's server",
      effect: "Each night at 04:00, the new photos go to the box that you both use for films.",
      pros: ["It costs nothing", "You already have an account there"],
      cons: ["It is off when your brother is away, for 11 days last year"],
      recommended: "A copy that misses some nights is enough beside the one at home.",
    },
    {
      answer: "In online storage",
      effect:
        "Each night at 04:00, the new photos go to a data centre, and a bill comes each month.",
      pros: ["It is always on"],
      cons: ["€14 a year, and more as the photos grow"],
    },
  ],
};

const TOLD = {
  hoursAgo: 0,
  question: "Who should hear about a backup that fails?",
  why: "It decides how long a broken backup goes on without anyone who can mend it. One line changes it later.",
  context: `A backup that fails writes a line in the log of the server, which nobody reads. Last spring, the old one had stopped for **five weeks** before you saw it.`,
  options: [
    {
      answer: "Your phone, the same morning",
      effect: "At 08:00, a message says which night failed, and why.",
      pros: ["You hear of it within a day"],
      cons: ["A night without power sends one too"],
      recommended: "Two messages in the last year would have been for nothing.",
    },
    {
      answer: "Your phone, after three nights in a row",
      effect: "A night without power says nothing, and a full disk does on the third day.",
      pros: ["Only what does not mend itself reaches you"],
      cons: ["Up to three days of photos have one copy alone"],
    },
  ],
};

const WIDGET: Final = {
  headline: "The widget shows whole names, and opens twice as fast.",
  lead: "Pull request 53 is ready. Two questions decide what goes in it.",
  questions: [
    {
      question: "What should a name do that is longer than two lines?",
      holds: "For the widget only",
      options: [
        {
          answer: "Cut it with …",
          effect: "“Call the plumber about the kitchen t…” takes two lines, and three tasks fit.",
          recommended: "4 of your 212 names are that long.",
        },
        {
          answer: "Show all of it",
          effect: "The same name takes three lines, and there is room for one task less.",
        },
      ],
    },
    {
      question: "Should the app take the new font too?",
      why: "The widget now has the font of the phone. The app still has its own.",
      holds: "For every list, on every device",
      options: [
        {
          answer: "Widget only",
          effect: "The app stays as you know it.",
          recommended: "Nobody asked for the app.",
        },
        {
          answer: "Both",
          effect: "The lists of the app get about one task less on a screen.",
        },
        {
          answer: "Neither",
          effect: "The widget goes back to the app's font, and names are cut again.",
        },
      ],
    },
  ],
  pictures: [
    { path: "tries/widget-before.png", title: "Before" },
    { path: "tries/widget-now.png", title: "Now" },
  ],
  measures: [
    { name: "The widget opens", before: 412, after: 188, unit: "ms" },
    { name: "Its size in the app", before: 1.9, after: 2.1, unit: "MB" },
  ],
  result: `- **The names were never too long.** The row had a fixed height, set for a font that the phone no longer has.
- **It opens faster because it reads less.** It loaded all 212 tasks to show three.
- A task that you tick in the widget leaves it after a second, and not at once: the phone redraws no sooner.`,
  changes: [
    {
      where: "specs/decisions/widget.md",
      before: "A row of the widget is one line high, and a longer name is cut.",
      after: "A row of the widget is one or two lines high, and a name is cut after the second.",
    },
  ],
  missing: [
    "Not tried on an Android tablet: I have none here, and its widget is twice as wide.",
    "Names in Arabic are cut on the wrong side. It was so before.",
  ],
};

export const SCENES: Scene[] = [
  {
    project: "todo-app",
    branch: "fix/widget-size",
    pull: { number: 53 },
    prompt: "The widget cuts my long names, and it is slow",
    reads: ["tries/widget-before.png", "tries/widget-now.png", "tries/widget-wide.png"],
    decisions: [
      {
        hoursAgo: 0,
        decision: "Read three tasks for the widget, not the whole list.",
        why: "It is what made it slow, and the widget never shows more.",
        instead: ["Keep the list in memory"],
      },
    ],
    replies: [WIDGET.headline],
    final: WIDGET,
    commands: ["cargo nextest run -p widget"],
    end: "completed",
    progress: { kind: "fix", title: "Widget cuts long names", now: "Two lines, twice as fast" },
  },
  {
    project: "todo-app",
    prompt: "Make a minor release",
    replies: [
      "Every check passed on 2.4, and all the builds started. The Linux package does not start: I fix it while the others go on.",
    ],
    commands: ["just release 2.4.0"],
    end: "running",
    progress: {
      kind: "release",
      title: "Release Todo 2.4",
      now: "Fixes the Linux package",
      parts: [
        {
          name: "iPhone",
          state: "done",
          now: "In TestFlight, build 240",
          link: "https://testflight.example/todo",
          minutesAgo: [31, 12],
        },
        {
          name: "Android",
          state: "done",
          now: "In review at the Play Store",
          link: "https://play.example/todo",
          minutesAgo: [31, 17],
        },
        { name: "Mac", state: "working", now: "Apple checks the app", minutesAgo: [31] },
        { name: "Windows", state: "working", now: "Builds the setup file", minutesAgo: [31] },
        {
          name: "Linux",
          state: "failed",
          now: "Does not start: `libssl` is not in the package",
          log: [
            "   Compiling todo-sync v2.4.0",
            "   Compiling todo-app v2.4.0",
            "    Finished release profile in 6m 12s",
            "Packs todo_2.4.0_amd64.deb",
            "Installs it on a clean machine",
            "Starts todo",
            "todo: error while loading shared libraries:",
            "  libssl.so.3: cannot open shared object file",
            "The package did not start (exit code 127)",
          ].join("\n"),
          minutesAgo: [31, 6],
        },
        {
          name: "Web",
          state: "done",
          now: "Live",
          link: "https://todo.example",
          minutesAgo: [31, 28],
        },
        { name: "Server", state: "waiting", now: "Starts when Linux is out" },
      ],
      notes: [
        {
          title: "What is new",
          text: "Tasks can **repeat**, and due dates are read the same way everywhere. 14 fixes, 9 of them from feedback.",
        },
      ],
    },
  },
  {
    project: "todo-app",
    prompt: "A report came in: .reports/badge",
    replies: ["The phone drops a read that comes before its task. I write the test that shows it."],
    commands: ['rg -n "fn read" crates/sync', "cargo nextest run -p sync read"],
    end: "running",
    progress: {
      kind: "feedback",
      title: "Badge stays at 1 after a read on the Mac",
      now: "Writes the test that shows it",
      where: "iPhone",
      severity: "serious",
      report: ".reports/badge",
      notes: [
        {
          title: "Cause",
          text: "A read can reach the phone **before the task** it is about. `sync` then drops it, and the task that follows counts as not read, for good.",
        },
      ],
    },
  },
  {
    project: "todo-app",
    branch: "fix/widget-names",
    pull: { number: 52, checks: "failure" },
    prompt: "A report came in: .reports/widget",
    replies: ["The names now take two lines in the widget. Pull request 52 is ready."],
    end: "completed",
    progress: {
      kind: "feedback",
      title: "Long names are cut in the widget",
      now: "Fixed, a name takes two lines",
      where: "Android",
      severity: "ordinary",
      report: ".reports/widget",
      notes: [
        { title: "Cause", text: "Each row of the widget had a fixed height, for one line." },
        {
          title: "Fix",
          text: "A name takes up to **two lines**, and the widget shows one task less.",
        },
      ],
    },
  },
  {
    project: "todo-app",
    branch: "change/read-due-dates",
    pull: { number: 41 },
    prompt: "Read due dates the same way everywhere",
    replies: [DUE],
    decisions: DUE_CHOICES,
    end: "completed",
    progress: {
      kind: "change",
      title: "Read due dates by one rule",
      now: "One rule for every date",
      stage: "Pull request",
      artifacts: [{ target: "https://github.com/example/todo/pull/41", stage: "Pull request" }],
      said: {
        Proposal: "One rule for every date",
        Questions: "A date with no year is the next one",
        Build: "The parser is in the core",
      },
      ...since(30, 29.5, 29, 28, 26, 25, 1),
    },
  },
  {
    project: "todo-app",
    branch: "2027-01-08-recurring-tasks",
    prompt: "Build the plan of recurring tasks",
    replies: [REPEAT],
    end: "running",
    inbox: [LATE],
    commands: ["cargo nextest run -p reminders", 'rg -n "fn remind" crates'],
    subagents: [
      subagent("Questions", "How other apps repeat a task", "done", 4480, 4466),
      subagent("Questions", "What a calendar file can say", "done", 4480, 4471),
      workflow("Questions", "Compare six repeat menus", "done", "dddddd", "", 4478, 4460),
      subagent("Build", "Review the next day's rule", "done", 210, 196),
      subagent("Build", "Try reminders on three time zones", "working", 9),
      workflow("Build", "Check reminders in 12 time zones", "done", "dddddddfdddd", "", 64, 41),
      workflow("Build", "Review the repeat rules", "working", "dddddfdwww", "Verify", 23),
    ],
    progress: {
      title: "Add recurring tasks",
      now: "Task 4: remind on the day",
      stage: "Build",
      said: {
        Proposal: "Tasks that come back by themselves",
        Questions: "2 answers: days, weeks, months",
        Views: "The menu, and the mark in the list",
        Spec: "Approved, with one change",
        Plan: "9 tasks",
      },
      artifacts: [{ target: "tries/repeat-menu.png", title: "The menu, built", stage: "Build" }],
      ...since(76, 75, 52, 49, 27, 26),
      tasks: [
        "Store how a task repeats",
        "Work out the next day",
        "Choose it in the repeat menu",
        "Remind on the day",
        "Skip one time",
        "End after a date",
        "Show the repeats in the list",
        "Say it in the documentation",
        "Try it as a user",
      ],
      done: 3,
    },
  },
  {
    project: "todo-app",
    branch: "2027-01-05-sync-two-devices",
    pull: { number: 44, checks: "pending" },
    prompt: "Build the sync between two devices. And what happens when both are offline?",
    attached:
      "2027-01-05-sync-two-devices/specs/2027-01-05-sync-two-devices/mockups/who-changed-what.png",
    reads: ["specs/2027-01-05-sync-two-devices/mockups/first-copy.png"],
    replies: [
      `I read how the list is stored, and I start with the merge. This is what one edit does, from one device to the other:

\`\`\`mermaid
sequenceDiagram
  participant M as Mac
  participant S as Home server
  participant P as Phone
  M->>S: change 212, "Water the plants"
  S-->>M: kept
  S->>P: change 212
  P->>P: merge
  P-->>S: up to date
\`\`\`

The server only passes the changes on. If it is away, both devices keep theirs and send them later, as in [Automerge](https://automerge.org/docs/hello/).

Two devices already work together, and they catch up after a lost connection:

![Two devices at work](tries/two-devices.png)

![After a lost connection](tries/back-online.png)`,
    ],
    inbox: OFFLINE,
    decisions: SYNC_CHOICES,
    commands: [
      "cargo nextest run -p sync",
      'rg -n "fn merge" crates',
      "cargo nextest run -p sync merge",
      "cargo clippy -p sync",
    ],
    subagents: [
      subagent("Questions", "How four apps merge two edits", "done", 5810, 5782),
      subagent("Questions", "What Automerge costs in size", "done", 5810, 5795),
      subagent("Questions", "How the list is stored today", "done", 5809, 5801),
      subagent("Views", "Walk the views as a new user", "done", 4600, 4571),
      subagent("Spec", "Review the spec", "done", 3480, 3461),
      subagent("Build", "Review the first copy", "done", 1300, 1282),
      subagent("Build", "Test a lost connection", "done", 260, 238),
      subagent("Build", "Try the merge on 1,000 edits", "working", 11),
      subagent("Build", "Review the merge", "working", 3),
    ],
    end: "running",
    progress: {
      title: "Sync the list between two devices",
      now: "Task 5: merge two edits of one field",
      stage: "Build",
      said: {
        Proposal: "One list, on every device",
        Questions: "3 answers: both edits are kept",
        Views: "4 views, the history is new",
        Spec: "Approved",
        Plan: "9 tasks, the merge comes fifth",
      },
      artifacts: [
        { target: "tries/two-devices.png", title: "Two devices at work", stage: "Build" },
        { target: "tries/back-online.png", title: "After a lost connection", stage: "Build" },
        { target: "crates/sync/src/merge.rs", title: "The rule of the merge", stage: "Build" },
      ],
      ...since(98, 97, 80, 74, 56, 52),
      tasks: [
        "Keep a history of each change",
        "Send the first copy in one piece",
        "Send the changes that follow",
        "Go on after a lost connection",
        "Merge two edits of one field",
        "Show who changed what",
        "Undo a change that came from elsewhere",
        "Say it in the documentation",
        "Try it on two real devices",
      ],
      done: 4,
    },
  },
  {
    project: "todo-app",
    prompt: "the list flickers when i scroll fast, can you look?",
    replies: ["I can see it too: each row measures itself again on every frame."],
    commands: ["cargo run --example scroll -- --rows 2000"],
    end: "running",
    progress: {
      kind: "fix",
      title: "List flickers in a fast scroll",
      now: "Keeps the heights of the rows",
      where: "Mac",
      severity: "ordinary",
      ask: {
        words: "the list flickers when i scroll fast, can you look?",
        pictures: [".reports/flicker.png", ".reports/badge/picture.png"],
      },
      notes: [
        {
          title: "Cause",
          text: "Each row **measures itself again** on every frame. In a fast scroll, a row is drawn at its old place first, then at its new one.",
        },
      ],
    },
  },
  {
    project: "todo-app",
    prompt: "A report came in: .reports/search",
    replies: ["The search compares letters as they are typed. I look at how the names are stored."],
    commands: ['rg -n "fn matches" crates'],
    end: "running",
    progress: {
      kind: "feedback",
      title: "Search misses names with an accent",
      now: "Looks for the cause",
      where: "Web",
      severity: "ordinary",
    },
  },
  {
    project: "todo-app",
    prompt: "A report came in: .reports/import",
    replies: ["The import stops at the first empty line. I write the fix."],
    commands: ["cargo nextest run -p import"],
    end: "running",
    progress: {
      kind: "feedback",
      title: "Import stops at an empty line",
      now: "Writes the fix",
      where: "Windows",
      severity: "serious",
    },
  },
  {
    project: "todo-app",
    branch: "fix/date-contrast",
    pull: { number: 49, merged: true },
    prompt: "A report came in: .reports/contrast",
    replies: ["The grey of the dates was too light. Pull request 49 is merged."],
    end: "completed",
    progress: {
      kind: "feedback",
      title: "Dates are hard to read in the sun",
      now: "Merged, pull request 49",
      where: "iPhone",
      severity: "minor",
    },
  },
  {
    project: "todo-app",
    prompt: "Update the dependencies",
    replies: ["14 are behind, and 3 of them change how they are called."],
    commands: ["cargo update --dry-run"],
    end: "running",
    progress: {
      kind: "job",
      title: "Update the dependencies",
      now: "Runs the tests with 14 new ones",
    },
  },
  {
    project: "recipes",
    branch: "show-grams",
    pull: { number: 24, checks: "failure" },
    prompt: "Show each recipe in grams as well as in cups",
    replies: [
      "A cup of flour and a cup of sugar do not weigh the same: I read the table of weights.",
    ],
    commands: ['rg -n "cup" recipes'],
    end: "running",
    progress: {
      kind: "change",
      title: "Show recipes in grams",
      now: "Converts the first 40 recipes",
      tasks: ["Read the weights", "Convert the recipes", "Choose the unit"],
      done: 1,
    },
  },
  {
    project: "home-server",
    prompt: "Move the films to the new disk",
    replies: ["The copy runs, and each film is compared with the old one before that one goes."],
    commands: ["rsync -a --checksum /mnt/old/films/ /mnt/new/films/"],
    end: "running",
    progress: { kind: "job", title: "Move the films", now: "212 of 640 copied" },
  },
  {
    project: "recipes",
    branch: "search-by-ingredients",
    pull: { number: 23, conflicts: true },
    prompt: "Search recipes by what is in the fridge",
    replies: ["The search is ready to try: `just run`, then type two ingredients."],
    end: "completed",
    progress: {
      kind: "change",
      title: "Search recipes by ingredients",
      now: "Ready to try, with 240 recipes",
    },
  },
  {
    project: "recipes",
    prompt: "Check that every recipe still opens",
    replies: ["An agent opens all 240 recipes. I go on when it ends."],
    end: "completed",
    waits: true,
    subagents: [
      {
        ...workflow(
          "",
          "Look for broken links in every recipe",
          "working",
          `${"d".repeat(31)}f${"d".repeat(6)}wwwwdwwd`,
          "Open the links · Try the archive",
          12,
        ),
        // Paseo counts a workflow that runs as work, which a made-up one is not.
        own: true,
      },
      { stage: "", task: "Open 240 recipes", state: "working", own: true, minutesAgo: [4] },
    ],
    progress: {
      kind: "job",
      title: "Check every recipe",
      now: "Opens 240 recipes, one by one",
    },
  },
  {
    project: "recipes",
    prompt: "Print a recipe on one page",
    replies: ["The print view needs the font files."],
    end: "permission",
    progress: {
      kind: "change",
      title: "Print a recipe on one page",
      now: "Fetch the fonts for the print view",
      tasks: ["Lay the page out", "Fetch the fonts", "Fit long recipes", "Try three printers"],
      done: 1,
    },
  },
  {
    project: "recipes",
    prompt: "Import the old recipe book",
    replies: ["I read the first 80 pages."],
    end: "failed",
    progress: { kind: "job", title: "Import the scanned recipe book", now: "Read page 81 of 212" },
  },
  {
    project: "home-server",
    prompt: "Back up the photos every night",
    replies: [
      "The backup runs every night at 03:00. The first one took 40 minutes, for 84 GB, and I restored one album from it to check: all 212 photos are the same.\n\nThree choices are yours, and nothing waits for them: until you answer, the backup keeps what you delete.",
    ],
    inbox: [
      {
        hoursAgo: 0,
        about: "Two albums are on your phone alone",
        message:
          "**Lisbon** and **Garden** were never copied to the server, so no backup has them yet. Open the photo app at home once, and tonight's backup takes them.",
      },
      DELETED,
      AWAY,
      TOLD,
    ],
    commands: ["restic backup /srv/photos", "restic check --read-data-subset=5%"],
    end: "completed",
    progress: {
      kind: "change",
      title: "Back up the photos every night",
      now: "First backup done, 84 GB",
    },
  },
  {
    project: "home-server",
    prompt: "Why is the disk filling up?",
    replies: [DISK],
    end: "completed",
    progress: {
      kind: "question",
      title: "What fills the disk?",
      now: "Old logs, 61 GB of them",
      ask: { words: "Why is the disk filling up?", pictures: [] },
      notes: [
        {
          title: "Answer",
          text: "**Old logs: 61 GB** of them, since nothing ever deleted one. I now keep 14 days, and 61 GB are free again.",
        },
      ],
    },
  },
  {
    project: "home-server",
    prompt: "Look after the server tonight",
    replies: [
      "The night is over. One thing needs a look: the certificate of the photo site ends in 9 days.",
    ],
    end: "completed",
    progress: {
      kind: "job",
      title: "Night of 14 January",
      now: "One certificate did not renew",
      parts: [
        {
          name: "Backup",
          state: "done",
          now: "84 GB, one album restored to check",
          minutesAgo: [310, 268],
        },
        {
          name: "Updates",
          state: "done",
          now: "11 packages, no restart needed",
          minutesAgo: [268, 262],
        },
        {
          name: "Certificates",
          state: "failed",
          now: "The photo site's did not renew: port 80 is closed",
          minutesAgo: [262, 261],
        },
        {
          name: "Disk",
          state: "done",
          now: "61% full, 2% more than last week",
          minutesAgo: [261, 260],
        },
        { name: "Logs", state: "done", now: "Nothing new", minutesAgo: [260, 254] },
      ],
    },
  },
  {
    project: "todo-app",
    prompt: "Let me rename a list",
    replies: ["A press on the name of a list now edits it. Pull request 47 is merged."],
    end: "completed",
    settledHoursAgo: 3,
    progress: { kind: "change", title: "Rename a list", now: "Merged, pull request 47" },
  },
  {
    project: "recipes",
    prompt: "Share a recipe with a link",
    replies: ["Each recipe has a link that opens it without an account. It is on the site."],
    end: "completed",
    settledHoursAgo: 26,
    progress: { kind: "change", title: "Share a recipe by its link", now: "On the site" },
  },
  {
    project: "home-server",
    prompt: "Can the server stay awake for less?",
    replies: ["Yes: it slept 14 hours a day last week, and it wakes for the backups."],
    end: "completed",
    settledHoursAgo: 80,
    progress: { kind: "question", title: "How long the server sleeps", now: "14 hours a day" },
  },
];
