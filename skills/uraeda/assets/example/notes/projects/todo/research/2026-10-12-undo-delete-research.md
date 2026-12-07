---
description: Undo a deleted task: what the first attempt found, and where it stopped
feature: 2026-10-12-undo-delete
checked: 2026-10-13
---

# Research: Undo a deleted task

Apps that undo a deletion keep the task for a few seconds before they remove it for good, rather
than restoring it afterwards. The attempt stopped when the human chose to finish recurring tasks
first, since undoing a repeating task depends on how repeats are stored.

The findings behind each question, with their sources, are in git:
`specs/2026-10-12-undo-delete/discovery-01.md` on the closed branch.

## What we learned

- **A deletion waits before it happens**: the task is hidden at once and removed after the undo bar
  closes, so undo is only a matter of showing it again.
- **A repeating task's undo must bring back its rule**, not one occurrence: that waits for
  [[recurring-dates]].

## Round 01, 2026-10-13

- **Looked at**: Todoist, Google Tasks, and Microsoft To Do on the phone.

## Where it stopped

- **Still open**: how long the bar stays, 5 or 10 seconds, and whether a second deletion closes the
  first bar or stacks.
- **Not verified**: that IndexedDB keeps a hidden task across a reload while its bar is open.
- **The earlier work**: branch `2026-10-12-undo-delete`, last commit `4be71c2` before its closing
  one. Read its round with `git show 4be71c2:specs/2026-10-12-undo-delete/clarifications-01.md`.
