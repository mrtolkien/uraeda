# Spec and decisions

Turns the human's answers into a spec: what the feature does, and the big picture of how it is
built. The human approves it, with the decisions it changes.

- **Runs when**: the latest round is `answered`, or its discovery says `round: none`, and there is
  no `spec.md` or its `clarifications` field is lower than the round; or `spec.md` is
  `changes-requested`
- **Starts with**: for a feature whose discovery says `ui: true`, an approved `views.md`: the
  [UI iteration](ui.md) comes first, with the human, before a line of the spec is written. A small
  UI change has no such step: it draws its mockups with the spec
- **Writes**: `spec.md`; `data-model.md` when the feature changes stored data or a file format; and
  decisions in `specs/decisions/`, new or edited in place on the branch
- **Ends at**: a human gate, `spec.md` with `status: awaiting-human`, or a new
  [discovery](discovery.md) round

The spec is the workflow's main review: once approved, most features reach the pull request without
the human. What it leaves vague, a later agent decides alone. What it gets wrong, the human finds in
the built feature, when it costs most.

Decide the design, do not list possibilities: the round settled what needed the human, so settle the
rest, and say it where they can object. Every part of the design serves a user story or an answer.

## Read the human's words

Build the spec on everything the human wrote for this feature, not the answers alone:

