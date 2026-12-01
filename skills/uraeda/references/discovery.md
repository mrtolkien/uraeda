# Discovery and questions

Researches a proposal in depth, in the code and outside it, settles what the human's goals already
settle, and asks the human, in one file, what only they can answer.

- **Runs when**: a folder has a `proposal.md` and no `clarifications-01.md` (round 01), or another
  step needs the human to decide something new (the next round, see
  [going back to the human](../SKILL.md#going-back-to-the-human-with-new-questions))
- **Asks**: what the feature does. How it looks is settled after the round, on the views, in the
  [UI iteration](ui.md)
- **Writes**: `discovery-NN.md` and `clarifications-NN.md`, with the round's number; in the human's
  notes, through a sub-agent, the wiki's notes the round earned and the feature's research recap
- **Ends at**: a human gate, `clarifications-NN.md` with `status: awaiting-human`

The step makes three things, for three readers:

- **`clarifications-NN.md` is the round, for the human**: how you read their proposal, the few
  questions only they can answer, and what you settled that they may object to.
- **`discovery-NN.md` is what the later steps rely on, in git**: the findings the round's questions
  and settled points rest on, with sources, and the map of the code. The spec builds on the file,
  the plan and implementers reuse the map, and any agent resumes from it. The human opens it only
  through a question's link.
- **The notes are what outlasts the round, outside git**: the wiki keeps what the next agent, in any
  repository, would search again; the research recap tells the human, in one page, what was learned.
  A sub-agent writes both while you write the questions: see
  [the notes](#the-notes-the-wiki-and-the-recap). Without notes, neither is written.

A shallow discovery shows only when expensive: wrong questions, a spec sent back, fixes after the
merge. Spend your time understanding the problem better than the proposal does, and almost none of
the human's.

## Discovery effort

The proposal's `discovery` field sets how far the research goes; without it, the effort is `high`.

- **`low`**: the feature is small and its direction clear. Read the code, the decisions, the guides,
  and the documentation of the dependencies involved. Do not compare products or search for
  alternatives: a topic's approach is often "reuse what exists". The
  [library check](#libraries-do-not-reinvent-the-wheel) still runs when the feature has a piece it
  is for.
- **`medium`**: also read how a few established products or libraries solve the problem, from their
  official documentation.
- **`high`**: everything this file describes: products, standards, libraries, known pitfalls, and
  benchmarks where performance is a criterion.

The level scales the research, never the rules: every fact keeps its source, every question a
recommendation. A topic bigger than the level suggests gets more depth, said in the block. Leave the
proposal's field as the human wrote it.

## Read first

1. `proposal.md`: the human's words. Read it for its intent as much as its requests, note any
   product it names as its model, and open every image it links.
2. Earlier rounds, if any, and what sent the workflow back here: a review file, or a step's reason.
3. The constitution, the decisions whose **Applies to** covers the feature, the project's guides for
   the area, and the records in `specs/done/` of the features this one touches.
4. The human's notes, when they have notes: the inbox's notes on the area, and the wiki's notes on
   the products, libraries, and standards you will research. Their facts are leads, read again at
   their source before a question relies on one. See [the wiki](notes.md#reading-it).
5. Other features in flight: list the open feature branches, and read the specs, mockups, proposed
   decisions, and data changes of those that touch the same code, views, or decisions
   (`git show <branch>:specs/...`). Two features changing the same data or decision is a finding,
   and so are two that draw the same thing in two ways.

## Scope check

A feature is the whole proposal. Propose a split only when building one part changes how the next is
designed, as [the split rule](writing.md#a-spec) says: an offline mode whose design depends on how
the sync it builds on turns out. The split is then the round's first question, the recommended split
as option A, and you research the first piece in depth.

Several independent pieces, "reminders, sharing, and a calendar view", stay in one feature. When
they share a look or components, the discovery says which piece builds the shared parts first: views
built side by side, each on its own, drift apart.

## Investigate in depth

- **Beyond the project.** The code shows what exists, not what the feature should be: how
  established products solve it, what standards say, and what went wrong for others.
- **Beyond your own knowledge.** What you know about a product, a library, or a browser is a lead to
  verify. Every fact in the discovery comes from a source you read in this session, with its link.
- **Broad before deep.** First list every part of the feature, every product worth comparing, every
  dependency involved, and every existing action the feature meets: a topic never listed is never
  researched.
- **Until another source would not change a choice.** One source per topic is a lead. Stop when the
  last ones only confirmed what you had.
- **The dimensions the proposal does not mention**, when they apply: the narrowest screen, the
  keyboard, accessibility, languages, time zones, scale, security, offline and errors, the data
  users already have, and how the feature is turned off.

If your harness can run agents in parallel, give each topic or product its own, and merge their
findings, returned with sources as a reply or a file in a temporary folder outside the repository
and the notes. None writes in the wiki or the recap:
[one agent writes them](#the-notes-the-wiki-and-the-recap), once, from the merged findings.

**The code**

- Read the code the feature touches, down to the data it stores and the interfaces it exposes. List
  every place that reads or writes data the feature may change.
- Trace the proposal's path through the code, step by step. Then trace every existing action that
  meets the feature: undo, delete, edit, an empty field, a narrow screen. Each one that behaves
  differently with the feature is a finding.
- List who owns each rule the feature touches, and where it is copied:
  [one home per rule](code-quality.md#one-home-per-rule).
- Find the patterns to follow, and what is in the way, like a unit over the project's limits, which
  a task must split first ([extract, don't grow](code-quality.md#extract-dont-grow)).
- List the files the feature will likely change, under every option, and the tests that guard
  behaviour it changes, by file and name, for the spec's
  [replaced behaviour](spec.md#replaced-behaviour).
- Check recent commits on the files you read: they explain choices the code does not.

A problem outside the feature is dropped, unless it passes the two tests of
[agents' notes](notes.md#agents-notes).

**Outside the code**

- Learn what this kind of feature usually looks like, from established products' official
  documentation, and what their users expect that the proposal does not mention: editing one
  occurrence of a recurring event, undoing a bulk action.
- **When the proposal names a product as its model, study that one first and closest.** The human
  will review the spec against it.
- Read the standards and the documentation of the dependencies involved, for the project's versions.
- From all this, find the genuinely different approaches to each topic, "do nothing" and "reuse what
  exists" included when they are real.

**Is it worth it, and can it work?**

- **Worth it**: weigh what the feature gives against what it costs afterwards: concepts and settings
  the human must learn, dependencies and code the project must maintain. Your own effort is no cost:
  never recommend the smaller build for being less work for you. A deadline or a budget the human
  stated counts. When the evidence says the feature costs more than it gives, say so, and make
  dropping or shrinking it the first question's recommended option.
- **Outside behaviour it relies on**: when the feature depends on how a library, a browser, or
  another tool behaves, and its documentation does not settle it, check it now: read its source, run
  its tests, or write a throwaway experiment outside the repository. An hour's experiment is cheaper
  than a question built on a guess. "Unverified" is a last resort, for what no experiment in reach
  can settle, like a paid service without an account: it says why, the spec names it, and the plan's
  first task checks it.
- **Guards it relaxes**: an option that loosens a security rule, a permission, or a sandbox says
  what an attacker could then do, in a sentence a non-specialist understands: "any website open in
  your browser could read the project's code".

**Sources**: cite only pages you read. A fact seen only in a search result's summary is marked as
such where used. What you could not find or reach goes under **Not checked**, never work skipped.

**Later rounds** start from what triggered them, research only what is new, and link to earlier
rounds rather than repeating them.

## Libraries: do not reinvent the wheel

Most features are internal to the project and not hard: they need no library, and no check. The
check is for a piece that is hard and that many projects need: parsing a format, dates, diffing,
rendering Markdown, retries, a protocol. Code the project writes, it must test and maintain; a
library many projects rely on has had its faults found. So when the feature has such a piece, check
before any approach is chosen whether a library already does its hard part. What the project already
depends on comes first, then the language's registry (crates.io, npm, PyPI, and the like).

1. **List the candidates for each such piece.** Take only popular, well maintained libraries: one
   with no release in two years, or one person's weekend project, likely stays broken where it
   breaks. Note each one's version, last release date, how widely it is used, licence, and what it
   adds to the build.
2. **Try the best fit, never assume it.** A spike is a small throwaway experiment, in a temporary
   folder outside the repository and the notes, running the library on the feature's real inputs and
   edge cases. A library whose page says it does the job, and fails on the project's data, is the
   finding that saves a plan.
3. **Ask before a big spike**: one whose library takes a long download or build, or needs a native
   toolchain, a system package, or an account. Never run it alone. In a session with the human, ask
   at once, and run it on their yes. Otherwise ask in the round, as the question about that library,
   and say in the finding that the spike waits. On their yes, the
   [spec step](spec.md#is-the-scope-clear) runs it before the spec is written.
4. **Write what you found in the discovery file**, a finding named **Libraries**: each candidate,
   what its spike showed, and whether it fits, with the reason. A library that was read and does not
   fit is a line there, so no later step searches again. When nothing fits, one line says so: "no
   maintained library parses X".

The finding says what fits, and chooses nothing. A library the feature would add is a new
dependency, so a question of the round, as [what to ask](#what-to-ask-and-what-to-settle) says; one
the project already has is a settled point. Never look for a library for a piece the project owns
and keeps simple: the check is for work the ecosystem has done well, not a dependency per helper.

Cover every such piece now, and every dependency the feature would add, including those only its
tests need: one found at the plan stops the build for a second answer from the human.

## The discovery file

Write the round's file in git first, from
[the template](../assets/templates/specs/YYYY-MM-DD-feature-slug/discovery-01.md). It is the round's
whole record, nothing longer kept elsewhere, and holds what a later agent without the notes needs to
check the round and build on it, no more: a fact no question or settled point rests on is left out.

- **Frontmatter**: two optional fields, which tools read. `ui: true` says the feature's views are
  worth a step of their own, settled in the [UI iteration](ui.md) before the spec: new screens, a
  new flow, or a visible change that needs several drafts. A **small** UI change leaves it out: one
  small view, buttons removed from existing views, or a look the project's older views already
  settle. Its mockups are drawn with the spec, and the human reviews them there. `round: none` says
  the feature is only a look, and the round asks nothing. Leave out a field that does not apply.
  When unsure, choose small: the spec review can still send a view back.
- **Why this round**: later rounds only.
- **Summary**: the feature in a few sentences, for an agent who reads nothing else, and the name of
  its research recap in the human's notes.
- **Findings**: one section per finding a question or a settled point rests on, its heading what a
  question links to: what was found, in a few lines, with its source, never the wiki. A comparison
  of products a question needs is a table here. The **Libraries** finding is there when the
  [library check](#libraries-do-not-reinvent-the-wheel) ran, and left out otherwise.
- **The code**: the important reads, the proposal's path and the existing actions it meets, the
  rules and their owners, and the likely changes with the tests that guard them.
- **The proposal**: one section per constraint that cannot be met as written, ambiguity, or gap.
  From round 02, it and the proposal's path are optional: leave out what the round does not touch.
- **Worth it and feasibility**: left out when the feature is small and relies on nothing new.
- **Not checked**.

Every fact links to its source, and your own judgements are marked as such. Do not recommend or
choose here: recommendations go with the questions, and what you settle in the round.

## The notes: the wiki and the recap

Once the discovery file is written, the questions need all you understood, and the notes need care
but no new thought. Hand the notes to a sub-agent, and write the questions yourself while it works.

1. **Fill [the brief](../assets/templates/notes/wiki-writer-brief.md)**: the feature and the round,
   the discovery file's path, where the research agents' findings are, and what the project builds
   with after this round. That last line decides which notes are written: name what the recommended
   options use, not all that was read.
2. **Start one sub-agent with it**, through the session host when it can run one, or as your own. It
   moves facts that already have sources, so needs no strong model. It writes the wiki's notes the
   round earned, as [what earns a note](notes.md#what-earns-a-note) says, then the feature's
   [research recap](notes.md#the-research-recap), and replies with their paths.
3. **Write the questions file** meanwhile: it does not wait for the notes, and cites none.
4. **Before you commit, wait for its reply, and read the recap**: one page the human reads as yours.
   Correct what it got wrong about the round. Open a note only where the reply says a finding
   contradicted the wiki.

**Without sub-agents**, follow the brief yourself, after the questions file is written and before
the commit. **Without notes**, skip this section.

**A later round** hands over the same brief: the sub-agent extends the existing notes, and adds the
round's section to the same recap.

## What to ask, and what to settle

A question costs the human a card to weigh; a point under **Check these**, a line, only if they
object. So settle, and ask little.

**Always ask for authority the human has not given**, however sure you are of the answer:

- a change to what a decision says, or a conflict with the constitution;
- a relaxed guard, a new dependency the human must then trust, or a change to data users already
  have;
- a limit, a refusal, or a gate the proposal does not ask for;
- dropping or shrinking the feature, or cutting part of what the proposal asks.

**A round asks what the feature does, never how it looks.** A layout, a control, a motion, or a
colour is not a question: the human settles it on the views, live, in the [UI iteration](ui.md),
after the round.

**Within what they asked for, ask only when the answer changes what the human will see or live with,
and their goals do not choose between the options.** That is usually:

- what the feature is for, and where its scope ends, when the proposal leaves it open;
- a tradeoff between two things the human wants;
- a default the user meets every day, where both ways are reasonable: what is on unless turned off,
  what happens when something was missed.

**Settle everything else**, within the constitution, the decisions, and the guides, and from the
product the proposal names as its model. Mechanisms the user never sees are yours: which library
call, where a value is stored, how a process restarts. So is where a rule is written: an existing
decision first, as [the spec step](spec.md#new-decision-or-change) says. Put each settled point in
the round, as [settled without the human](writing.md#settled-without-the-human) describes, what the
human may object to under **Check these**, said as what happens to them.

Four limits on settling:

- **Never add a limit, a refusal, or a gate nobody asked for.** "`start` refuses a proposal without
  a Why" is not a detail: it is a question, or it is left out.
- **Being sure is not being allowed.** What needs the human's authority is asked, with your
  recommendation first.
- **Never settle against the human's words.** Where the proposal, a note, or an earlier answer
  speaks, it holds.
- **Never ask two rounds where one would do.** Anticipate what an answer would raise, and ask it
  now, as a follow-up.

If nothing needs an answer, the round has a single question confirming your reading: "A
(recommended). Go ahead with the scope above".

**A feature that is only a look has no round at all**: when every open point is how something looks
or moves, write no questions file. The discovery file's frontmatter says `round: none`, and
`ui: true` unless the look is small. Its **Summary** says what you settled. Commit it alone, and
start the [UI iteration](ui.md), or the [spec](spec.md) for a small look: the human confirms your
reading on the views.

A project without a code-quality, a testing, or, for UI work, a preview decision is asked once
whether to adopt one: see [setting up a project](projects.md#setting-up-a-project).

## The questions file

Write it from
[the template](../assets/templates/specs/YYYY-MM-DD-feature-slug/clarifications-01.md), with
`status: awaiting-human`, as [a round of questions](writing.md#a-round-of-questions) describes: the
block with its verdict, the Context with your reading of the proposal first, **Check these**, the
questions sorted by impact, the other settled points, and `**Notes:**`.

The verdict comes from the discovery's **Worth it and feasibility**: "not as proposed" when the
feature costs more than it gives, "worth building, with changes" when the proposal cannot be met as
written.

## Question structure

```markdown
## Q2: When does the next occurrence appear?

Example: "Water the plants" repeats every Monday. You complete it on Monday 5 October.

The app cannot create tasks while it is closed. Todoist keeps a single task and moves its due date
on completion. This choice also decides what editing, deleting, and undoing mean for a repeating
task. More in [discovery](discovery-01.md#generating-occurrences).

Why it matters: it decides whether future tasks show, whether completed ones stay as a history, and
whether the app needs a notion of series.

- **A (recommended). Create the next occurrence as a new task when the current one is completed.
  Editing a task changes that task only.**
  - Example: a new "Water the plants" due Monday 12 October appears, and the completed one stays.
  - [pro] completed tasks stay in the list as a history; no notion of series to learn.
  - [con] the list grows by one task per completion.
  - Why recommended: it keeps the history with the simplest model.
- **B. Create the next 4 occurrences in advance, so they are always visible.**
  - Example: the tasks due 12, 19, and 26 October and 2 November are in the list from the start.
  - [pro] users can plan ahead.
  - [con] four times more repeating tasks in the list, and editing one occurrence needs the
    follow-up question below.

**Answer:**

### Q2.B: What does editing one occurrence change?

Only if you picked B in Q2. [...]
```

[Questions](writing.md#questions) and [options](writing.md#options) say how each part is written.
Number questions from Q1 in each round, and leave each `**Answer:**` empty.

**A conflict** with a decision is a question: change the proposal, or the decision, which can be
narrowed or given a case where it does not apply. A conflict with the constitution names the
principle and recommends changing the proposal. An exception holds only if the human accepts it in
their answer: the plan then spells it out, and waits for their review.

## A look is not a question

A question whose options differ only in how something looks or moves is not asked: it is drawn, as
variants, in the [UI iteration](ui.md), where the human picks on the view. Asked in words, a look
gets answered twice, in the round and again on the view.

A question about function may still need a picture: what a list shows after an answer, where a new
act lives. Then link today's view, or one story, as its context, and keep the options about what
happens.

## Self-review

Before committing, read both files again, and fix what you find:

1. **Your reading**: `### Goal` says what the human asked, in their words, with the product they
   named. Nothing in the round goes against the proposal.
2. **Each question**: the answer changes what the human sees or lives with, and you would not bet on
   your recommendation. Otherwise it is a settled point. None asks about a look.
3. **Each settled point**: it adds no limit or refusal nobody asked for, and one the human may
   object to is under **Check these**, said as what happens to them.
4. **Coverage**: every topic your research listed, and every section of the discovery's **The
   proposal**, ends up in one question or one settled point. Every hard piece that many projects
   need has a line in **Libraries**: what a spike showed, that its spike waits, or that none fits.
   Every dependency the feature would add is a question. Every finding a question links is in the
   discovery file, with its source.
5. **Evidence**: every claim rests on a source you read. Outside behaviour the feature relies on is
   checked, or says why no experiment in reach could check it.
6. **The writing**: the [writing self-review](writing.md#self-review).
7. **The notes**: the sub-agent has replied, the recap is one page that you read, and
   `ura vault check` passes.

With `ura`, run `ura check` on the folder last.

## Commit

Commit both files: `discovery(<slug>): <feature name>`, or what the new round is about, with the
block's first line as the body. The recap and the wiki's notes stay in the human's notes, never
committed. Then stop at the gate.

**A feature that is only a look** commits its discovery file alone, with the same message, and goes
on to the [UI iteration](ui.md) without stopping: its first draft is where the human comes in.

**A round asked in the session**, when the human asks for it, writes the discovery file and the
notes the same way, then asks the questions in the session, as
[In a session](conventions.md#in-a-session-with-the-human) says. Commit the discovery file alone,
then write the spec in the same session, whatever the human's settings cut: until the spec is
committed, the answers exist only in the session. Its `clarifications` field is the round's number.
