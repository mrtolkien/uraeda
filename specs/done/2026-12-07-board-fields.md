---
kind: change
finished: 2026-12-07
pull-request: https://github.com/mrtolkien/uraeda/pull/132
---

# Record: The board knows tags, reminders, and blockers

> [!NOTE]
>
> The record of a merged change, not instructions to follow. Started on 2026-12-07, finished on
> 2026-12-07, in [its pull request](https://github.com/mrtolkien/uraeda/pull/132). Its full files
> are in git: `git log -- specs/changes/2026-12-07-board-fields/`.

## What and why

Moyo's board holds about 45 open cards of what will be several apps, and the human asked for "Tags
per app + Filters", for "reminders", a card that leaves the board until a day, and for "blocker"
stuff, "where blocked proposals would drop at the bottom of their column and be grayed out". A
blocker is not always another proposal: they wrote "BLOCKED UNTIL NSH 0.9.0 RELEASE" by hand at the
top of one. They also asked that "Discoveries from previous agent work should be outside of the
proposals themselves, which focus on features and behaviour", after a postponed note grew to 173
lines of findings that pointed at a deleted branch. The design of the three fields was written by a
planning session from those words, and approved with the change.

## Behaviour

- **`tags`**: a proposal takes any tags in Obsidian's own property, `tags: [chat, files]`, each read
  without its `#`. Chips above the columns choose "All", one tag, with its count of cards not done,
  or "No tag", shown while a card has none. Each device keeps its choice for each board, in the
  plugin's `data.json` under `boards`, keyed by the board's path, never in `Board.base`. A choice
  that matches nothing falls back to "All". With "All", a card shows its tags as chips; with one
  tag, the `+` of a column gives the new note that tag. "Tags…" in a card's menu adds or removes a
  tag, or a new one typed, a space written as a dash, against the note as it is when written.
- **`remind`**: `remind: 2026-12-14` hides a card until that day, a day of this device. "N waiting"
  counts the waiting cards of the chosen tag, and a press shows them, dimmed, under the due ones,
  the soonest day first; the press is not kept, and is let go when no card waits. From its day, a
  card is at the top of its column with a bell and its day, until the human clears or moves the
  reminder. "Remind me…" offers tomorrow, in 3 days, in a week, in 2 weeks, in a month (the last day
  of a shorter month), and a date input; "Clear reminder" shows once one is set. A value that is no
  real day, `2026-02-31`, is no reminder; `2026-12-1` reads as `2026-12-01`. An open board redraws
  when the day turns.
- **`blocked_by`**: a list of wikilinks to proposals and plain words. A card is blocked while a link
  points to a proposal that is not `done`, or to no note, or while plain words remain. Blocked cards
  are grey at the bottom of their column, saying "Waits for …", and keep their rank. A done card
  waits for nothing. A blocked card whose reminder is due is at the top, not grey. "Blocked by…"
  picks a proposal of the board that is not done, or takes the typed words, always offered;
  "Unblock" removes the list.
- **A column's order**: due reminders, shown waiting cards, ready cards, then blocked cards, each by
  rank (the waiting ones by day, then rank). A drop chooses a rank against every card of the column,
  hidden ones included, between the drawn cards of the dropped card's band (its group, and its day
  for a waiting card), falling back to the drawn card on a side without one. A renumbering keeps the
  column's order, so a hidden card never passes a shown one. "Move to" and "Mark done" place a card
  at the end or the top of the whole column. A column is at least as tall as the board, and taller
  with its cards.
- **The home**: a project with a due reminder, done cards' too, counts as active; its due cards come
  first with a bell and a "N reminders" pill, the status pills count the others, a card that waits
  for its day is left out, and a blocked one is dimmed.
- **The skill**: [Notes](/skills/uraeda/references/notes.md) lists the three fields, each set by the
  human. An agent asked what is next names no proposal that waits or is blocked, and one asked to
  start such a note says so first and starts it if the human still asks. A proposal an agent writes
  says what to build in the human's words, and what the agent found goes to a research note it links
  in one line. Postponing, in [Projects](/skills/uraeda/references/projects.md), writes that note as
  a **Where it stopped** section of the feature's recap.

## Design

Everything is in the Obsidian plugin, [`main.js`](/crates/vault/plugin/main.js) and
[`styles.css`](/crates/vault/plugin/styles.css), which `ura` embeds. `proposal` reads a note's
fields with `asList`, `asTags`, `asDay`, and `blockers`; `waiting` and `due` compare days as text
from `dayFrom`. `BoardView.render` builds each lane with `all`, every card of its status by rank,
and `cards`, the drawn ones, sorted by `group` and `order`. `place` maps a drop to a rank through
`band` and `rankIndex`, then `placeAt`; `moveTo` uses `placeAt` on `all` directly; both end in
`write`. The pickers are `TagModal` and `BlockerModal`, Obsidian `SuggestModal`s, and `RemindModal`,
a `Modal`. `ura vault check` already read a frontmatter wikilink as the text's, line by line:
[its test](/crates/vault/src/check.rs) now holds one. The proposal and research templates and the
example's vault, with a postponed feature, show the fields and the split of findings.

## Gotchas

- **The plugin has no automated test.** The toolchain allows no Node, and a JavaScript engine as a
  crate would be a new dependency. Every rule was checked by driving Obsidian 1.15 on a temporary
  vault on a hidden display, through the Chrome DevTools protocol (`--remote-debugging-port`), at
  1400 by 800 and in Obsidian's mobile emulation at 390 by 844. Obsidian keeps a Bases view's
  instance across a plugin reload: the window must reload to run new code.
- **A column's least width was its widest card's chips.** A flex item's automatic minimum is its
  content's, so a started card with a tag and a branch widened a phone's 330-pixel column to 411.
  Columns now have `min-width: 0`, and a card's chips wrap in a box of their own.
- **A column stretched to the board's height and no further**, so its last cards overflowed with
  nothing to scroll. Columns now align to the top with `min-height: 100%`.
- **An unquoted wikilink in YAML**, `- [[New key]]`, reaches Obsidian's cache as a list in a list;
  `asList` reads it back as the link. Writes go through `processFrontMatter`, which quotes it.

## Changes after approval

- The human replaced the planned `app` field with tags: any tags, in Obsidian's `tags` property,
  filter the board, since a project's cards sort in more ways than by app.
- A link to no note still blocks, so a merged or deleted blocker never frees a card unseen.
- A done card ignores its blockers, and its due reminder still counts on the home.
- A due reminder has a colour of its own, peach in the dark theme and rust in the light one.
- The review moved "Mark done" and "Move to" to the whole column, ordered a drop within its band,
  made "Tags…" toggle against the note as written, and wrapped a card's chips on the phone.
