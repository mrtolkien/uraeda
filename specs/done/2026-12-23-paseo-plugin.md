---
kind: feature
finished: 2026-12-24
pull-request: https://github.com/mrtolkien/uraeda/pull/133
---

# Record: Paseo plugin

> [!NOTE]
>
> The record of a merged feature, not instructions to follow. Started on 2026-12-23, finished on
> 2026-12-24, in [its pull request](https://github.com/mrtolkien/uraeda/pull/133). Its full files
> are in git: `git log -- specs/2026-12-23-paseo-plugin/`.

## What and why

The human wants "an orchestrator that fits my workflow, not the other way around", inside Paseo, the
app that runs their agents. Replies are long, and they scrolled "between the text and the message
box to answer them very often". Long sessions are hard to follow, "with turns sometimes taking days
now". So the plugin puts comments inside a reply, says what each session is for, does now, and
needs, and lets them read and answer while a turn runs. It is the first of three features: the
components an agent changed, and a board of proposals, come after it. Its views are a first version:
"it's more that I want to iterate after once the core is done."

## Behaviour

- **Install.** `paseo plugin install github:mrtolkien/uraeda:paseo` installs the plugin, and
  `paseo plugin update uraeda` brings what was merged to `main` since. It is in no release of `ura`,
  and the two share nothing.
- **Comments.** A comment on a paragraph, or on selected words with ⇧⌘L, stays under its paragraph
  and is a pill of the message box. The normal send takes them all, each under its quoted passage.
  One that waits, or that is half written, is kept on the session, so it is there after a reload and
  on every device. A message that fails gives its comments back.
- **After a send.** Sent comments are quoted under their message, or, when nothing was typed, under
  the reply before it. Those of a message that waits behind a turn come when it goes.
- **The sidebar.** Sessions are grouped by project and sorted by state: needs you, stopped, ready,
  working, quiet. A row glows until its session is opened, and its colour stays until the human
  answers. Only what needs the human moves. Reports and jobs that ask for nothing fold into one line
  per project, and a release shows its platforms until all are out.
- **The inbox.** An agent sends a message or asks a question at any time, without ending its turn.
  Each one notifies the human's devices, unless they look at that session. A question has its
  context, and its options with what speaks for and against each. The answer joins the running turn
  with the question quoted. A question still open when the turn ends stands under the last reply.
  The inbox keeps 100 items, never drops a question that waits, and has an archive.
- **The overview.** It is the first tab of a feature, with one card per step: what the step made is
  above it, its subagents are under it, and the step that runs is the large one. It finds the files
  of `specs/<branch>/` by itself. A feature that goes on in a new session keeps its steps.
- **Other kinds of session.** A release or a build shows each platform. A report shows the person's
  words, pictures, and last seconds. A fix, a job, a small change, and a question show their own
  parts.
- **Scripts.** A script that an agent runs moves the sidebar and the overview with the command in
  `URAEDA_PROGRESS`. It prints nothing, never stops the script, and does nothing outside of Paseo.
- **Settle.** ⇧⌘S, or a press on the row, takes a session out of the list. It stops nothing and
  deletes nothing. Settled sessions are in one folded line at the bottom, above the usage, never at
  the top, not even as a count. A session comes back by itself when a turn starts in it. Archive,
  Paseo's own, is in the row's "…".
- **Inside a reply.** A Mermaid block is drawn as a diagram, a file name shows its lines under the
  pointer, and a shell block runs in a terminal.
- **The phone.** The same views, where a comment, an answer, and a waiting question open in a sheet
  above the keyboard. A long press comments on a paragraph, and settles or archives a row.

## Design

The plugin uses only what Paseo documents. It has no database, no server, and no second model: all
of its data is on Paseo's own sessions, in their metadata. [`docs/paseo.md`](/docs/paseo.md) is for
its users, and [the guide of its views](../ui/paseo.md) says how they look, move, and speak.

- **One definition for each kind of data**, in [`paseo/shared/`](/paseo/shared/), read by both
  sides. What cannot be read is as if it was never there.
- **One writer.** Only [`server/store.ts`](/paseo/server/store.ts) writes a session's data, one
  change at a time. What the human does goes through one call, with its rules in
  [`shared/acts.ts`](/paseo/shared/acts.ts), so what two devices do at once is all kept.
- **The tools**, `set_title_and_progress` in [`server/progress.ts`](/paseo/server/progress.ts), and
  `send_user_message`, `ask_user_question`, and `close_user_question` in
  [`server/inbox.ts`](/paseo/server/inbox.ts), run without asking for permission.
- **What is recorded with no agent's help**: the subagents
  ([`server/subagents.ts`](/paseo/server/subagents.ts)), the turns
  ([`server/turn.ts`](/paseo/server/turn.ts)), and what a script says
  ([`server/script.ts`](/paseo/server/script.ts)).
- **One rule for a session's state**, in [`client/state.ts`](/paseo/client/state.ts), for every
  view. "Settled" names the session's last turn, so any later turn ends it.
- **Sent comments** are placed in the chat by [`server/sent.ts`](/paseo/server/sent.ts).
- **Twenty sample sessions**, in [`paseo/samples/`](/paseo/samples/), run in a Paseo of their own
  with `just paseo-sandbox`, to look at every view.

## Gotchas

- Paseo keeps the typed words of a message, without what was attached. Its app leaves out a message
  with no words, and then folds the reply before it. Until the app starts again, the device that
  sent the message still shows its attachments, so the plugin draws nothing twice there
  ([`client/leaving.ts`](/paseo/client/leaving.ts)).
- A queued message that is taken back to edit has its comments as Paseo's own attachments, which a
  plugin cannot see. The agent gets them, and the chat shows them under their paragraph alone.
- Paseo's time of a session's last activity moves with every write of the plugin. That is why the
  plugin records the turns itself.
- `agent.attentionReason` never says that a permission is asked. The plugin records it from Paseo's
  hooks ([`server/turn.ts`](/paseo/server/turn.ts)).
- The end of Claude's background subagents is read from Claude's own log, whose format nothing
  promises. If it changes, they show "background" until the turn ends.
- Hermes, which runs the client on a phone, has no `toSorted`, `Object.groupBy`, or `Map.groupBy`.
- macOS removes what its temporary folder holds after three days, and a turn can last longer. So the
  scripts' command is in Paseo's folder for the plugin's data, which is also out of reach of what a
  session writes.
- From Paseo 0.22.4 on, the client that a handler gets ends with that handler, and the plugin has
  one of its own ([`index.server.ts`](/paseo/index.server.ts)).
- A test that needs a Paseo makes its own, in a temporary home: an install or a reload in the
  human's own reopens each of their sessions.

## Questions

### Round 01

#### Q1: Should the four parts be one feature, or several, and which comes first?

**Answer:** A: three features, one after the other: the plugin with comments and the sidebar, then
the components, then the board.

#### Q2: Should Uraeda have its own comments, or should you use Smooth Chat?

**Answer:** A: Uraeda's own comments, under the paragraph.

#### Q3: Where does the plugin live, and how does it reach your Paseo?

**Answer:** C: in this repository, installed by Paseo from GitHub. "This is separate from the ura
cli. It should not re-use anything from the ura CLI. For the moment we'll have them cohabitate but
we'll remove the old CLI once all features are ported."

#### Q4: Who writes what a session is for, and what it does now?

**Answer:** A, changed: "No second model though, provide a tool to the agent and tell it to use to
inform the user of the progress. Something like `set_title_and_progress` or similar. If it doesn't
work well, we'll review that later."

#### Notes

- On components that are streamed: "I think this should be its own feature and really depend on the
  project itself", with web views working well in a plugin of Moyo's.
- On Tug's ideas for the workflow: "Well it impacts what the plugin shows".

## Decisions

- [Stack](../decisions/stack.md), changed: the plugin and `ura` share nothing, and `ura` goes once
  the plugin does all that it is used for.
- [Toolchain](../decisions/toolchain.md), changed: only the checks of the plugin need Node.
- [Distribution](../decisions/distribution.md), changed: Paseo installs and updates the plugin from
  the `paseo/` folder of the default branch.
- [Code quality](../decisions/code-quality.md), changed: the limits on a function's size hold for
  the plugin too.

## Changes after approval

- The human asked for settle in place of archive as a row's main button: "I want something lighter,
  smoother." They then moved settled sessions from the top to the bottom: "The top of sidebar is
  _ONLY IMPORTANT INFORMATION_."
- On a phone, a comment and an answer are written in a sheet, not under the paragraph, since the
  keyboard covered the field.
- On a phone, a long press on a row opens "Settle" and "Archive", since a phone has no pointer.
- A row's time counts from the session's last turn, since Paseo's own said "now" after each press.
- What two devices do at the same moment is all kept, where the last write won. Two changes of the
  same comment or answer are the exception.
- A line that an agent writes has 300 letters at most, and a message or a question's context 30,000.
  The agent is told, and shortens it. A script's words are cut.
- Comments sent with no typed words are quoted under the reply before them, since Paseo leaves their
  message out of the chat.

## Follow-ups

- The two other features are proposals in the human's notes: "Components in a Paseo tab" and
  "Proposals board in Paseo".
- The human said of the constitution's second principle, git and plain text first: "Honestly we
  might remove that from the constitution. It's not helping much in the end." Only they amend it.
- Not tried: an iPhone, any agent but Claude, and Linux or Windows.
- The next release run from Paseo is the first real use of its platforms view.
