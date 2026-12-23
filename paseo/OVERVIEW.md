# Uraeda

Uraeda adds what you need to follow many long sessions: comments inside a reply, an inbox to read
and answer during a turn, a sidebar that says what each session needs, and an overview of where a
feature stands.

## How it works

Each agent gets four tools, with a few lines on when to use them. With them it says what the session
is for and where it stands, sends a message, asks a question without stopping its turn, and closes
one. They write only what these views show, and run without a permission prompt. The plugin also
records the subagents of a session, and draws the replies in place of Paseo's own.

## Setup

1. Pick the sidebar in Settings > Sidebar, under View: Uraeda.
2. Optional: pick Uraeda Mocha or Uraeda Latte in Settings > Appearance.

It needs Paseo 0.22.3 or later, and no account. It was tried on macOS, with Claude Code. An agent
that does not call the tools shows its title and its state alone.

## What it does

- The sidebar groups sessions by project, with what needs you first. Settle a session with ⇧⌘S.
- A comment on a paragraph, or on selected words with ⇧⌘L, leaves with your next message.
- The inbox holds messages and questions, with a notification for each.
- The overview shows a feature step by step, with its files, pictures, and subagents. Features come
  from a [Uraeda](https://github.com/mrtolkien/uraeda) `specs/` folder, or from what the agent says.
- Mermaid blocks are drawn as diagrams.
- A script can show its progress with the command in `URAEDA_PROGRESS`.

## Data and permissions

The plugin keeps its data on Paseo's sessions, on your machine. It sends nothing to any service of
its own. It reads files of the session's folder, the folder of a report that an agent names, and the
end of Claude Code's own logs, for when a subagent ended. When the pointer rests on the link of a
GitHub pull request, it reads its title with the `gh` command, if you have it.

## Limits

- Another plugin that redraws replies can hide the comments.
- In Paseo's app on a phone, a video of a report shows its name alone.
- It was not tried on Linux or Windows yet.
