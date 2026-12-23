---
status: auto-approved
spec-revision: 2
---

# Plan: Paseo plugin

**Goal:** the prototype of the views becomes a tested plugin in `paseo/`, that Paseo installs and
updates from the default branch.

**Architecture:** the prototype moves, and is cleaned in place. `shared/` holds one definition per
kind of stored data, and every pure rule: what a message with comments looks like, what an inbox
keeps, the state of a session, the steps of a feature. `server/store.ts` is the only writer of what
is stored, one change at a time per session. What the human does is an act of `shared/acts.ts`:
`client/kept.ts` draws it at once and sends it until the server has it. The views hold the look
alone. See the [spec's architecture](spec.md#architecture).

**Spec:** [spec.md](spec.md), with the comments of [spec-review.md](spec-review.md).

## Review focus

1. **Two tools called at the same time** both land: the prototype's inbox tools read and write
   outside the queue, so one message could erase another. Task 3.
2. **A report's folder named wrongly**, like `/` or the home folder, does not make Paseo walk the
   disk: this Mac has network disks mounted. The walk stops after 500 entries and four levels, and
   never enters `node_modules` or `.git`. Task 6.
3. **An entry that cannot be read** in a stored list drops that entry, not the whole list. Task 3.
4. **A half-written comment** never leaves with a message, and an old device's write does not bring
   back a comment that was sent. Task 4.
5. **Paseo without the plugin's server**, stopped or reloading: a view shows what is stored, and no
   error reaches the chat. Final review.

## Global constraints

- "The plugin for Paseo and `ura` share nothing: neither calls the other, nor reads its code or its
  data." ([stack](../decisions/stack.md)) The sample sessions neither.
- The plugin imports only `@getpaseo/plugin*`, `react`, `react-native`, `@tanstack/react-query`, and
  `zod`. DOM code is in `client/web.ts` alone, behind `Platform.OS === "web"`, and no HTML tag is
  drawn. The library of diagrams is a file of the folder. (Paseo's reference;
  [distribution](../decisions/distribution.md))
- "Only the checks of the plugin for Paseo, in `paseo/`, need Node", and "a task on `ura` installs
  none of them". ([toolchain](../decisions/toolchain.md))
- Functions stay within 100 lines, 7 parameters, and 4 levels, with no marker.
  ([code quality](../decisions/code-quality.md))
- Tests for what is stored, sent, or computed, and none for the look.
  ([testing](../decisions/testing.md))
- **The views are a first version.** "It's more that I want to iterate after once the core is done.
  Don't be too strict in your language." No test, decision, or comment in the code fixes a size, a
  colour, or a place, and no text of this feature calls the views final.
- The human's own Paseo is never touched: every run is on a home folder apart. The emulators of
  other projects are in use: this feature makes its own, in a temporary folder.

## Code read

- Paseo's contract: `public-docs/reference/plugins.md` in its repository, at v0.22.3, and the
  `paseo-plugin` skill.
- A Git source is copied and compiled by Paseo, and never runs npm: only an npm source does
  (`packages/server/src/server/plugins/managed-source/`). So `paseo/package.json` may list the
  packages of the checks.
- `crates/xtask/tests/toolchain.rs` checks that `ready` runs every check, that a recipe that runs
  tests goes through `scripts/isolated.sh`, and that no test is retried.
- Ten functions of the prototype pass 100 lines: `Overview`, `CommentChips`, `Part`, `Archived`,
  `contribute`, `Option`, `DiagramPanel`, `InboxPart`, `Row`, `TallStep`.

## Constitution check

II, as the spec says. The human added: "Honestly we might remove that from the constitution." Only
they amend it, and "might" is not yet a decision: the pull request asks it, with the wording that
would go.

## Complexity tracking

| Abstraction or exception                              | Why it is needed                                           | Simpler alternative rejected because                                      |
| ----------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------- |
| acts, sent by `client/kept.ts` and made by the server | two devices, and quick acts on one, change the same lists  | each device writes the whole list: the last one erased what the other did |
| `paseo/samples/`, a second plugin                     | every view needs sessions in a known state to be looked at | real agents: slow, paid, and never twice the same                         |

## Review comments

- **The views are not fully approved** (C1, C2): the constraint above, a line in the views' guide
  that calls them a first version (Task 8), and the pull request's words. After the merge, the human
  iterates on them with the sample sessions (Task 7).
- **The principle that might go** (C3, C4): asked in the pull request, with nothing changed here.

## Test map

The tests run on Node's own test runner, which reads TypeScript: `node --test` in `paseo/`, through
`just paseo`. They call the shared rules, and the server's functions on a fake of Paseo's client,
the one boundary that is not ours: it keeps metadata in memory. Files are real, in a temporary
folder.

| Spec                                                  | Task     | Test                                                                |
| ----------------------------------------------------- | -------- | ------------------------------------------------------------------- |
| US1 1, 2                                              | 8        | none: an install and an update in a test Paseo, by hand             |
| US2 1, 3; SC-001                                      | 4        | `comment.test.ts`, the message, and its reading back                |
| US2 2; edges: closed while writing, two devices       | 4        | `kept.test.ts`, what is kept, by one device and by two              |
| US2 more 2; edge: the send fails                      | 4        | `leaving.test.ts`, a send, a cross, and a message that comes back   |
| US3 1, 2, 3; SC-005                                   | 3        | `state.test.ts`, the state, the glow, and the order                 |
| US4 1, 2, 3; edge: more than 100                      | 3        | `inbox.test.ts`, what the inbox keeps, and what waits               |
| US5 1, 2; more 1; edge: a step missing from its list  | 3        | `progress.test.ts`, `steps.test.ts`                                 |
| US5 3; the recorder                                   | 6        | `subagents.test.ts`, on the events and a log as Claude writes them  |
| US6 1; more 1; edge: the command is missing or fails  | 6        | `script.test.ts`, the real command, run by a shell                  |
| US6 2                                                 | 6        | `report.test.ts`, a real folder                                     |
| US7 1                                                 | 1        | none: the human's phone gets it; the send is seen in the test Paseo |
| US9 1, 3; more 1, 2, 3; edge: a question not answered | 5        | `settled.test.ts`, the mark, what ends it, and who may set it       |
| US9 2; more 4; edges: a project, a command, a file    | 5        | none: used by hand, on the web and on Paseo's own app               |
| US7 2; US8; the look                                  | 1, final | none: used by hand at each width, on the web and on Paseo's own app |
| SC-002, SC-003                                        | final    | measured once on the sample sessions                                |
| SC-004                                                | none     | the next real release, which is the human's                         |

---

## Task 1: The plugin runs in Paseo's own app on a phone

**Files:**

- Create: `paseo/`, by `git mv` of `mockups/plugin/`; `paseo/samples/`, by `git mv` of
  `mockups/stage/`; `paseo/server/pele/pele.js` and its `LICENSE`, version 1.13.0
- Modify: `spec.md`, `views.md` (links); what the phone shows broken

**Interfaces:**

- Produces: `paseo/` as an installable plugin with no npm package, and `paseo/samples/` as a second
  one, `uraeda-samples`

- [x] **Split first: move the prototype**

Move both folders, vendor Pele, drop the npm package, repair the links. The plugin reaches `running`
in the test Paseo from its new place. Its own commit:
`refactor(paseo-plugin): move the prototype to paseo/`.

- [x] **Use it: Paseo's own app on Android**

An emulator made for this in a temporary folder, with Paseo's released app for v0.22.3, joined to
the test Paseo and its sample sessions. Open the sidebar, a chat with comments, the inbox, a
question, each kind of overview, a diagram, and the archive. Write a comment, send it, change it
under its paragraph, answer a question, and turn the app off while a field is open.

- [x] **Implement**

Fix what fails there. A view that cannot work in the app keeps Paseo's own in its place, with a
ruling.

- [x] **Validate and commit**

- Run: the type check, and the acts above again, in the app and in a browser
- Commit: `feat(paseo-plugin): the views on Paseo's own phone app`

## Task 2: The checks of the plugin

**Files:**

- Create: `paseo/package.json`, `paseo/package-lock.json`, `paseo/tsconfig.json`,
  `paseo/.oxlintrc.json`
- Modify: `justfile` (`paseo`, `ready`), `flake.nix` (Node, oxlint), `.oxfmtrc.json` (the vendored
  file), `.gitignore`

**Interfaces:**

- Consumes: `paseo/` of task 1
- Produces: `just paseo`, which installs the lock file's packages when they changed, checks types
  and limits, and runs `paseo/tests/*.test.ts`

- [x] **Split first: the ten long functions**

Each by what it draws, with nothing changed on screen. Its own commit:
`refactor(paseo-plugin): split the long views`.

- [x] **Implement**

Types as strict as the prototype's check. The linter holds the three limits, unused code, and two
boundaries, each with its fix in its message: no DOM outside `client/web.ts`, no import that Paseo
refuses. `ready` runs `just paseo`. Imports name their file with its ending, so Node runs them as
they are.

- [x] **Validate and commit**

- Run: `just paseo`, `cargo nextest run -p uraeda-xtask`; break each limit and boundary once, and
  see it fail
- Commit: `feat(paseo-plugin): types, limits, and tests of the plugin`

## Task 3: What is stored, and the rules on it

**Risky:** the format of stored data, and one state rule that every view shares.

**Files:**

- Modify: `paseo/shared/`, `paseo/server/store.ts`, `paseo/server/inbox.ts`,
  `paseo/server/progress.ts`, `paseo/client/state.ts`, `paseo/client/steps.ts`
- Test: `paseo/tests/inbox.test.ts`, `progress.test.ts`, `state.test.ts`, `steps.test.ts`

**Interfaces:**

- Consumes: `just paseo`
- Produces: in `shared/`: one schema and one reader per key of the [data model](data-model.md), each
  reader dropping the entries that it cannot read; `withItem(items, waiting, item)` and `withNews`
  as pure rules; `stateOf`, `unchecked`, `linesOf`, and `stepsOf` with no hook. In
  `server/store.ts`: `changeInbox(paseo, agentId, next)` beside `changeProgress` and
  `changeSubagents`, all in one queue per session

- [x] **Tests**

- `two messages sent at once are both kept`: two tool calls started together. Catches a write
  outside the queue.
- `the oldest go after 100, a question that waits never does`: a question, then 120 messages, gives
  the question and the last 100. Then answered, the next message drops it. Catches a plain slice.
- `an entry that cannot be read leaves the others`. Catches parsing the list as a whole.
- `the state of a session`: a table: a permission, an error, an open question in a turn, a new
  message in a turn, a turn, a background command, a finished turn, nothing. Catches a changed
  order.
- `a session glows until it is opened`, then a later question glows again.
- `parts keep their place and their times`: working, failed, working again, done. Catches a time
  counted from the first try.
- `a step missing from the list goes after the current one`, and the same name in other capitals is
  the same step.
- `a feature that goes on in a new session keeps its steps`, but not the first message.
- `a file goes to the step that writes it`, and to the last one before when that step is not named.

- [x] **Implement**, then **validate and commit**

- Run: `just paseo`; take the queue away once, and see the first test fail
- Commit: `feat(paseo-plugin): one definition of what a session stores`

## Task 4: What is half-written is kept

**Risky:** new stored data, written by several devices.

**Files:**

- Create: `paseo/client/kept.ts`
- Modify: `paseo/shared/comment.ts`, `paseo/shared/inbox.ts`, `paseo/client/comments.ts`,
  `paseo/client/inbox.ts`, `paseo/client/reply.tsx`, `paseo/client/chips.tsx`,
  `paseo/client/question.tsx`
- Test: `paseo/tests/comment.test.ts`, `kept.test.ts`

**Interfaces:**

- Consumes: the readers of task 3
- Produces: `messageOf(typed, comments)` and `readMessage(text)` in `shared/comment.ts`;
  `open?: string` and `changes?: string` on a comment, `drafts` in `uraeda.read`;
  `change(paseo, agentId, key, next)` in `client/kept.ts`

- [x] **Tests**

- `a message quotes each passage above its comment, and is read back the same`: a passage of two
  lines, a comment that starts with `>`, and one that holds `## Comment 2`. Catches a reading that
  splits on the human's own words.
- `an open comment is kept, has no pill, and is not sent`.
- `a send that fails gives the comments back`, with their words.
- `two quick acts on one session are both kept`: read a message, and archive another. Catches two
  reads before the first write.
- `an answer picked and not sent is there again`, and gone once sent.

- [x] **Implement**

The words are stored half a second after the last key, and at once when the field closes or the
paragraph leaves the screen. A field never loses what is typed to an older value that comes back
from the host.

- [x] **Use it**

Write half a comment and half an answer, reload Paseo, then open the session on the phone's
emulator: both are there. Finish one on the phone, and send from the computer.

- [x] **Validate and commit**

- Run: `just paseo`
- Commit: `feat(paseo-plugin): keep a comment and an answer while they are written`

## Task 5: Settle a session

The human's words, on 2026-12-23: "I want something lighter, smoother", "and also I need a keyboard
shortcut for it". "The top of sidebar is _ONLY IMPORTANT INFORMATION_", and settled sessions are "a
folded category at the bottom of the sidebar, above the usage".

**Risky:** a session that is hidden, and must never stay hidden when something happens in it.

**Files:**

- Create: `paseo/shared/settled.ts`, `paseo/shared/turn.ts`, `paseo/server/turn.ts`,
  `paseo/client/settle.ts`, `paseo/client/settled.tsx`, and the row and the lines of the sidebar
- Modify: `paseo/shared/inbox.ts`, `paseo/client/sidebar.tsx`, `paseo/client/archived.tsx`,
  `paseo/index.client.tsx`, `paseo/index.server.ts`, `paseo/samples/`
- Test: `paseo/tests/settled.test.ts`

**Interfaces:**

- Consumes: `change` of `client/kept.ts`
- Produces: `isSettled(agent)` and `settledAt(metadata)` in `shared/settled.ts`;
  `recordTurns(server)`; `settle(paseo, agents)`, one act for the button and the shortcut, which
  settles, or takes back; the action `settle` on `Mod+Shift+S`

- [x] **Tests**

- `a turn brings a settled session back, and it stays back once the turn ends`, for a turn that is
  completed, that failed, and that asked a question. Catches a rule on the status alone, which hides
  the result.
- `what the plugin writes does not bring it back`: read a message, open the session, a new title.
  Catches a rule on Paseo's `lastActivityAt`, which moves on every write.
- `the clock of the device does not matter`: a device one hour ahead, and one behind.
- `settled again after it came back` hides it again.
- `a turn that starts while it is being settled brings it back when it ends`.
- `a session whose turn runs is not settled`, and one with a command left running is.

- [x] **Implement**

The shortcut's context is the workspace, since Paseo names no agent on a file or a terminal. It
takes the agent of the tab in front, or else every session of the workspace, the rows that the
sidebar shows as open. The row slides out before the mark is written.

- [x] **Use it**: by the button, the shortcut on the chat, on the overview, and on a file, and from
      a second window. Then with a sample session that starts a turn, asks, and fails. On a desk, at
      a phone's width, and in the emulator.

- [x] **Validate and commit**

- Run: `just paseo`; take the server's part away once, and see the first test fail
- Commit: `feat(paseo-plugin): settle a session`

## Task 6: The recorder, the script's command, and a report

**Risky:** it runs in Paseo's process and reads files that it is told of.

**Files:**

- Modify: `paseo/server/subagents.ts`, `paseo/server/script.ts`, `paseo/server/report.ts`,
  `paseo/server/files.ts`, `paseo/server/feature.ts`
- Create: `paseo/server/walk.ts`
- Test: `paseo/tests/subagents.test.ts`, `script.test.ts`, `report.test.ts`

**Interfaces:**

- Produces: `filesIn(folder)`, the files of a folder within its bounds, used by the report and by
  the feature's folder

- [x] **Tests**

- `a script's words reach the parts`: the real command run by `sh`, with a tab and a line break in
  its words, and a state in its own words, `ok`.
- `the command never stops a script`: no session, no folder, a folder that cannot be written: it
  prints nothing, and gives 0.
- `a subagent's end`: one that answers, one that fails, one in the background whose log then ends,
  and one whose log ends on a tool call, which still runs.
- `a report's words, facts, pictures, and timeline`, from a folder.
- `a folder too large is read up to its bound`, and a link out of it is not followed.
- `only a picture that the overview lists can be read`: `../../` is refused.
- `a branch finds its folder`: a feature, `change/<slug>`, and neither, in real git repositories.

- [x] **Implement**, then **validate and commit**

- Run: `just paseo`; take the bound and the check of the path away once, and see their tests fail
- Commit: `feat(paseo-plugin): bounds and tests for what the server reads`

## Task 7: The sample sessions

**Files:**

- Create: `scripts/paseo-sandbox.sh`
- Modify: `paseo/samples/`, `justfile` (`paseo-sandbox`), `.gitignore`

**Interfaces:**

- Produces: `just paseo-sandbox`, a Paseo apart from the human's, with the plugin and 20 sessions in
  every state, its address printed, built again at each start; Ctrl+C stops it

- [x] **Implement**

Its home folder is in `.sandbox-paseo/`. It never reads the human's Paseo, sets no plugin there, and
takes a port of its own, 4430, or a free one with `--port 0`. It says what to install when `paseo`
is missing.

- [x] **Use it**: run it from a fresh clone, and open every kind of session.

- [x] **Validate and commit**

- Run: `just paseo-sandbox`, twice at once; `just paseo`
- Commit: `feat(paseo-plugin): sample sessions to look at every view`

## Task 8: The skill's line, and the documentation

**Files:**

- Create: `docs/paseo.md`, `paseo/OVERVIEW.md`
- Modify: `skills/uraeda/SKILL.md` or the reference that owns an answer given in a session,
  `INSTALL.md`, `README.md`, `CONTRIBUTING.md`, `AGENTS.md`, `specs/guides/documentation.md`,
  `specs/guides/testing.md`, `specs/ui/paseo.md`

- [x] **Implement**

- The skill: an answer given in a tool's inbox that decides something is written in the feature's
  files, in the human's words, as one given in a chat.
- `INSTALL.md`: the two commands, plugins turned on, the sidebar and the theme to pick.
- `docs/paseo.md`: what each view shows, the four tools, the script's line, a report's folder.
- `AGENTS.md`: `paseo/`, its recipes, and Node for its checks alone.
- The views' guide: a first version, that the human iterates on.

- [x] **Use it**: follow `INSTALL.md` in a test Paseo, from a Git copy of this branch: install,
      merge a change there, update.

- [x] **Validate and commit**

- Run: `just specs`, `oxfmt --check`
- Commit: `docs(paseo-plugin): how to install, use, and build it`
