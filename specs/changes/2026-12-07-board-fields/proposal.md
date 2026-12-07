# The board knows apps, reminders, and blockers

## The human's words (2026-12-07)

> Since I envision Moyo as a multi-apps thing, I feel like we should split things up? We can't
> develop the _whole_ files app at once and doing it step by step will help.
>
> Propose a setup to manage developing multiple apps in the same project. Tags per app + Filters?
>
> While we're at it, could we add "reminders"? For example the custom composer I want to review in a
> week, and not be in the board in the meanwhile. And "blocker" stuff, where blocked proposals would
> drop at the bottom of their column and be grayed out?
>
> Discoveries from previous agent work should be outside of the proposals themselves, which focus on
> features and behaviour.

Minutes later they wrote "> BLOCKED UNTIL NSH 0.9.0 RELEASE" by hand at the top of a proposal: a
blocker is not always another proposal.

## What

Three new fields of a proposal's frontmatter, all set by the human, and what the board does with
each. The design below was written by the planning session, from the words above.

### 1. `app`: which app a proposal belongs to

- `app: files`, or a list when a proposal touches two: `app: [chat, files]`. The values are free: a
  project names its own apps.
- A row of chips above the columns: "All", then one chip for each app found in the board's
  proposals, each with the count of its cards that are not done. A press shows only that app's
  cards. When some cards have no app, a "No app" chip shows them.
- The choice is kept for each board on each device. It is not written in `Board.base`: the vault's
  sync would make a conflict copy each time the phone and the desktop choose differently.
- With "All" chosen, a card shows its app as a small chip. With one app chosen, the `+` of a column
  gives the new note that app.
- A card's menu sets its app, from the apps the board already has.

### 2. `remind`: a card that leaves the board until a day

- `remind: 2026-12-14`. Before that day the card is not on the board. The chips row says how many
  cards wait ("3 waiting"), and a press on it shows them in their columns, dimmed, each with its
  day.
- From that day on, the card is back at the top of its column with a bell, until the human clears
  the reminder or sets a new one. A blocked card whose reminder is due also shows at the top: the
  reminder is the human's ask to look at it.
- A card's menu: "Remind me" with tomorrow, in 3 days, in a week, in 2 weeks, in a month, and a day
  to pick, then "Clear reminder" once one is set. It must work with a finger on the phone.
- The home shows a due reminder: a project with one counts as active, and names the card.

### 3. `blocked_by`: a card that waits for something

- `blocked_by` is a list. An entry is a wikilink to another proposal, `"[[New key]]"`, or plain
  words for something outside the board, `NSH 0.9.0 release`.
- A card is blocked while a linked proposal is not `done`, or while a plain entry is still in the
  list. When its last linked proposal is done, the card is no longer blocked, with nothing to edit.
- Blocked cards are at the bottom of their column, grayed out, each saying what it waits for. They
  keep their `rank`, so a card returns to its place.
- A card's menu: "Blocked by…" opens a picker of the project's proposals that are not done, and
  takes typed words as a plain entry. "Unblock" clears the list.

### 4. Findings stay out of proposals

- A proposal that an agent writes or rewrites for the human (a postponed feature's note, a
  follow-up, a split) says what a person can do and why, and keeps the human's own words. What the
  agent found (what exists in the code, the questions still open, measures, where the earlier work
  lives) goes to a note of `projects/<repository>/research/`, which the proposal links in one line.
  Several proposals of one area may share one such note.
- This changes the "Postpone" steps of `references/projects.md`, which today end the proposal with
  what is open and where the earlier work lives, and `references/notes.md`, the proposal template,
  and the example.

## Why

Moyo's board holds about 45 open cards of what will be several apps (chat, files, the core and the
shell they share). The human cannot see one app's steps alone, a card they want to see again in a
week sits in their way until then, and nothing shows that a card waits for another one. Agents also
wrote long findings into proposals, which hid the few lines that say what to build: one postponed
note is 173 lines, and its feature's branch was deleted since, with the round it pointed to.

## Notes

- The skill reads these fields too: `references/notes.md`'s table of fields gains the three, each
  set by the human. An agent asked what is next names no card that waits for its day or that is
  blocked, and an agent asked to start one says so first and starts it if the human still asks.
- Dragging must still rank well when cards are hidden (another app, a reminder) or pushed down
  (blocked): today `placeAt` reads the column as drawn, in rank order. A rank is to be chosen
  against every card of the status, shown or not, and a renumbering must not move a hidden card past
  a shown one.
- Obsidian keeps a wikilink of the frontmatter up to date when a note is renamed, and its cache
  lists them (`frontmatterLinks`). Check that `ura vault check` reads such a link as it reads one in
  the text.
- `docs/cli.md` describes the board ("Your notes on your phone"): update it, and the changelog as
  the repository's rules say.
