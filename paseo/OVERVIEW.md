# Uraeda

Uraeda adds what you need to follow many long sessions: comments inside a reply, an inbox to read
and answer during a turn, a list of the choices an agent made without asking you, a sidebar that
says what each session needs, and an overview of where a feature stands.

## How it works

Each agent gets five tools, with a few lines on when to use them. With them it says what the session
is for and where it stands, sends a message, asks a question without stopping its turn, closes one,
and records a choice that it made for you. It is also told how to write its last reply, so that the
chat can draw it. They write only what these views show, and run without a permission prompt. The
plugin also records the subagents of a session, and draws the replies in place of Paseo's own.

## Setup

1. Pick the sidebar in Settings > Sidebar, under View: Uraeda.
2. Optional: pick a theme in Settings > Appearance. Uraeda Mocha, Sakura, Neon, and Ember are dark,
   and Uraeda Latte and Riso are light.

It needs Paseo 0.22.3 or later, and no account. It was tried on macOS, with Claude Code. An agent
that does not call the tools shows its title and its state alone.

## What it does

- The sidebar groups sessions by project, with what needs you first, and those that work at the
  bottom. One that waits for its own build or tests is at work, and one that left a preview up for
  you is ready. Drag a project by its name to move it. Settle a session with ⌘S.
- A session that you write and do not send yet has its own row, with its words, project, and model.
  ⌘N starts one.
- A session's row and its overview show the pull request of its branch, until it is merged or
  closed, with a red icon for a failed check or a conflict.
- Double-click a session to open its overview.
- A project has a page, to set its icon and pull its main branch.
- ⌘U opens the first unread session, and Ctrl+Tab the next one of the sidebar.
- ⌘1 to ⌘9 open the 1st to 9th session of the sidebar, and the rows show their number while you hold
  ⌘.
- A session with a reply that you have not read opens at the first line of that reply, not at its
  end.
- A picture that you paste is named in your message, as `[Image 1]`.
- Every picture that you open, in a chat, the overview, or a tab, is ready for notes: click a place,
  or drag a box, and write. The list of notes stands on the right, and the picture goes in your
  message with the x and y of each.
- From a picture of a chat, a report, or a step, the arrows go to the others, and your notes stay on
  each. The overview has the chat's pictures in one line.
- Click a paragraph of a reply, or drag over a few words, to comment on it. The comment waits in the
  message box with the words it is about, and leaves with your next message.
- The inbox holds messages and questions, with a notification for each. A message stays new until
  you mark it as read.
- A last reply is drawn where the agent wrote it: questions with their answers and pictures,
  commands with a button, numbers as bars, words that changed, and what is missing or not tested.
- Press an answer, and it waits in the message box. Press it again to take it out. "Send 2 answers"
  sends them all in one message.
- The pictures that an agent read stand small at the end of the chat once its turn is over, not
  behind Paseo's folded line.
- "Decided for you" lists the choices that the agent made without asking, with why, and what else
  was possible. Comment on one as on a paragraph. It sends no notification.
- Paseo asks you again before it archives a workspace with a question that you did not answer, or a
  message that you did not read, and says which.
- The overview shows a feature step by step, with its files, pictures, and subagents. Features come
  from a [Uraeda](https://github.com/mrtolkien/uraeda) `specs/` folder, or from what the agent says.
- A workflow of Claude Code says how far it is, among the subagents of the overview: its phase, how
  many of the agents that it started are done, which failed, and a bar with a cell for each. Once
  over, it keeps their number.
- Press a workflow to open its agents by phase, each with its state, its time, and what it does now
  or why it failed. Press one to read what it was asked, the steps it took, and its answer, while it
  runs and after.
- Mermaid blocks are drawn as diagrams.
- Six themes put a wallpaper behind the whole window, and draw Paseo in panes of glass over it. A
  picture of yours can take its place.
- A session starts with the `AGENTS.local.md` of its repository, in a worktree too.
- A script can show its progress with the command in `URAEDA_PROGRESS`.

## Data and permissions

The plugin keeps its data on Paseo's sessions, on your machine, and your unsent sessions in the app.
It sends nothing to any service of its own. It reads files of the session's folder, the
`AGENTS.local.md` of its main checkout, the folder of a report that an agent names, and the end of
Claude Code's own logs, for when a subagent ended. Of a workflow, it reads the journal and the
record that Claude Code writes, for its phases and how many agents are done, failed, or at work.
When you open a workflow's tab, it also reads the logs of that workflow's agents: what each was
asked, the steps it took, what they gave back, and its answer. It shows them to you, reads them
again while an agent works and you look, and saves none of them: in memory alone it keeps each
agent's last step or why it failed, and its times. It reads this only for a workflow that the
session itself started, and follows no link to another file. It shows a picture outside the
feature's folder only when the chat holds it: you attached it, a tool showed it, or the agent read,
wrote, or named it. It runs `git` to find the session's branch and, when the pointer rests on the
link of a GitHub pull request, `gh` to read its title, if you have it. The pull request on a row and
an overview is what Paseo already knows about the workspace: Paseo asks GitHub for it with your
`gh`, and the plugin makes no request of its own.

It writes one folder in the system's temporary folder, which only your account can open: the command
for scripts, and what they said. The permission to run its five tools is saved with each session
that starts while it is installed.

## Limits

- Paseo limits how many notifications a plugin sends. What it holds back is still in the inbox.
- Unsent sessions stay on the device where you write them, and Paseo's app on a phone has none.
- Another plugin that redraws replies can hide the comments.
- In Paseo's app on a phone, a video of a report shows its name alone.
- In Paseo's app on a phone, a chat opens at its end, unread or not.
- In Paseo's app on a phone, a theme is its colours alone: the wallpaper, the glass, and the letters
  need a page, on a computer or in a browser.
- It was not tried on Linux or Windows yet.