- **The proposal**, and the product it names as its model, if any.
- **Every round**: its answers, the latest last, since later answers win, and its **Notes:**, which
  often carry requirements no question asked. A note starting with a settled point's bold subject
  answers that point. See [answers](writing.md#answers) for letters, own words, and follow-ups.
- **Review comments** on this feature, from this review and earlier ones.
- **What they wrote in the session**, if any. A round asked in the session has no file: its answers
  are the human's words there, and the spec keeps them under **Assumptions**, quoted where it relies
  on them, for the record and the next agent. Likewise their comments on the views, in the
  [UI iteration](ui.md): the spec quotes each one that decides something.

When an answer has readings that differ a lot, start a new round, with your reading as the
recommended option. When they differ little, pick one, and say so under [Chosen for you](#the-page):
"Read as X. The other reading, Y, would [cost]."

Turn the answered round's block into a note, as [the block](writing.md#the-block) says, in the
spec's commit, after the human's answers were
[committed first](../SKILL.md#the-humans-work-is-committed-first). A feature that is only a look has
no round and no block to turn: its `clarifications` is the number of its discovery, `round: none`.

## Is the scope clear?

Start a new round, following [Discovery](discovery.md), when an answer raises a new unknown only the
human can settle, or they asked for more options. A folder from a
[change made a feature](change.md#upgrading) has rounds that settled the change, not the feature:
start a new round for it. Otherwise, write the decisions the answers ask for, then the spec.

A [big spike](discovery.md#libraries-do-not-reinvent-the-wheel) the human agreed to in the round
runs now, before the spec. When the library fails it, start a new round with what the spike showed.

## Propose decisions

### What is a decision

**Most features produce no decision.** A decision is a boundary the human set that work outside this
feature must respect: what the product is built on, and what a tool may never do. "Tools never lose
the user's work." "No commit without the commit page." Each is a sentence the human said, or would
repeat word for word to every future agent.

Everything else has another home:

- **How an area should feel and behave** is a guide: its keys, layouts, formats, wording, and habits
  borrowed from another product. Guides are free-form prose with the human's words quoted, examples,
  and tables, edited with the feature. A UI's guides live in `specs/ui/`, other areas' in
  `specs/guides/`. A list of rules can forbid but cannot show what good looks like.
- **What this feature does**, however long it lasts, is its spec, then its record: a key, a number,
  a text, one page's layout.
- **What only the code needs to know**, and enforces with a type, a schema, a lint, or a test, is
  the code's. A boundary the human set stays a decision when a test also guards it.
- **A choice made while building** is a ruling.

Test a rule before writing it:

1. **Is it the human's?** It comes from their words: an answer, a note, a comment, the proposal, a
   message, and says no more than they said: "no export for now" forbids nothing later. A rule drawn
   from your reading, or a point you settled, goes under [Chosen for you](#the-page).
2. **Is it a boundary?** It says what is never done, or what everything is built on. If it says how
   something should look, feel, or flow, it is a guide's.
3. **Would it still be true, word for word, if the code it governs were rewritten?** A flag, a
   timeout, a file name, a component's name, a list of keys: those are the code's. A value stays
   only when it is the human's own, like "a session lasts 30 days".

Conversely, an answer that forbids something across the product is a decision even when its question
was narrower. Lose it, and the next feature proposes the forbidden thing again.

A decision is never edited to describe the code. When they disagree, the code changes, or the
question goes to the human.

### New decision or change

**Extend an existing decision before writing a new one**, cutting or merging its weakest rules to
make room. A new file is the last resort, for a topic no decision covers. Which file holds a rule is
yours to settle: never ask the human.

In a repository with several apps, a rule about common code is global, and one about an app's own
code goes in `specs/apps/<app>/`, as [where a rule goes](apps.md#where-a-rule-goes) says.

Name decisions after the question, not the answer: `due-dates.md`, not
`due-dates-are-calendar-days.md`.

- **A new one**: write it from
  [the template](../assets/templates/specs/decisions/decision-topic.md).
- **One that exists**: edit it in place on the feature's branch, as it should read after the change.
  The default branch keeps its text until this branch merges. A change that reverses an earlier
  choice lists it under **Alternatives considered**, with why it was abandoned.
- **To remove one**: delete its file on the branch.

The human sees each change as the diff between the branch and the default branch, and approves it
with the spec: nothing else puts it in force, and the merge brings it to the default branch. A
decision edited again after the spec's approval needs their approval again: say so in the pull
request's "Look at".

A pass over all the decisions, when the human asks, is a [change](change.md): propose the merges and
cuts as edits on its branch, and ask one question per merge or removal.

### Writing a decision

[A decision](writing.md#a-decision) gives its shape: the human's words first, a few rules with an
example each, and why. Beyond it:

- **The quote** comes from where they said it. When they never said it in one sentence, quote the
  closest, and add a sentence of context. Never write a quote for them.
- **The link of the Why** points to the spec until the feature is
  [finished](finish.md#rewrite-the-links), then to the record.
- **Alternatives considered** and **Revisit when** are optional: a choice the human reversed, and
  the condition or date that ends a temporary decision.

### Writing a guide

A guide says how an area should feel and behave, for the agent about to design in it. It has no
template: prose around the human's own words, quoted where they matter. Show what good looks like,
with examples from the product and those it follows, and tables where things compare. Say what is a
habit and what is a rule. Every feature that learns something about the area edits its guide, and a
taste the human states in a review goes into it in the same commit.

## The page

Use [the template](../assets/templates/specs/YYYY-MM-DD-feature-slug/spec.md): its frontmatter and
its sections, in its order. A spec is a page the human reviews, then `## For the build`, and under
it what the agents need. Write the page as [a spec](writing.md#a-spec) says. In order:

- **The block**: the review's time, then "You approve", what users get and what cannot be undone,
  then the one choice most open to dispute. On a revision, what changed since their last review.
  Only when there is one, a relaxed guard, as what an attacker could then do, a cost, a tension with
  the constitution, or a `medium` or `high` [risk tier](#what-closes-the-spec), with its reason and
  whether the plan waits for their review.
- **`## Your review`**, on a [revision](#revising).
- **`## What changes`**: a paragraph per story, opening with its title in bold: what people see,
  press, read, or lose that differs from today. Its [mockup](#mockups) follows, alone in its
  paragraph. One that shows a choice stands beside that choice instead.
- **`## Decisions`**: [the rules](#the-specs-decisions) later features must follow.
- **`## Chosen for you`**: every choice they did not make and could want otherwise, the biggest
  consequence first: what, what lost, and what each costs. It holds each number, colour, name, and
  order, each new page, service, or dependency, each answer read one way among several, each
  difference from the product the proposal names as its model, and a change to a view they agreed
  to. What you were unsure of stands here with your answer in it.
- **`## Unproven`**: what the spec relies on and nobody has seen work: what was tried, and what
  happens to people if it fails. The plan's first tasks check what can be checked.

Then `## For the build` links the proposal, the discovery, and the clarifications, and has a table
of the decisions the spec relies on, each linked, with what it means here. The sections after it
hold what the page leaves unsaid, for the build. A choice, or a change people will meet, is never
only there. Components, error handling, tests, and file-by-file changes are the plan's.

## The spec's decisions

`## Decisions` has one item per decision the spec creates, changes, or removes:

```markdown
- **New: [Due dates](../decisions/due-dates.md)**. "A task due Monday stays due Monday, wherever I
  am." A due date is a calendar day, for every feature with dates.
- **Removed: Sync** (`sync.md`). The app stays local-only, as you chose.
```

It quotes the human's exact words, then gives each rule that changes, in the decision's words, and
what a changed one said before: never "a few rules", nor a summary. Say how far a rule holds when
they said it, or when it is hard to undo.

## User stories

Stories are ranked by priority (P1, P2, ...), each a slice a user gets value from on its own. What a
story changes is on the page. Under `## User stories`, it holds, in order:

- **"Why this priority:"**: only when the order is not obvious.
- **"Key scenarios:"**: the few scenarios that show the story best.
- **"More scenarios:"**: optional, the rarer ones.

Scenarios are short **Given** / **When** / **Then**, with exact values: "a weekly task due Monday
the 5th", never "the next week". **A scenario's Then is what the user came for**: the text is
selected, the field takes the next key, the column is wider. A label, a count, or a mode's name is
only a sign of it, which a feature can show without working. Every answer that changes behaviour
shows up in a scenario.

## Mockups

Any UI work requires mockups: a new screen, a new control, or a visible change to one.

**When the discovery says `ui: true`, the mockups are settled before the spec is written**, with the
human, live, in the [UI iteration](ui.md): run it first. The spec links the views they agreed to,
says when under `## For the build`, and asks nothing more about them. That step draws by the rules
below, and you check them again before linking a view.

**A small UI change has no such step**: you draw its mockups by the rules below, and the human looks
at them in the spec's review, with everything else.

- **Read first**: the project's guides and look decisions, if any, and what the human said about
  earlier mockups, in the records of `specs/done/`. Without a guide, the existing views are the
  reference. A taste they already stated is not taught twice.
- **Draw in the project's own look**, with its components. For a view that exists, the mockup is the
  real view, changed.
- **Show each view as its user meets it, not only at its best**: at the narrowest width the project
  serves, with nothing in it, and with more than fits. A state without a mockup is still described
  in the edge cases.
- **Look at each one, as a picture, at each width**, before linking it. A mockup that renders can
  still be one grey block with no hierarchy.
- **Check each answer against the mockup that shows it.** A mockup that contradicts an answer is
  what the human remembers.

The spec's text stays the reference for behaviour, and wins when the two disagree.

**With an active preview decision**, `specs/decisions/preview.md`, mockups are stories, written
where the decision says, one export per state, each embedded by a
[story link](conventions.md#markdown) alone in its paragraph:

```markdown
[Repeat menu, open](/src/tasks/RepeatMenu.stories.tsx#Open)
```

To look at them, set the worktree up as the project asks, and start the decision's
`preview-command`. After a [UI iteration](ui.md), only the picked variant's export is left. Its
[prototypes](ui.md#prototypes) are not mockups: a picked one was rebuilt as stories.

**Without one**, put the mockups in `mockups/`, next to the spec, in the format that shows the
change best: an HTML page, an SVG, an image, or a small component in the project's own stack. The
spec's links name its mockups: the approval deletes the other files.

## Replaced behaviour

Optional: today's behaviour that the feature removes or changes, each with the tests that guard it,
which the discovery found:

```markdown
- **A completed task gets no next date.** Guarded by `tests/tasks/complete-a-task.test.tsx`.
```

The human's approval covers removing or rewriting these tests: see
[when a test goes](code-quality.md#when-a-test-goes). An unlisted test that guards replaced
behaviour costs a ruling later: read the discovery's list again.

## Architecture

The big picture of the build, for the agents, never the components' details. It opens with the
chosen approach and why, in a few sentences. Then one item per unit, its name in bold, saying what
it does and the rules it owns ([one home per rule](code-quality.md#one-home-per-rule)):

```markdown
- **The repeat rule** computes the next due date from a pattern. It owns the month-end rule.
```

Then the paragraph "Tradeoffs:", and one item per cost the approach accepts. One that the human
could want otherwise is under `## Chosen for you` too. Follow the patterns the discovery found, and
include the targeted improvement a unit in the way needs
([extract, don't grow](code-quality.md#extract-dont-grow)), never unrelated refactoring.

## Edge cases and success criteria

**Edge cases** are the situations at the boundary, each with what happens, in a table, most
important first. They are not only data: an empty list, a text too long for its place, the narrowest
screen, where the focus goes after an act, how the user backs out, a failed save, an existing action
that meets the feature. An error the user sees comes with its exact text. Rate each `High` when it
can lose data or mislead the user, `Niche` when few users meet it, `Normal` otherwise.

```markdown
| Importance | Situation                  | What happens                         |
| ---------- | -------------------------- | ------------------------------------ |
| High       | A save fails on completion | the task keeps its previous due date |
```

**Success criteria** are measurable outcomes: "Setting a preset repeat takes two clicks from the
open task", not "Setting a repeat is easy". A criterion on speed or size is measured on real data
from the project, and says which: made-up data hides the real case.

```markdown
- **SC-001** (two clicks): Setting a preset repeat takes two clicks from the open task.
```

## What closes the spec

- **Assumptions**: a sentence linking the points settled in the round, which hold as written there,
  naming only those an answer or a note changed. Then "Settled while writing this spec:", and what
  you settled that decides nothing for the human. A feature that is only a look has no round to
  link: it links its [views](ui.md).
- **Constitution check**: a one-row table, one column per principle, each ✅ or ⚠️, then one line
  per tension. A conflict goes back to the human as a new round.
- **Risk tier**: `low` with no data format change and no new interface, `medium` for small data
  changes, `high` for security changes or new data structures and services. When unsure, the higher
  one: a change to the format of data users already have is at least `medium`, and converting every
  saved record is `high`. Propose it in the frontmatter, with its reason in a line. `plan-review` is
  `false` unless the human turns it on when approving.
- **History**: on a revision, the notes of the earlier reviews, newest first.

`data-model.md` is written from
[its template](../assets/templates/specs/YYYY-MM-DD-feature-slug/data-model.md) whenever the feature
adds or changes stored data or a file format: one section per entity, a table of its fields, and a
diagram only for relationships between three or more entities. What people would notice of it is on
the page too.

## Self-review

Before committing, check the page three times. Give the first two to two fresh agents, which have
not seen your session, or do them yourself, one read each:

1. **Cut**, line by line, as the human reads it, with the proposal, the rounds, and their words in
   the session at hand:
   - "I knew that", "I said that", "who would do otherwise?": delete the line.
   - "How many?", "Compared with what?": give the value or the case.
   - "I never said that strongly": go back to the strength of their words.
   - "And so?": say the consequence, or move the line under `## For the build`.
   - "You said that above": keep the better one.
2. **Compare**, with only the page and what stands under `## For the build`, its data model and
   mockups included. For each thing people will see, press, read, or lose that differs from today,
   find its line on the page. When there is none, or only a picture shows it, add one plain
   sentence, unless an answer or a settled point of a round already says it. The fresh agent only
   lists what it finds: it has not read the rounds.
3. **Check** it against the sources. Reread the proposal, every answer and note, the review
   comments, and the session: nothing in the spec or its mockups contradicts one, and no requirement
   reads two ways. Every act a story adds has a scenario whose Then is its effect. Every view is
   shown or described at its narrowest, empty, and overfull.

With `ura`, run `ura check` on the folder.

## Revising

The spec is amended in place, as the single source of truth.

- **`changes-requested`**: read `spec-review.md`: each comment quotes the lines it is about, as they
  were at the review's `commit`, and can point into a decision. If the feedback raises a question
  only the human can settle, start a new round. Otherwise:
  - **Make the smallest change that satisfies each comment.** A comment on one view changes that
    view. When a comment could reach beyond its lines, say in the block how far you took it.
  - **Then remove the old behaviour everywhere**: search the page, scenarios, mockups, assumptions,
    and decisions for what you replaced. One stale sentence is read as "the opposite of what I
    asked".
  - **A comment that states a taste beyond this view**, "nothing round", "no layout shift", goes
    into the project's guide for that area in the same commit, or starts one with the comment as its
    first line, in `specs/ui/` for a look. Otherwise the next review file replaces it, and the taste
    is taught again.
- **A newer round is answered**: read its answers, and amend the spec and its decisions.

`## Your review` answers each comment of the last review, one item each, the comment named in a few
words:

```markdown
- **C2** (undo too short): done. The undo stays 5 seconds.
- **C3** (a sync option): declined. The app stays local-only, as you chose.
```

The previous block becomes a note of the request at the top of `## History`. The new block says what
changed since the last review. Increase `revision`, set `clarifications` to the latest round, and
set `status: awaiting-human` again.

**Approved with comments**: the approved spec is not changed. The plan carries each comment out, and
the comment wins over the clause it changes: see [Plan](plan.md#read-first).

## Commit

Commit the spec, its data model, its mockups, and its decisions together:
`spec(<slug>): <feature name>`, or what changed when revising, with the block's first line as the
body. Then stop at the gate.
