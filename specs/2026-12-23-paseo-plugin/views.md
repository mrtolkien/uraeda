---
status: approved
---

# Views: Paseo plugin

> [!NOTE]
>
> Approved on 2026-12-23: "Move to the spec."
>
> - **The overview is a canvas**: one card per step, what it made above it, its subagents under it.
> - **Each kind of session has its look**: a feature, a small change, a fix, feedback, a release or
>   a build, a question, and a job.
> - **The sidebar** groups by project, puts first what needs you, glows until you look, and folds
>   reports and jobs into one line.
> - **Comments are pills of the message box**, and stay under their paragraph once sent.
> - **The inbox** holds messages and questions during a turn, with an archive.
> - **A script moves the views itself**, and the plugin's own tools never ask for permission.
> - **Catppuccin** is the theme, Mocha and Latte.
> - **Not seen yet**: a real iPhone, a notification on its screen, and any agent but Claude.

These views show the first of the three features, comments and the sidebar, for someone who follows
many sessions on a Mac and steers from a phone. They come from the [proposal](proposal.md), the
[discovery](discovery-01.md), and your [answers](clarifications-01.md).

The pictures are the real plugin in a real Paseo, with made-up sessions. To use it in your own
Paseo, run this from the feature's worktree, then pick "Uraeda" in Settings > Sidebar, and "Uraeda
Mocha" in Settings > Appearance:

```sh
paseo plugin install "$PWD/paseo"
```

## Views

### What each kind of session shows

The agent says what kind of work it does in its first call of `set_title_and_progress`, the one tool
behind all of these views. The kind is the small icon under the state's dot in the sidebar.

| Kind             | Under the title in the sidebar       | First in the overview         |
| ---------------- | ------------------------------------ | ----------------------------- |
| Feature          | the task being built, and a bar      | the stages and the tasks      |
| Small change     | what it does now                     | the same, opened by you       |
| Release or build | what it does now, and each platform  | a card for each platform      |
| Feedback         | platform, severity, what it does now | the report                    |
| Fix              | platform, severity, what it does now | your message and its pictures |
| Question         | the answer, in a few words           | the answer, opened by you     |
| Job              | what it found, and each of its parts | a card for each part          |

### A release

![A release: each platform with its state, its time, and its link, and the one that failed in red](mockups/release.png)

Look first at the red one: a platform that failed says why, and is red in the sidebar too. The names
are the agent's, so a project with two platforms, or with none and three servers, looks the same.
Once all are out, the sidebar goes back to one line.

### A script that moves the views

A release script often runs for half an hour while the agent waits and says nothing. So each session
gives its scripts one command, in `URAEDA_PROGRESS`: the name of the part, its state, what to say
about it, and a link when there is one.

```sh
"${URAEDA_PROGRESS:-true}" Android working "Builds the package" 2>/dev/null || true
"${URAEDA_PROGRESS:-true}" Android done "In review" https://play.google.com/console 2>/dev/null || true
```

The states are `waiting`, `working`, `done`, `failed`, and `skipped`. `--now "Signs the apps"`
changes the session's own line. The command prints nothing and never fails, and outside of Paseo the
line does nothing, so a script can keep it everywhere.

### Feedback

A report: the person's words, the picture, the cause, and the last 60 seconds before it was sent
(`mockups/feedback.png`, deleted)

The title says the problem in a few words, and the person's own words stand under it as they wrote
them. A press makes the picture larger, and a video plays in place. "The last 60 seconds" is the
report's timeline: where the errors are, then what the person pressed and opened.

The views read any folder with a text, pictures, and a timeline, so any app's reports can be shown.
Severity is said by its arrows and its weight, never by a colour, since colour says the state.

### A fix

A fix: your message and your picture, then the cause that the agent found (`mockups/fix.png`,
deleted)

It is feedback from you, so it is shorter: your first message and its pictures, then the cause, the
fix, and the proof, each as the agent finds it.

### A job

A night's job: five parts, with the one that failed in red and its reason (`mockups/job.png`,
deleted)

A session that started by itself, by the hour or by an alert, uses the release's cards for its own
parts.

### The overview of a feature

![The canvas: five steps done, the build open with its tasks, pictures above and subagents under](mockups/overview.png)

Look first at the wide card: it is where the feature is, in the colour of its state. What is done is
on its left, small, with the time it took and what came out of it. What is still to come is on its
right, only drawn in dashes.

- **Above a card** is what the step made: its pictures as one pile, the newest on top, then its
  files and links. They come from the feature's folder by themselves, and the agent can add others.
- **Under a card** are its subagents: a line each while the step runs, then only their number.
- **In the build's card** are its tasks: the one being built, the next ones, and the others folded.

![A step opened: its four pictures larger, its file, and its subagent with the time it took](mockups/step.png)

A press on a card or on its pile opens all of the step under the canvas. A press on a picture makes
it larger, on a file opens it, and on a subagent opens its own chat beside.

Beside the chat, the same steps go from top to bottom (`mockups/beside.png`, deleted)

The canvas never scrolls sideways. Where the seven steps do not fit side by side, beside a chat or
on a phone, they go from top to bottom in the same order.

Tug's canvas is a different thing: a desk where you place the windows of your sessions by hand. What
is taken from Tug is its map of a cycle, where a card stands for a step. Three choices keep it
readable at a glance:

