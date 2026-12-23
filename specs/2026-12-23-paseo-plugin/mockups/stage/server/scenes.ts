/** Made-up sessions, one per state the views show. No name or text is a real session's. */
export interface Scene {
  project: string;
  prompt: string;
  replies: string[];
  /** Said to the user during the turn, each before some commands. */
  messages?: { about: string; message: string; hoursAgo: number }[];
  commands?: string[];
  end: "running" | "completed" | "failed" | "permission";
  progress?: Record<string, unknown>;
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

See \`crates/core/src/due.rs\` for the rule and its cases.`;

const REPEAT = `The repeat menu works, and every case of the spec passes, except one that the spec does not settle.

A task due on Monday that you complete on Wednesday can repeat in two ways. Both are one line of code, and they feel different after a late week.`;

const OFFLINE = [
  {
    about: "What happens when both are offline",
    hoursAgo: 50,
    message: `Nothing is lost: each device keeps its own changes, and they merge when both are back.

- Two edits of different fields are both kept.
- Two edits of the same field keep the later one, and the other stays in the history.`,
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

export const SCENES: Scene[] = [
  {
    project: "todo-app",
    prompt: "Read due dates the same way everywhere",
    replies: [DUE],
    end: "completed",
    progress: {
      title: "Read due dates by one rule",
      now: "Pull request 41 is open",
      done: 6,
      total: 6,
    },
  },
  {
    project: "todo-app",
    prompt: "Build the plan of recurring tasks",
    replies: [REPEAT],
    end: "completed",
    progress: {
      title: "Add recurring tasks",
      now: "Repeat menu",
      done: 3,
      total: 9,
      ask: {
        question:
          "When a late task repeats, does it count from its due day or from the day you did it?",
        found: "The spec says “every Monday”, and never speaks of a late task.",
        tried: "Both rules, on your list of last month: 4 of 31 tasks change day.",
        guessed: "From the due day, so “every Monday” stays on Mondays.",
        options: [
          {
            label: "From the due day",
            effect: "Monday stays Monday, however late you are.",
            recommended: true,
          },
          {
            label: "From the day you did it",
            effect: "Done on Wednesday, it comes back next Wednesday.",
          },
        ],
      },
    },
  },
  {
    project: "todo-app",
    prompt: "Build the sync between two devices. And what happens when both are offline?",
    replies: ["I read how the list is stored, and I start with the merge."],
    messages: OFFLINE,
    commands: [
      "cargo nextest run -p sync",
      'rg -n "fn merge" crates',
      "cargo nextest run -p sync merge",
      "cargo clippy -p sync",
    ],
    end: "running",
    progress: {
      title: "Sync the list between two devices",
      now: "Task 5: merge two edits of one field",
      done: 4,
      total: 9,
    },
  },
  {
    project: "todo-app",
    prompt: "the list flickers when i scroll fast, can you look?",
    replies: ["I can see it too: each row measures itself again on every frame."],
    end: "running",
  },
  {
    project: "recipes",
    prompt: "Search recipes by what is in the fridge",
    replies: ["The search is ready to try: `just run`, then type two ingredients."],
    end: "completed",
    progress: { title: "Search recipes by ingredients", now: "Ready to try, with 240 recipes" },
  },
  {
    project: "recipes",
    prompt: "Print a recipe on one page",
    replies: ["The print view needs the font files."],
    end: "permission",
    progress: {
      title: "Print a recipe on one page",
      now: "Fetch the fonts for the print view",
      done: 1,
      total: 4,
    },
  },
  {
    project: "recipes",
    prompt: "Import the old recipe book",
    replies: ["I read the first 80 pages."],
    end: "failed",
    progress: { title: "Import the scanned recipe book", now: "Read page 81 of 212" },
  },
  {
    project: "home-server",
    prompt: "Back up the photos every night",
    replies: ["The backup runs at 03:00, and I restored one album from it to check."],
    end: "completed",
    progress: { title: "Back up the photos every night", now: "First backup done, 84 GB" },
  },
  {
    project: "home-server",
    prompt: "Why is the disk filling up?",
    replies: ["Old logs: 61 GB of them. I now keep 14 days."],
    end: "completed",
    progress: { title: "Find what fills the disk", now: "Old logs removed, 61 GB free again" },
  },
];
