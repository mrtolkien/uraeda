# Rulings: The board knows apps, reminders, and blockers

What the build settled that the human must see: a behaviour users will notice that
[the proposal](proposal.md) does not state, and how its tests were chosen. Other choices are
explained in the bodies of the commits that make them. None binds future work: those are decisions.

## R1: The board's rules are checked in Obsidian, not by a test of their own

- **Decision**: the plugin's new rules (ranks among hidden cards, when a card waits or is blocked)
  get no automated test. They were checked by driving the real plugin in Obsidian 1.15 on a
  temporary vault, on a hidden display, at a desk's width and a phone's. The one rule in Rust,
  `ura vault check` reading a wikilink of the frontmatter, joined its existing test.
- **Rationale**: the plugin is plain JavaScript, and the [toolchain](../../decisions/toolchain.md)
  allows no Node, so no test can run it today. A JavaScript engine as a crate for the tests would be
  a new dependency, which a change asks about rather than adds. The
  [testing decision](../../decisions/testing.md) covers pure logic with many cases, so a test of
  `rankIndex` and `placeAt` is worth having once something can run it. That is a choice for the pull
  request's "Look at".
- **Where**: [`main.js`](/crates/vault/plugin/main.js), and
  [`check.rs`](/crates/vault/src/check.rs)'s test.

## R2: A link to no note still blocks

- **Decision**: an entry of `blocked_by` that links a note that does not exist still blocks its
  card, and the card says the link's name.
- **Rationale**: merging two cards trashes one, and Obsidian updates a link on a rename but not on a
  deletion. A card freed by a deleted blocker would move up without the human seeing why. "Unblock"
  frees it in a tap.
- **Where**: `blockers` in [`main.js`](/crates/vault/plugin/main.js).

## R3: Where the waiting cards show, and what the chips count

- **Decision**: a press on "N waiting" shows the waiting cards below the due ones at the top of
  their columns, dimmed, the soonest day first, and a drag orders only the cards of the same day.
  The press is not kept: the board opens with them hidden, and it is let go when no card waits. An
  app's chip counts its cards that are not done, the waiting and blocked ones included, and "N
  waiting" counts those of the chosen app.
- **Rationale**: the top is where a waiting card comes back on its day. The proposal asks the app's
  count to be "its cards that are not done".
- **Where**: `group`, `order`, and `renderFilters` in [`main.js`](/crates/vault/plugin/main.js).

## R4: The home's reminders and blockers

- **Decision**: the home lists a due reminder first, with a bell and a "1 reminder" pill, done
  cards' too, and the status pills count the other cards. It leaves out a card that waits for its
  day, and dims a blocked one.
- **Rationale**: the proposal says a due reminder makes a project active and names its card. A card
  hidden from the board until its day is hidden from the home too.
- **Where**: `HomeView.projects` in [`main.js`](/crates/vault/plugin/main.js).

## R5: A due reminder has a colour of its own

- **Decision**: a due reminder's bell, chip, and pill are peach in the dark theme and rust in the
  light one, a colour no column uses.
- **Rationale**: the green of "Now" would read as a column's colour, not as a call to look.
- **Where**: `--u-due` in [`styles.css`](/crates/vault/plugin/styles.css).

## R6: A done card waits for nothing, and a card lands within its own group

- **Decision**: a done card's `blocked_by` is ignored: it is never grey or at the bottom of Done,
  though "Unblock" still clears the list. Its reminder still works, as a follow-up. A card dragged
  among cards of another group, a blocked card among ready ones, lands at the edge of its own group
  nearest the drop. "Move to" and "Mark done" place a card at the end or the top of the whole
  column, hidden cards included.
- **Rationale**: the column's order is due, then waiting, then ready, then blocked, so a rank chosen
  against another group's cards would not show where it was dropped. A card marked done while one
  app is shown must still be the latest done with every app shown.
- **Where**: `proposal`, `band`, `place`, and `moveTo` in [`main.js`](/crates/vault/plugin/main.js).