- a card is a step, never a task, so a build of thirty tasks still has seven cards;
- you never place or move a card, so every feature is read the same way;
- only the step that runs shows its detail, and the others wait for a press.

The overview opens once for each workspace, before the chat's tab, and stays closed when you close
it. "Task 5 of 9", above the message box, opens it again. It never opens by itself on a phone, nor
for a small change or a question.

### The inbox

The inbox open above the message box, with three messages already read, one line each
(`mockups/inbox.png`, deleted)

What waits for you is a card, and what you read is a line. The pill is green while a message is not
read, orange while a question waits, and grey otherwise.

The overview's archive open under the inbox, and the sidebar's archive open under the sessions
(`mockups/archived.png`, deleted)

Since then, at your request, a session is settled where it was archived, and "Archived" is inside
"Settled", one folded line at the bottom of the sidebar: see the [spec](spec.md).

Each line has its archive button when the pointer is on it, and the button beside "Inbox" archives
all that was read. The archive is folded under the inbox, and gives a line back.

A finished session: the last reply, then the question and the message that still wait under it
(`mockups/turn-over.png`, deleted)

Paseo folds a finished turn down to its last reply. So what you did not answer or read then stands
under that reply, and opens in place.

### A question

![A question with its context, a table on real tasks, and its answers with their pros and cons](mockups/question.png)

Look first at the sizes: the question, then its parts with an icon each, then each answer, then what
speaks for and against it. Colour is kept for the state, and for what you picked.

### The sidebar

Every picture shows it: sessions under their project, and in a project, what needs you first. The
glow is 5 pixels wide, and breathes until you open the session, on its chat or on its overview.
Nothing else moves.

From two on, the reports and the jobs of a project are one line, "4 reports and 1 job", with how
many work and how many are done. One that needs you, that failed, or that is done and not opened yet
stands on its own line, out of the fold. A press unfolds the line, as in the picture of the report
above.

### Comments

![Three comments as pills in the message box, with one open to change its words](mockups/comment-open.png)

A comment becomes a pill in the message box as soon as you write it. A press opens it, and its cross
removes it. The pills shorten their words to fit the line. When even short ones do not fit, Paseo
folds them into a list, and a press on a line of the list opens that comment.

The comments once sent: each stays under its paragraph, and the message quotes each passage
(`mockups/comments-sent.png`, deleted)

You can also select a few words, then press ⇧⌘L or the comment button: the comment is about those
words alone. ⌘L is Paseo's own key for the message box.

### Diagrams, files, and commands in the chat

![A sequence diagram in the chat, and a flow opened larger beside it](mockups/diagram.png)

Pele draws a Mermaid block in the theme's colours. Its buttons show the source, copy it, and open
the diagram beside the chat, where you zoom and drag.

The lines of a file around the one that the reply names (`mockups/file-preview.png`, deleted)

The pointer on a file shows its lines, and on a pull request its title and its state. A shell block
has "Run in a terminal". "Files and links", in the overview, lists all that a chat named.

Three things of Smooth Chat are left out: its Markdown message box, which changes Paseo's own code,
its suggestions of prompts, which call a model each time, and its card of what fills the context.

### The light theme

A feature that needs you in the light theme, Catppuccin Latte (`mockups/theme-light.png`, deleted)

Catppuccin is the theme: Mocha in the dark, Latte in the light. On any other theme that you pick,
the state colours stay Catppuccin's.

### The phone

The same views, at 390 points wide.

The sidebar on the phone (`mockups/phone-sidebar.png`, deleted)

A question in the inbox on the phone (`mockups/phone-question.png`, deleted)

![The overview on the phone](mockups/phone-overview.png)

Further down, the step that runs, with its picture, its tasks, and its subagents
(`mockups/phone-canvas.png`, deleted)

A release on the phone (`mockups/phone-release.png`, deleted)

A report on the phone (`mockups/phone-feedback.png`, deleted)

A fix on the phone (`mockups/phone-fix.png`, deleted)

Two comments on the phone, as pills in the message box (`mockups/phone-comment.png`, deleted)

In Paseo's own app on a phone, a press on a pill does not open its comment, since Paseo gives
plugins no way to know of it. The comment is changed under its paragraph. A report's video is only
named there, since plugins cannot play one in that app.

## Persona walk

A developer with seventeen sessions in three projects walked every view again: on a wide screen,
with the sidebar at its narrowest, beside a chat, then at a phone's width, in both themes. A real
Claude session ran the tools, the command, and subagents. The walk fixed:

- a session opened on its overview kept its glow, because Paseo only counts the chat as read;
- a step opened from the canvas was under the fold: the page now moves to it;
- the running card was green as soon as a message waited: it stays blue while the step runs;
- a step that the agent had not named in its list hid the whole canvas: it now takes its place;
- a subagent that ended stayed "working": its end now comes from its own log;
- on the phone, what a step said was cut after a few words: it takes two lines;
- a script's news waited for the agent's next word after a reload of the plugin: they show at once;
- macOS removes what its temporary folder holds after three days: the command is kept for longer
  turns.

A subagent in the background of an agent other than Claude shows no end of its own: it is closed
with the turn.
