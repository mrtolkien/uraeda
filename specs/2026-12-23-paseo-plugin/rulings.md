# Rulings: Paseo plugin

What the build settled that the human must see: a behaviour users will notice that
[the spec](spec.md) does not state, a departure from the spec, [the plan](plan.md), a mockup, or a
decision the human allowed, and a test removed outside the spec's list. Other choices are explained
in the bodies of the commits that make them. None binds future work: those are decisions.

## R1: On a phone, a field and a waiting card open in a sheet

- **Decision**: a comment and an answer are written in a sheet above the keyboard, with the words
  they are about on top, not under the paragraph as the pictures showed. What waits at the end of
  the chat opens in a sheet too, and is read from its title. In the inbox, already a sheet, both
  stay in their place.
- **Rationale**: in Paseo's own app, the keyboard covers a field of the overview and moves the chat
  away from one of its own. The chat keeps its end on screen, so a long question opened there showed
  its last answer first.
- **Where**: task 1, `paseo/client/sheet.tsx`.

## R2: On a phone, a long press on a row settles or archives its session

- **Decision**: with a pointer, a row shows its "Settle" button, and "..." that holds "Archive". By
  touch, a long press on the row opens both under it.
- **Rationale**: a phone has no pointer to show a button with, and a row full of facts has no place
  for one that is easy to press by mistake.
- **Where**: task 5, `paseo/client/row.tsx`.

## R3: The time on a row counts from the session's last turn

- **Decision**: a row says how long ago its last turn ended, or how long the turn that runs has been
  running.
- **Rationale**: Paseo's own time moves with every write of the plugin, so opening a session made
  its row say "now".
- **Where**: task 5, `paseo/client/state.ts`.
