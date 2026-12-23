---
discovery: high
---

# Make this a paseo plugin

## What

A Paseo plugin that brings Uraeda into the app where my agents run:

- **Comment in the middle of a message.** I comment under any paragraph of a reply, andlthe comment
  stays there. One button sends them all, and the agent sees which passage each one is about. Kinda
  like commenting specs today in uraeda.
- **Interactive components view.** An agent opens the components it changed in a paseo tab. I use
  them, comment on them, and my comments go back to that session.
- **Proposals in the app.** I create, edit, rank and start proposals from a board, instead of
  Obsidian.
- **Progress at a glance.** Each session shows what it is for, what it is doing now (task # if
  building), and whether it is working, needs me, or is ready.
  - This is a custom paseo sidebar, inspired by tug (https://kocienda.com/tug/). We can use their
    visual language.

## Why

I want an orchestrator that fits my workflow, not the other way around. Today:

- Clankers replies are long, and I scroll between the text and the message box to answer them very
  often.
- The gallery is outside the session, laggy, and bad at animations, so I stopped using it.
- Long sessions are hard to follow.

The chat should hold the important technical information. Anything about how the app looks or
behaves should be a real view.

## Notes

- Build on Paseo. Building a whole orchestrator from scratch was too much to manage.
- The Mac comes first. The phone is there for quick proposals capture and basic steering.
- Components must run smoothly, animations included. Native is best, streamed is fine. The current
  web gallery is not enough.
- Proposals stay the same Markdown files, so Obsidian keeps working.
- Inspiration: Tug, for both its UI and its workflow. I think Tug is very good but it's too closed
  down for my usage. We can take inspiration from it to improve uraeda itself.
- Later: a map of what blocks what, comment threads, and a feed of all sessions. While developing
  the core features of the plugin you can suggest to break it down into future sessions so it stays
  manageable.
