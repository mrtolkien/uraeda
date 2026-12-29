# Writing for the human

How every file the human reads is written: a round of questions, a spec, a decision, a plan to
review, and a pull request.

The human reads a file once, top to bottom, often days after the step that wrote it, with three
other features in their head. They have not read the discovery, the code, or your session. Their
time goes into deciding, not searching or decoding.

With `ura`, `ura check` measures what this file can count: a missing or misplaced part is an error,
a limit passed a warning. A file waiting for the human should have neither.

## Every document

1. **Write in the order the reader reads.** Never refer to something before it is introduced, and
   give each part the context it needs where it is needed.
2. **Short sentences.** A sentence holds one idea; past 25 words it usually holds two: split it, or
   make a list. `ura check` warns on a longer one, outside quotes, tables, and code.
3. **Plain words, and the human's own.** Use the words of the proposal and of the product. A word
   you coined, for a mechanism, an option, or a state, is replaced by plain words, or defined with
   an example where it first appears. A name from the code is linked to it.
4. **Never an ID the reader has not seen.** A ruling "R7", a comment "C3" of an old review, or
   "option B of Q2" means nothing days later. Say the subject: "with a single task whose due date
   moves (B in Q2)".
5. **One way to show each kind of content.** Tables carry comparisons, quotes what a source says,
   with its link, and Mermaid diagrams flows, sequences, and states that a list would make hard to
   follow. Prose carries the rest.
6. **No padding.** Cut a sentence that changes nothing the reader decides or checks: restating the
   heading, announcing what follows, hedging.
7. **Each thing said once**, and the rest links to it. When you change it, search the file for its
   old wording: a stale sentence is read as the truth.

## The block

Every file waiting for the human opens with a `> [!IMPORTANT]` block, right after its title.

- **The first line says what is asked, and the time it takes**: "7 questions and 1 follow-up, about
  20 minutes.", "Spec to review, about 15 minutes." Counts are in digits, and `ura check` compares
  them with the file.
