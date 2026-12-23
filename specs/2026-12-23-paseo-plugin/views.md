---
status: awaiting-human
---

# Views: Paseo plugin

> [!IMPORTANT]
>
> Views to look at, about 15 minutes: your second pass of comments, and the sessions that are not
> Uraeda features.
>
> - **Releases, feedback, and fixes** each have their own look, in the sidebar and in the overview.
>   One tool sets it, for any project.
> - **Two kinds I added**: a question, whose answer stands in the sidebar, and a job, like a night's
>   run or a disk alert. They come from your last 100 sessions on one project.
> - **One pill per comment** in the message box, **an overview** that opens as the first tab, and
>   **an archive** in every inbox.
> - **Permissions, still open**: in Paseo's mode that asks before each tool, these tools ask too. I
>   would let them through, since they only write to the inbox, the sidebar, and the overview.
> - **Not seen yet**: a real iPhone, a notification on its screen, a real agent's news reaching the
>   views, which waits for that permission, and any agent but Claude calling the tools.

These views show the first of the three features, comments and the sidebar, for someone who follows
many sessions on a Mac and steers from a phone. They come from the [proposal](proposal.md), the
[discovery](discovery-01.md), and your [answers](clarifications-01.md).

The pictures are the real plugin in a real Paseo, with made-up sessions. To use it in your own
Paseo, run this from the feature's worktree, then pick "Uraeda" in Settings > Sidebar, and "Uraeda
Mocha" in Settings > Appearance:

```sh
npm install --prefix specs/2026-12-23-paseo-plugin/mockups/plugin
paseo plugin install "$PWD/specs/2026-12-23-paseo-plugin/mockups/plugin"
```

The first line brings Pele, which draws the diagrams. Without it, the plugin does not start.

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

A release script often runs for half an hour while the agent waits and says nothing. So the script
itself can write the state of each platform to a small file, which the views follow.

### Feedback

![A report: the person's words, the picture, the cause, and the last 60 seconds before it was sent](mockups/feedback.png)

The title says the problem in a few words, and the person's own words stand under it as they wrote
them. A press makes the picture larger, and a video plays in place. "The last 60 seconds" is the
report's timeline: where the errors are, then what the person pressed and opened.

The views read any folder with a text, pictures, and a timeline, so any app's reports can be shown.
Severity is said by its arrows and its weight, never by a colour, since colour says the state.

### A fix

![A fix: your message and your picture, then the cause that the agent found](mockups/fix.png)

It is feedback from you, so it is shorter: your first message and its pictures, then the cause, the
fix, and the proof, each as the agent finds it.

### A job

![A night's job: five parts, with the one that failed in red and its reason](mockups/job.png)

A session that started by itself, by the hour or by an alert, uses the release's cards for its own
parts.

### The overview of a feature

![The overview tab: the session's card, its inbox in small lines, the stages, and the tasks](mockups/overview.png)

Look first at the order: the card says what the session is and what it needs, in the colour of its
state. Then come the inbox, the stages with the time each took, the tasks of the one that runs, and
the files and links of the chat.

It opens once for each workspace, before the chat's tab, and stays closed when you close it. "Task 5
of 9", above the message box, opens it again. It never opens by itself on a phone, nor for a small
change or a question.

The agent writes the title, the stages, and the tasks, with `set_title_and_progress`.

### The inbox

![The inbox open above the message box, with three messages already read, one line each](mockups/inbox.png)

What waits for you is a card, and what you read is a line. The pill is green while a message is not
read, orange while a question waits, and grey otherwise.

![The overview's archive open under the inbox, and the sidebar's archive open under the sessions](mockups/archived.png)

Each line has its archive button when the pointer is on it, and the button beside "Inbox" archives
all that was read. The archive is folded under the inbox, and gives a line back.

![A finished session: the last reply, then the question and the message that still wait under it](mockups/turn-over.png)

Paseo folds a finished turn down to its last reply. So what you did not answer or read then stands
under that reply, and opens in place.

### A question

![A question with its context, a table on real tasks, and its answers with their pros and cons](mockups/question.png)

Look first at the sizes: the question, then its parts with an icon each, then each answer, then what
speaks for and against it. Colour is kept for the state, and for what you picked.

### The sidebar

Every picture shows it: sessions under their project, and in a project, what needs you first. The
glow is now 5 pixels wide, and still breathes until you open the session. Nothing else moves.

### Comments

![Three comments as pills in the message box, with one open to change its words](mockups/comment-open.png)

A comment becomes a pill in the message box as soon as you write it. A press opens it, and its cross
removes it. The pills shorten their words to fit the line. When even short ones do not fit, Paseo
folds them into a list, and a press on a line of the list opens that comment.

![The comments once sent: each stays under its paragraph, and the message quotes each passage](mockups/comments-sent.png)

You can also select a few words, then press ⇧⌘L or the comment button: the comment is about those
words alone. ⌘L is Paseo's own key for the message box.

### Diagrams, files, and commands in the chat

![A sequence diagram in the chat, and a flow opened larger beside it](mockups/diagram.png)

Pele draws a Mermaid block in the theme's colours. Its buttons show the source, copy it, and open
the diagram beside the chat, where you zoom and drag.

![The lines of a file around the one that the reply names](mockups/file-preview.png)

The pointer on a file shows its lines, and on a pull request its title and its state. A shell block
has "Run in a terminal". "Files and links", in the overview, lists all that a chat named.

Three things of Smooth Chat are left out: its Markdown message box, which changes Paseo's own code,
its suggestions of prompts, which call a model each time, and its card of what fills the context.

### The light theme

![A report in the light theme, Catppuccin Latte](mockups/theme-light.png)

Catppuccin is the theme: Mocha in the dark, Latte in the light. On any other theme that you pick,
the state colours stay Catppuccin's.

### The phone

The same views, at 390 points wide.

![The sidebar on the phone](mockups/phone-sidebar.png)

![A question in the inbox on the phone](mockups/phone-question.png)

![The overview on the phone](mockups/phone-overview.png)

![A release on the phone](mockups/phone-release.png)

![A report on the phone](mockups/phone-feedback.png)

![A fix on the phone](mockups/phone-fix.png)

![Two comments on the phone, as pills in the message box](mockups/phone-comment.png)

In Paseo's own app on a phone, a press on a pill does not open its comment, since Paseo gives
plugins no way to know of it. The comment is changed under its paragraph. A report's video is only
named there, since plugins cannot play one in that app.

## Persona walk

A developer with thirteen sessions in three projects walked every view again: on a wide screen, with
the sidebar at its narrowest, then at a phone's width, in both themes. The walk fixed:

- a sent comment was gone from the chat after a reload: it now has its own place under the message;
- a question opened at the end of the chat left the screen, because Paseo follows the chat's end:
  its title now stays where you pressed it;
- "Show it in the chat", in an open comment, did nothing for the same reason;
- "You answered" was larger than the question above it;
- the inbox and an open comment had their title twice on the phone;
- the tint behind a commented paragraph was cut inside a card;
- two replies with the same words shared their comments;
- the cause of a report was under the fold, below its long timeline;
- a report that was fixed said "Ready" without saying what was done;
- a platform alone on its line was twice as wide as the others;
- in the narrowest sidebar, the severity left one letter of what the agent does.
