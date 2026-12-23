---
status: approved
revision: 2
clarifications: 1
risk-tier: high
plan-review: false
---

# Spec: Paseo plugin

> [!NOTE]
>
> Approved on 2026-12-23, and changed the same day at your request: you settle a session, where the
> spec had you archive it. See [Settle a session](#us9-settle-a-session-you-are-done-with-p1).
>
> - You approve the views as you saw them, built as a tested plugin in `paseo/`. The prototype's
>   code is the start. The components and the board of proposals stay features of their own.
> - **A merge to `main` updates the plugin.** One command installs it, and Paseo's update brings
>   what was merged since. It is in no release of `ura`. Four decisions change.
> - **Comments join the running turn.** The round said that they wait for its end. You then made
>   them part of the message box, so they leave as any message does, by your own setting in Paseo.
> - **Each message and question in the inbox notifies your devices**, the phone too, unless you are
>   looking at that session.
> - **The plugin's tools run without asking you.** A misled agent could write false words in your
>   sidebar, inbox, and notifications. It could run nothing more than today.
> - **Not verified yet: Paseo's own app on a phone, and any agent but Claude.** The plan's first
>   task tries the app on a phone's emulator. A view that fails there keeps Paseo's own in its
>   place, and you are told. Your iPhone, and its notifications, are yours to try before the merge.
>   An agent that never calls the tools shows only its state.
> - Risk tier `high`, for the new stored data and those tools. The plan does not wait for you, since
>   you saw it all run.

The plugin brings Uraeda into Paseo, the app that runs your agents. You comment inside a reply, and
see what each session is for, does now, and needs from you. You read and answer during a turn, even
one that lasts days. See the [proposal](proposal.md), [discovery](discovery-01.md),
[clarifications](clarifications-01.md), and [views](views.md).

## Decisions

- **Changed: [Stack](../decisions/stack.md)**. The plugin for Paseo and `ura` share nothing: neither
  calls the other, nor reads its code or its data. `ura` goes once the plugin does all that you use
  it for.
- **Changed: [Toolchain](../decisions/toolchain.md)**. Only the checks of the plugin need Node.
- **Changed: [Distribution](../decisions/distribution.md)**. Paseo installs and updates the plugin
  from the `paseo/` folder of the default branch.
- **Changed: [Code quality](../decisions/code-quality.md)**. The limits on a function's size hold
  for the plugin too.

Relied on:

| Decision                                       | What it means for this spec                                          |
| ---------------------------------------------- | -------------------------------------------------------------------- |
| [Testing](../decisions/testing.md)             | tests for what is stored, sent, or computed, and none for the look   |
| [Compatibility](../decisions/compatibility.md) | a later version may drop what an earlier one stored on a session     |
| [Diagrams](../decisions/diagrams.md)           | a Mermaid block becomes a picture of shapes and text, with no script |

How the views look, move, and speak is in their [guide](../ui/paseo.md), written from your comments.

## User stories

### US1: Install the plugin (P1)

One command installs the plugin in Paseo. You then pick its sidebar and its theme once, in Paseo's
settings.

Key scenarios:

1. **Given** a Paseo with plugins turned on, **When** you run
   `paseo plugin install github:mrtolkien/uraeda:paseo`, **Then** the plugin runs, with nothing else
   to install.
2. **Given** the plugin installed and a fix merged to `main`, **When** you run
   `paseo plugin update uraeda`, **Then** the fix is there, and no running turn is interrupted.

### US2: Comment inside a reply (P1)

You press the button of a paragraph, or select a few words, and write. The comment stays under its
paragraph, and is a pill of the message box until you send.

![Three comments as pills in the message box, with one open to change its words](mockups/comment-open.png)

Agreed in the session on 2026-12-23, in the [views](views.md#comments).

Key scenarios:

1. **Given** three comments on a reply, **When** you press send, **Then** the agent gets one
   message, with each passage quoted above its comment.
2. **Given** two comments not sent, **When** you reload Paseo or open the session on another device,
   **Then** both are still there.
3. **Given** a comment sent yesterday, **When** you scroll to its paragraph, **Then** it is under
   it, marked as sent.

More scenarios:

1. **Given** words selected in a reply, **When** you press ⇧⌘L, **Then** the comment is about those
   words alone.
2. **Given** a comment that waits, **When** you press the cross of its pill, **Then** it is removed
   from the paragraph too.

### US3: See which session needs you (P1)

The sidebar groups the sessions by project, what needs you first. Each says what it is for and what
it does now, with its task while it builds.

![The sidebar with every state, beside the overview of a feature](mockups/overview.png)

Agreed in the session on 2026-12-23, in the [views](views.md#the-sidebar).

Key scenarios:

1. **Given** a session that builds task 5 of 9, **When** its agent asks you a question, **Then** its
   row turns orange, glows, and shows the question, while the agent works on.
2. **Given** a glowing session, **When** you open its chat or its overview, **Then** the glow ends.
   Its colour stays until you answer.
3. **Given** four reports and a job that work, **When** one of them fails, **Then** it leaves the
   folded line, and stands on its own in red.

### US4: Read and answer during a turn (P1)

The agent puts in the session's inbox what you must not miss: an answer, a finding, or a question
with its context. You read and answer at any time.

![A question with its context, a table on real tasks, and its answers with their pros and cons](mockups/question.png)

Agreed in the session on 2026-12-23, in the [views](views.md#the-inbox).

Key scenarios:

1. **Given** "Why is the import slow? And fix the badge", **When** the agent knows the answer to the
   first, **Then** you read it in the inbox while the badge is still being fixed.
2. **Given** a question asked two days ago, **When** you pick an answer, **Then** the agent gets it
   with the question quoted, in the turn that runs.
3. **Given** a turn that ended, **When** a question still waits, **Then** it stands under the last
   reply, and opens there.

More scenarios:

1. **Given** a question that you answered in the chat, **When** the agent closes it, **Then** it no
   longer waits.
2. **Given** a message that you archived, **When** you open the inbox's archive, **Then** you can
   take it back.

### US5: See where a feature is (P1)

The overview is the first tab of a feature. It shows one card per step, with what the step made
above it and its subagents under it.

![A step opened: its four pictures larger, its file, and its subagent with the time it took](mockups/step.png)

Agreed in the session on 2026-12-23, in the [views](views.md#the-overview-of-a-feature).

Key scenarios:

1. **Given** a feature at its build, **When** you open its overview, **Then** the build's card is
   the large one, with its tasks, and each earlier step says its time and its result.
2. **Given** a view drawn and saved in the feature's `mockups/` folder, **When** you look at the
   overview, **Then** the picture is on the card of the views, though the agent did not say so.
3. **Given** a subagent that runs, **When** you press its line, **Then** its own chat opens beside.

More scenarios:

1. **Given** a feature that goes on in a new session, **When** its agent says where it is for the
   first time, **Then** the steps of the last session are still there.

### US6: Follow releases, feedback, fixes, and jobs (P2)

A session that is no feature shows what matters for its kind: each platform of a release, the report
of a feedback, your message for a fix, the parts of a job.

![A release: each platform with its state, its time, and its link, and the one that failed in red](mockups/release.png)

Agreed in the session on 2026-12-23, in the [views](views.md#what-each-kind-of-session-shows).

Key scenarios:

1. **Given** an agent that waits for a release script, **When** the script runs
   `"${URAEDA_PROGRESS:-true}" Linux failed "libssl is missing" 2>/dev/null || true`, **Then** Linux
   turns red with those words, in the sidebar and in the overview.
2. **Given** a report with a text, a picture, and a timeline, **When** its session starts, **Then**
   you read the person's words, the picture, and the last seconds before they sent it.

More scenarios:

1. **Given** the same script run in a terminal outside Paseo, **When** it reaches that line,
   **Then** nothing happens, and the script goes on.

### US7: Steer from the phone (P2)

The same views, at a phone's width: the sidebar, the inbox, the overview, and the comments.

![The overview on the phone](mockups/phone-overview.png)

Agreed in the session on 2026-12-23, in the [views](views.md#the-phone).

Key scenarios:

1. **Given** a phone away from the desk, **When** an agent asks a question, **Then** a notification
   shows it, and a press opens that session.
2. **Given** a comment written on the phone in Paseo's own app, **When** you want to change it,
   **Then** you press it under its paragraph, since a pill does not open there.

### US8: Read a reply without leaving it (P3)

A diagram is drawn in the chat, a file shows its lines under the pointer, and a shell block can run
in a terminal.

![A sequence diagram in the chat, and a flow opened larger beside it](mockups/diagram.png)

Agreed in the session on 2026-12-23, in the
[views](views.md#diagrams-files-and-commands-in-the-chat).

Key scenarios:

1. **Given** a reply with a Mermaid block, **When** it is complete, **Then** you see the diagram in
   the theme's colours.
2. **Given** a reply that names `due.rs:15`, **When** the pointer is on it, **Then** you see the
   lines around line 15.

### US9: Settle a session you are done with (P1)

> "I want something lighter, smoother. T3code has "settled", which I think is just a flag on the
> session/workspace."

One press, or a shortcut, takes a session out of the list. It stops nothing and deletes nothing, and
the session comes back by itself when something happens in it.

Asked in the session on 2026-12-23: settle takes the place of archive as a row's main button, "and
also I need a keyboard shortcut for it".

Key scenarios:

1. **Given** a finished session, **When** you press "Settle" on its row, or ⇧⌘S with that session
   open, **Then** its row moves out of the list, and its chat stays as it was.
2. **Given** settled sessions, **When** you look at the sidebar, **Then** none shows, nor a count of
   them. One line, "Settled", stands at the bottom, above the usage, in reach without scrolling. A
   press opens it, the last settled first, whatever their project.
3. **Given** a settled session, **When** a turn starts in it, **Then** it is back under its project,
   and stays there once the turn ends, with its question, its error, or its result.

More scenarios:

1. **Given** a settled session, **When** you press its button in "Settled", or ⇧⌘S with it open,
   **Then** it is back under its project.
2. **Given** a session whose turn runs, **When** you settle it, **Then** it stays, and its row says
   that it still works.
3. **Given** a settled session, **When** you open and read it, **Then** it stays settled.
4. **Given** a session whose files or terminals you no longer need, **When** you choose "Archive" in
   its row's menu, **Then** Paseo archives it. It is under "Archived", at the end of "Settled".

## Architecture

The plugin uses only what Paseo documents, and keeps all of its data on Paseo's sessions: no
database, no server, and no second model. Its prototype (`mockups/plugin/`, moved) goes to
[`paseo/`](/paseo/) and is cleaned there, not written again. Ten functions pass the size limit, and
are split. One thing is new since the views: what you are still writing is kept.

- **What is stored** has one definition per kind of data, in the [data model](data-model.md), shared
  by the side that writes it and the views that read it.
- **The tools** let the agent say where it stands, send a message, ask a question, and close one.
  They own when a step starts, what it made, and what the inbox keeps.
- **The recorder** follows a session's subagents by itself, and the script's command. It owns when a
  subagent ends.
- **The state of a session** is one rule for every view: needs you, stopped, ready, working, or
  quiet.
- **What you do** on a device, such as a comment, an answer, or a session settled, goes to the
  plugin's server, which stores one act at a time for each session. So what you do on two devices at
  once is all kept.
- **Settled** is a mark on the session. It names the session's last turn, which the server's side
  records with no app open, so a later turn ends it. Paseo's time of the last activity cannot serve:
  it also moves when the plugin writes its own data.
- **The views** are the sidebar, the overview, the inbox, and the reply with its comments. They hold
  the look alone.
- **The sample sessions**, now in [`paseo/samples/`](/paseo/samples/), move to the repository too.
  One recipe starts a Paseo apart from yours with them, to look at every view.
- **The skill** gains a line, for any tool with an inbox: an answer given there that decides
  something is written in the feature's files, in your words, as an answer given in a chat.

Tradeoffs:

- Every merge to `main` counts as an update of the plugin, even one that does not touch it.
- What an agent forgets to say is not shown. You chose this over a second model.
- The end of Claude's background subagents is read from Claude's own log, whose format nothing
  promises. If it changes, they show "background" until the turn ends.
- A new version of Paseo can break the plugin. The oldest version that it runs on is written in it.

## Edge cases

| Importance | Situation                                              | What happens                                                               |
| ---------- | ------------------------------------------------------ | -------------------------------------------------------------------------- |
| High       | The message with your comments fails to send           | they wait again as pills, with their words                                 |
| High       | An inbox with more than 100 messages and questions     | the oldest go, and a question that waits never does                        |
| High       | The script's command is missing or fails               | the script goes on: the command prints nothing, and never stops it         |
| High       | Paseo closes while you write a comment or an answer    | the field opens again with its words, on that session, on any device       |
| Normal     | Two devices change the same session's comments at once | both changes stay, unless they are about the same comment                  |
| Normal     | An agent that never calls the tools                    | its row shows Paseo's title and state, and no overview opens by itself     |
| Normal     | An agent that names a step missing from its list       | the step takes its place after the current one, and the agent is told      |
| Normal     | A title too long for the sidebar at its narrowest      | it is cut at its end, and the state, the icon, and the task's count stay   |
| Normal     | Another plugin that also redraws replies               | Paseo keeps the first one: the comments can be missing until you remove it |
| Normal     | A project where every session is settled               | it leaves the list, and comes back with the first of them                  |
| Normal     | A question not answered when you settle its session    | it goes with it, and a new one brings the session back                     |
| Normal     | A command left running after the turn, like a server   | it can be settled, and the command runs on                                 |
| Normal     | ⇧⌘S on a file or a terminal, with no chat in front     | it settles every session of that workspace                                 |
| Niche      | A diagram that cannot be drawn                         | its text shows as a code block                                             |
| Niche      | A report's video, in Paseo's own app on a phone        | only its name shows, since a plugin cannot play it there                   |

## Success criteria

- **SC-001** (nothing to copy): Three comments on one reply reach the agent with no copy, no paste,
  and one press on send.
- **SC-002** (two seconds): What an agent or a script says shows in the sidebar within 2 seconds,
  with your 20 most recent sessions open.
- **SC-003** (smooth): A reply that streams keeps 60 frames a second on the Mac, with the sidebar
  and an overview open.
- **SC-004** (a real release): The next release run from Paseo shows every platform's state, with no
  call by its agent.
- **SC-005** (found at once): In a list of 17 sessions, what needs you is above all the rest of its
  project, and the counts at the top name every one.

## Assumptions

The points settled in the clarifications, [to check](clarifications-01.md#check-these) and
[without the human](clarifications-01.md#settled-without-the-human), hold as written there, but for
the comments sent during a turn. Settled while writing this spec:

- An answer to a question always joins the running turn, whatever Paseo's setting: work may wait for
  it.
- The archive of the sidebar is Paseo's own, kept as long as Paseo keeps it. The inbox's archive
  goes with its session. A session stays settled until it comes back, with no limit of time.
- The overview opens by itself, once on each computer, for a feature, a release, a build, a
  feedback, a fix, and a job. It does not for a small change or a question.
- A session is a feature's when its branch has the name of a folder in `specs/`, and a small
  change's when it has the name of one in `specs/changes/`.
- The library of diagrams, Pele, is MIT licensed, and its file of 730 KB is kept in `paseo/`. An
  install from a Git folder with that file, and an update, both ran in a test Paseo.
- `ura` stays as it is, and nothing of it is removed by this feature.
- `INSTALL.md`, a new page of `docs/`, and `CONTRIBUTING.md` say how to install, use, and build the
  plugin.

## Constitution check

| I. Humans stay in control | II. Git and plain text first | III. Asynchronous by default | IV. Review effort matches impact | V. Tools are optional |
| ------------------------- | ---------------------------- | ---------------------------- | -------------------------------- | --------------------- |
| ✅                        | ⚠️                           | ✅                           | ✅                               | ✅                    |

II: comments and the inbox live in Paseo, not in git, as a chat does. What decides something is
written in the feature's files by the agent, so the repository alone still holds the workflow's
state.

## Risk tier

**High**: it stores new data on every session, and gives agents four tools that run without your
permission. Nothing that you already have is converted, and removing the plugin gives Paseo's own
views back.