- **Then what most needs their attention, one line each, most important first**, named by its
  subject: the choices you made for them that change what they get, then what lasts beyond the
  feature, a risk, a cost, and what is not verified yet. A [spec's](spec.md#the-page) is shorter:
  its page says the rest.
- **A handful of items**: in a long block the reader misses the line that mattered, and `ura check`
  warns on one. Group related items, and when many still deserve a line, let the warning stand.
- **No chores.** A rewritten file, a merge, or a rebase is no choice to weigh.
- **On a revision**: what changed since their last review.

**The time is computed, not guessed.** Count the words the human reviews at 250 a minute, for a spec
those above `## For the build`, add a minute per question, follow-up, mockup, or changed decision,
and round up to the next 5 minutes. A round of 2,400 words with 7 questions and 1 follow-up is 9.6
plus 8, about 20 minutes. On a revision, count only what changed, and `## Your review`. A round
without follow-ups leaves them out of its first line. The views of a [UI iteration](ui.md) take a
minute each, plus one per open variant: "Views to look at, about 5 minutes."

**Once the human has answered or reviewed, the block becomes a note**: `> [!NOTE]`, its first line
the outcome and its date, "Answered on 2026-10-08", "Approved on 2026-10-09", "Changes requested on
2026-10-09" with their feedback in one line. Its items stay as they were. An answered round keeps
the human's answers and notes word for word: this note, a format rewrite, and a repaired link are
its only edits. A revised spec moves the note to the top of its `## History`, and a revised plan
keeps it under the new block.

## A round of questions

A round, `clarifications-NN.md`, is written from
[its template](../assets/templates/specs/YYYY-MM-DD-feature-slug/clarifications-01.md), in its
order. The
[example's round](../assets/example/specs/2026-10-06-recurring-tasks/clarifications-01.md) shows
one, and the
[example change's round](../assets/example/specs/changes/2026-10-14-tasks-reappear/clarifications-01.md)
a change's. Write in it what the human could not have predicted: what they told you comes back only
as what follows from it. `## Check these` and `## Settled without the human` are left out when
empty, and the line `**Notes:**` stays, empty, for the human.

### The round's block

Its first item is the verdict on the proposal. It starts "Verdict:", then "worth building as
proposed", "worth building, with changes", or "not as proposed", then why, in a sentence. A change's
verdict comes from its investigation. Then the items: the choices that last beyond the feature, the
questions that work together, the gaps in the proposal, a risk, and the points to check.

### The Context

Four parts, under fixed sub-headings, in this order: a missing one fails `ura check`.

- `### Goal`: how you read the proposal, in the human's own words, in a sentence or two: what it
  asks for, for whom, and what success looks like. **This is the first thing they check**: a wrong
  reading caught here costs one line, and after nine questions built on it, the round. When the
  proposal names a product as its model, "pretty much web lazygit", say so here: its behaviour is
  the default for what the round does not ask, and each place you depart from it is named.
- `### Today`: what exists today, with links to the code. A table when products or approaches
  compare.
- `### Scope`: what the feature covers, and what you left out.
- `### Sources`: the code, the products, and the documentation read, and a link to the discovery
  file. A change has no discovery file: its Sources link the code and documentation directly.

From round 02, `### Since the last round` comes first: what happened since, and why new questions
came up. `### Today` and `### Scope` are then optional: a narrow round leaves out what round 01
already said.

### Questions

- **Each question is a card the human decides from alone.** Its heading is the question, as a full
  sentence. Then its context, a paragraph starting "Why it matters:", its options, and
  `**Answer:**`, left empty.
- **The context holds what deciding needs**, without the discovery open: what exists today, how
  others do it, the sources linked or quoted, and what each answer leads to, and nothing that weighs
  on no option.
- **A choice that is hard to picture opens with an example.** A line starting "Example:" sets one
  concrete case with real names and values: "'Water the plants' repeats every Monday. You complete
  it on Monday 5 October." Each option then says what happens in that case.
- **A choice about a look is never a question**: it is drawn, and picked on the view, in the
  [UI iteration](ui.md).
- **"Why it matters" says what the choice decides, and what it costs later**, in a sentence or two.
- **Questions that depend on each other say so**, in both: "Where the choice appears is Q6".
- **A question that only matters for one answer is a follow-up**, `### Q2.B: ...`, right after its
  parent, starting "Only if you picked B in Q2", never a separate question an earlier answer
  decides. Each option that needs one gets its own, `Q1.B` and `Q1.C`, never one shared. An earlier
  round's question is cited by file and number.

### Options

- **Each option is a full sentence, in bold**, that reads without the context above: "Create the
  next occurrence as a new task when the current one is completed", not "On completion".
- **The recommended option comes first, as A**, labelled "A (recommended)", with a "Why
  recommended:" line.
- **Each option has a `[pro]` and a `[con]` line**, one fact each.
- **A consequence the human will meet is said as what happens to them**, not as a property of the
  option. "Opening an old project starts every run it missed" is weighed. "Missed runs are caught
  up" is skimmed, and reversed at the spec.
- **Options exclude each other**, unless the question says which combine. When the best answer is a
  combination, the "Why recommended" line names it: "A, with C on top".
- **When the options are ways to build something the proposal did not ask for, one option is not to
  build it.**

### Answers

The human answers with one or more option letters, their own words, or both, their words winning
over the option's. An answer without a letter answers the question, and closes its follow-ups. A
follow-up needs an answer only when its parent's answer starts with its letter. Letters of options
that exclude each other, "A and C", are ambiguous: ask again in a new round.

The workflow moves on only when every question that applies is answered. If a round is `answered`
with questions left blank, set its status back to `awaiting-human`, name them in the block's first
line, "2 questions still need an answer: Q3 and Q5", and commit.

### Settled without the human

A settled point starts with its bold subject, then what was chosen and why, then a link to its
source: `- **Undoing a completion** puts back what completing changed. See ...`. Subjects are unique
in the round, since the human comments on a point by its subject. A point that depends on an answer
goes into that answer's option instead.

- `## Check these`, between the Context and Q1: what the human may want to object to. A choice
  beyond the proposal, a default they will meet every day, an assumption that could be wrong, each
  said as what happens to them.
- `## Settled without the human`, after the questions: what users will notice, that the proposal,
  the constitution, and the decisions already settle. Choices in the code only stay in the
  discovery, unread by the human.

### The notes

Under `**Notes:**`, the human writes what no question asked. A comment on a settled point is a
bullet starting with that point's bold subject:
`- **Undoing a completion**: Keep the undo, but say what it restored.` A comment on the block under
the title, `> [!IMPORTANT]` or `> [!NOTE]`, starts with `- **Important**` or `- **Note**` the same
way. So does a comment on one bullet of that block: its subject is the bullet's words before the
first colon when they are six or fewer, else its first five words (`- **Verdict**: Why changes?`),
with a number after it when another bullet or point has the same subject.

## A spec

A spec, written from [its template](../assets/templates/specs/YYYY-MM-DD-feature-slug/spec.md), is
[a page](spec.md#the-page) the human reviews in one sitting, then `## For the build`, and under it
what only the agents need. The
[example's spec](../assets/example/specs/2026-10-06-recurring-tasks/spec.md) shows one.

**Write what the human could not have predicted, precisely enough to say no to it.** They read to
find what they would have decided differently. Before writing, list what they already know: how the
product works today, its rules, what each of its features does by default, and each answer they
gave. A line that only repeats this list is deleted. An exception to it is news, and so is a
consequence of an answer that they have not seen.

- **Behaviour, not praise.**
  - Weak: "Trash gives users a safe, simple way to recover notes."
  - Strong: "Deleting a note stops asking for confirmation. The note waits 30 days in the trash,
    then is gone for good, backups included."
- **A default is assumed, an exception is news.**
  - Weak: "The recipe view supports the dark theme."
  - Strong: nothing, or "The print preview stays white in the dark theme, like the paper."
- **A limit comes with what going further really costs**, also when that is little.
  - Weak: "Notes sync at most every 10 seconds."
  - Strong: "Notes sync every 10 seconds. Every second is possible, and drains a phone's battery
    about a tenth faster."
- **A rule is as strong as the human's words, and no stronger.** They said "no export for now".
  - Weak: "Notes never leave the app."
  - Strong: "This version has no export. Nothing in it prevents one later."
- **A gap comes with an answer in it.**
  - Weak: "It is unclear what a second scan of one label does."
  - Strong: "A second scan of one label opens the same parcel. The other way, a warning, stops
    people who scan twice to check."
- **What is unproven comes with the evidence, then the consequence.**
  - Weak: "We assume the printer supports large jobs."
  - Strong: "One job holds 300 labels: we printed 40. If it fails, people press Print once per
    sheet."

**The page aims at 1,000 words**, and `ura check` warns past 1,500. Never drop a choice to fit: move
what decides nothing under `## For the build`.

**The split rule: a feature is split only when building one part changes how the next is designed.**
The next part is then specified once the first is built. Size is never a reason. A split is a
question of the round, with the recommended split as option A.

## A decision

A decision is written from [its template](../assets/templates/specs/decisions/decision-topic.md), as
[writing a decision](spec.md#writing-a-decision) describes. An agent reads it alone, before a task,
without the feature that made it. The human approves each line, and rereads them all in a few
minutes, so a rule that anyone would follow without it is left out.

- **The human's words first**: the principle as a quote, right under the title, then a sentence or
  two of context when the quote needs it.
- **Few rules, each a boundary, in one plain sentence.** No keyword in capitals: "never" and
  "always" say it. A decision that needs many rules is holding a feature's spec or an area's guide:
  move them there.
- **Each rule has its example**, after "_So:_": one case it settles, as an agent would meet it. "An
  undo never rewrites git's history. _So:_ no revert commit, no reset."
- **The Why gives the reason, in the present tense, in a few sentences.** No history: who asked
  what, and when, is the record's. It ends with at most one link, to the feature's record.
- **Terms are defined in the decision**, since it is read alone.
- **Applies to names folders and kinds of features**, never the files inside a folder.

## Self-review

Before committing a file for the human, read it again as they will, and fix what you find. A spec
has [its own three passes](spec.md#self-review).

1. **The Goal**: would the human recognise their request in it?
2. **Each question alone**: can it be answered from its card? Is it theirs to answer?
3. **The block**: its counts, its time, and everything you chose for them that changes what they
   get.
4. **The words**: no term of yours undefined, no ID they have not seen, no old wording left.

With `ura`, run `ura check` last.
