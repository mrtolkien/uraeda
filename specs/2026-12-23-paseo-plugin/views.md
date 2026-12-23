---
status: awaiting-human
---

# Views: Paseo plugin

> [!IMPORTANT]
>
> Views to look at again, about 10 minutes: they hold your first pass of comments.
>
> - **The inbox** holds each session's questions and messages, apart from the chat, and lights up
>   until you read them.
> - **A question in the app** has the context, an example, and what speaks for and against each
>   answer.
> - **The overview** of a session: its inbox, then where the work stands.
> - **The theme** is open between two: I would keep Catppuccin Mocha over Rosé Pine.
> - **Permissions**: in Paseo's mode that asks before each tool, these tools ask too. I would let
>   them through, since they only write to the inbox and the overview.
> - **Not seen yet**: a real iPhone, a notification on its screen, an agent taking back a question
>   it no longer needs, and any agent but Claude calling the tools.

These views show the first of the three features, comments and the sidebar, for someone who follows
many sessions on a Mac and steers from a phone. They come from the [proposal](proposal.md), the
[discovery](discovery-01.md), and your [answers](clarifications-01.md).

The pictures are the real plugin in a real Paseo, with made-up sessions. To use it in your own
Paseo, run this from the feature's worktree, then pick "Uraeda" in Settings > Sidebar, and "Uraeda
Mocha" in Settings > Appearance:

```sh
paseo plugin install "$PWD/specs/2026-12-23-paseo-plugin/mockups/plugin"
```

## Views

### The overview

![Three columns: the sidebar, a running session's chat, and its overview with the inbox and the stages](mockups/overview.png)

Look first at the right side: what the session is, its bar, its inbox, then the stages with the time
each took, and the tasks of the one that runs. "Task 5 of 9", above the message box, opens it beside
the chat or as a tab.

The agent writes the title, the stages, and the tasks itself, with `set_title_and_progress`. A
session that gave none shows its inbox alone.

### The inbox

![The inbox open above the message box, with one message not read yet and an answered question](mockups/inbox.png)

Look first at the pill: green while a message is not read, orange while a question waits, and grey
otherwise. What is new comes first. The agent puts something there with `send_user_message` or
`ask_user_question`, during its turn, and goes on working. What it writes between its commands stays
in the chat as before.

![A finished session: the last reply, then the question and the message that still wait under it](mockups/turn-over.png)

Paseo folds a finished turn down to its last reply, cards included. So what you did not answer or
read then stands under that reply, one line each, and opens in place.

### A question

![A question with its context, a table on real tasks, and three answers with their pros and cons](mockups/question.png)

Look first at the order: what exists, an example, why it matters, then the answers. You press one,
add words if you want, and send, or answer in your own words alone. The card is the same in the
chat, the inbox, and the overview. The answer joins the running turn.

### The sidebar

The overview's picture shows it: sessions under their project, and in a project, what needs you
first, then stopped, ready, working, and nothing new.

- **The line at the top** counts each state, and a press opens the next session of that state.
- **The glow** stays, and breathes slowly, until you open the session. Nothing else moves: a session
  that works is still.
- **The open session keeps its place** until you leave it, so no row slides away under your pointer.
- **The archive** is folded at the end of the list. A press on a session opens Paseo's own page,
  with "Unarchive".

![The end of the sidebar, with the archive open on three sessions](mockups/archived.png)

### Comments

![A comment being written under a paragraph of a reply](mockups/comment-open.png)

![The comments once sent: each stays under its paragraph, and the message quotes each passage](mockups/comments-sent.png)

They work as in the first draft, in the new theme.

### The theme

- **A, Catppuccin, the one I would keep**: Mocha in the dark, as in every picture above, and Latte
  in the light. It has a true orange, green, blue, and red, so each state has its own colour.

  ![The light theme, Catppuccin Latte](mockups/theme-light.png)

- **B, Rosé Pine.** It is softer, but it has no green: "ready" and "working" are two blues, hard to
  tell apart in the list.

  ![The dark theme, Rosé Pine](mockups/theme-rose-pine.png)

The status colours follow the theme you pick, and are Catppuccin's on any theme that is not one of
these.

### The phone

The same views, at 390 points wide.

![The sidebar on the phone](mockups/phone-sidebar.png)

![A question in the inbox on the phone](mockups/phone-question.png)

![The overview on the phone](mockups/phone-overview.png)

![A comment written on the phone](mockups/phone-comment.png)

## Persona walk

A developer with nine sessions in three projects walked every view again: on a wide screen, with the
sidebar at its widest and its narrowest, then at a phone's width, in the four themes. A real agent
was given work with a decision in it: it asked, went on, and built the answer it got. The walk
fixed:

- a question and a message were gone from the chat once the turn ended, in Paseo's fold;
- the light of the glow jumped at each breath instead of coming back slowly;
- the light of the pill was cut square, and spilled on the pill beside it;
- a session lost its highlight and its place in the list while its overview was in front;
- code in a question's title and answers was drawn as plain words;
- an answered question stood above a message not read yet;
- a session that stopped with an error was not counted in the line at the top of the sidebar;
- the glow hid the first letters of a title in the light theme.
