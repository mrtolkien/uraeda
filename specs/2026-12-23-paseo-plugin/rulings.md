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

## R4: What you do on two devices at the same moment is all kept

- **Decision**: a comment written on the Mac while another is written on the phone, or a session
  settled while a message is read, no longer erase each other. Only two changes of the same comment
  or answer do, and the last one stays. The spec said that the last write wins for all of them.
- **Rationale**: the review showed that a phone that wakes up could bring back old comments, and
  drop an answer given meanwhile on the Mac.
- **Where**: the final review, `paseo/shared/acts.ts`.

## R5: Each text of an agent has a limit

- **Decision**: a line such as a title or a step has 300 letters at most, and a message or a
  question's context 30,000. An agent that writes more is told, and shortens it. A script's words
  are cut.
- **Rationale**: every device reads all of a session's words at each change, so one very long text
  would slow down all of them.
- **Where**: the final review, `paseo/shared/progress.ts` and `paseo/shared/inbox.ts`.

## R6: Comments sent with no typed words stand under the reply before them

- **Decision**: after a restart of the app, comments that you sent alone are quoted under the reply
  that came before, on the right as your own message. With typed words, they are under the message.
  A message that waits behind a turn takes its comments along when it goes.
- **Rationale**: Paseo leaves a message with no typed words out of the chat, and folded the reply
  before it.
- **Where**: the final review, `paseo/server/sent.ts` and `paseo/client/sent.tsx`.

A queued message that you take back to edit has its comments as Paseo's own attachments. The agent
gets them when you send it, and the chat shows them under their paragraph alone.
