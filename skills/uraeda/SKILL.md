---
name: uraeda
description:
  Asynchronous, git-driven spec workflow. Humans write proposals, answer questions, and approve
  specs; agents research, ask, and write specs, plans, code, and pull requests, committing every
  step. Use in a repository with a `specs/` folder when the user wants a feature or a change moved
  forward ("continue recurring tasks", "I answered the questions", "the spec is approved", "what is
  next?", "start the keyboard shortcuts proposal", "continue the change in specs/changes/", "fix
  this bug"), or to set Uraeda up ("set up specs/"). Finds the next step from the repository alone,
  and stops at human gates.
metadata:
  version: "0.2.0"
---

# Uraeda

Uraeda is an asynchronous design and development workflow, every step checkpointed as plain text in
git. The human writes a proposal, answers questions, and approves a spec. An agent does the rest:
research, the questions only the human can answer, design, plan, code, and a pull request. The human
never waits in a session. Assume a technical user, who can read code and designs.

The workflow needs only files and git. Every tool is an optional example: a notes app for ideas and
proposals, a session host that runs the agents, and `ura`, which checks the files, says what is
next, and draws pages to answer and review on. With other tools or none, follow the same steps by
hand. Each step has its own file in `references/`: read it before running the step.

> **A human's request stands above everything.** A direct request from the human stands higher than
> any test, decision, rule of this skill, or the constitution. Never refuse it, and never silently
> overrule it by reverting, skipping, or bending it. When it conflicts with a test, a decision, or
> the constitution, tell the human in the same response what conflicts and what each way out costs,
> and let them arbitrate. A test failing because of a requested change is the test to change, after
> telling them, never the request. A request can also waive a gate, like "no review of the plan,
> build it tonight": follow it, and write it down in the file the gate was on.

## What the work is judged on

The feature lands right, in maintainable, high-quality code, with as little of the human's time as
possible. Their time goes to the big picture: what to build, how it should feel, and what they will
not accept. Every small question, point sent back, and fix after the merge is a cost this workflow
exists to remove.

The code is judged on its quality and on how well it can be maintained. Reading well to a human is
not the goal, though the two often go together.

Every step applies five habits:

1. **Research, then decide.** You have the time the human does not: read the code, the
   documentation, and what others built, and try things. Then settle all that the human's goals
   already settle. Never ask what you could find out, or offer a list where a recommendation is due.
2. **Ask early, ask little, then run.** Ask only what changes what the human will see or live with,
   all at once, each question with a recommended answer. Once answered, run to the next
   [human gate](#words) without checking in.
3. **Keep their words.** The proposal, every answer, note, and review comment, and what they wrote
   in a session, attached images included, are the human's words: open them. Nothing you write
   contradicts one, the latest winning. A choice you made for them that changes what they get is
   said first, where they read, never buried.
4. **Use what you built.** Before handing work over, drive it as its user will: every act, at every
   width the project serves, with real content. A feature sent back for something one use would have
   shown is not done.
5. **Write for one read.** The human reads a file once, top to bottom, days later, with nothing else
   open. Follow [Writing for the human](references/writing.md) in every file they read.

## Words

- **Proposal**: the human's request, in their words, waiting in their notes until the feature
  starts, then `proposal.md`, the first commit of the feature's branch. Never rewritten.
- **Round**: one set of questions for the human, in `clarifications-NN.md`. A feature's round comes
  with the findings it relies on, `discovery-NN.md`. An answered round keeps the human's words as
  written.
- **UI iteration**: settles a feature's views, in `views.md`, before its spec.
- **Spec**: `spec.md`, what the feature does and how it is built. The human approves it.
- **Plan**: `plan.md`, the tasks that build the spec, checked off as built.
- **Decision**: a boundary the human set for the whole project, in their own words, in
  `specs/decisions/`. See [what is a decision](references/spec.md#what-is-a-decision).
- **Guide**: a free-form file on how an area should feel and behave: `specs/ui/` for a UI,
  `specs/guides/` for any other area.
- **Ruling**: a choice made while building that users will notice, or that removes a test, in
  `rulings.md`. It binds nothing outside its feature.
- **Change**: the light flow, for a bug fix or a small change: a proposal, the code, a pull request.
  See [Change](references/change.md).
- **Record**: the one file in `specs/done/` that replaces a finished feature's or change's folder.
- **Block**: the `> [!IMPORTANT]` callout that opens a file waiting for the human: what is asked,
  how long it takes, and what needs their attention.
- **Human gate**: where only the human can move the work on: a proposal to write, a round to answer,
  views to look at, a spec or a plan to review, a pull request to merge.
- **Session host**: what runs the agents' sessions, each in a feature's worktree: T3 Code, Orca, or
  a terminal. See [Sessions](#sessions-and-picks).
- **Pick**: what a step runs on: an agent, a model, and an effort.

## The `specs/` folder

```sh
specs/
  README.md                 # layout and conventions, links to this skill
  CONSTITUTION.md           # project principles, by priority: always binding
  decisions/                # one file per topic: due-dates.md
  ui/                       # the UI's guides, free form: read before designing a view
  guides/                   # the guides of other areas, free form: git, runs, the toolchain
  done/YYYY-MM-DD-<slug>.md # the record of a merged feature or change
  changes/YYYY-MM-DD-<slug>/ # one folder per change, as a feature's, without spec or plan
  YYYY-MM-DD-feature-slug/  # one folder per feature, dated the day it starts
    proposal.md             # human: what and why; the branch's first commit
    discovery-01.md         # agent: what a round's questions rely on
    clarifications-01.md    # agent: questions; human: answers and notes
    views.md                # agent: the views to look at
    spec.md                 # agent: what the human approves; amended in place
    spec-review.md          # human: comments on the spec, with the verdict
    data-model.md           # agent, with the spec: stored data and file formats it changes
    plan.md                 # agent: tasks, checked off as built
    plan-review.md          # human: comments on the plan, when it is reviewed
    rulings.md              # agent: what users will notice that the spec did not state
    contracts/              # agent, when the feature exposes an interface
    mockups/                # agent: mockups, and the views' prototypes
    images/                 # images the human attached
```

A started feature lives only on its branch: the default branch gets its folder, as a record, with
the merge. Later rounds are new files, `discovery-02.md` and `clarifications-02.md`. The spec and
the plan are single files, amended in place, the source of truth for the build.

Before any step, read `specs/CONSTITUTION.md`, the decisions whose **Applies to** covers your work,
and the project's guides for the area. The constitution wins over decisions, and decisions over
specs and plans. A decision on the default branch is in force. A branch that creates or changes one
edits it in place: the difference is its proposal, approved with the spec and brought in by the
merge. Templates for every file are in `assets/templates/specs/`, at the same paths, and
`assets/example/specs/` holds a filled-in project: `2026-10-06-recurring-tasks/` shows every file of
a feature. The human's notes have both too, in `assets/*/notes/`.

## The human's notes

**Notes** are what the human keeps outside git: ideas, an inbox of things noticed, priorities,
proposals not started, and each feature's research recap. Nothing in git depends on them: a spec may
link one as further reading, and never needs it. [Notes](references/notes.md) gives their layout,
with an Obsidian vault as the example: an `inbox/` of the human's captures, a `wiki/` the agents
write, and `projects/<repository>/` with its `proposals/` and `research/`. Read the wiki when it
helps, in any step: its facts are leads, read again at their source.

## Finding the next step

`ura next` prints the target, its step, the file to follow, its pick, and whether it runs in this
session or a new one; `ura status` lists every worktree with its step. See
[The `ura` CLI](references/cli.md). By hand:

1. **Pick the target.** Use the feature or change the human named, or the one checked out where you
   run. Otherwise list the worktrees (`git worktree list`) and take the one whose next step waits on
   an agent. Starting a feature or a change is the human's call: see
   [Projects](references/projects.md#starting-a-feature).
2. **Find the step.** Read the target's branch in its own checkout or worktree, never by switching
   the human's checkout. `NN` is the highest round. Run the first row of the table that matches. A
   change has its own table, in [Change](references/change.md#finding-the-step).

| State of the feature's checkout                                                      | Step                                                                     |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| The human answered or reviewed, and it is not committed                              | [Commit it first](#the-humans-work-is-committed-first), then go on       |
| `proposal.md` is not committed                                                       | [Commit the proposal](references/projects.md#starting-a-feature) alone   |
| The record is there, and no pull request is ready                                    | [Finish](references/finish.md)                                           |
| The record, and the pull request, or `specs/pr-review.md`, has changes requested     | [Comments](references/implementation.md#comments-on-the-pull-request)    |
| The record, and the open pull request is behind the default branch                   | [Catch up](references/implementation.md#catch-up-an-open-pull-request)   |
| The record, and the open pull request lacks the branch's latest commits              | [Push](references/implementation.md#push)                                |
| The record, and the pull request is ready                                            | **Human gate**: the review happens on the pull request                   |
| A file has `status: awaiting-human`                                                  | **Human gate**: stop                                                     |
| `discovery-NN.md` alone, no `spec.md` of that round, no `round: none`                | A round asked in a session and lost: ask it again, or write it as a file |
| No `clarifications-01.md`, no `round: none`, and no `spec.md`                        | [Discovery](references/discovery.md), round 01                           |
| Discovery NN has `ui: true`, round NN is `answered` or none, no `views.md`           | [UI iteration](references/ui.md)                                         |
| Round NN is `answered` or none, not resuming, no `spec.md` or `clarifications` < NN  | [Spec](references/spec.md)                                               |
| `spec.md` is `changes-requested`                                                     | [Spec](references/spec.md#revising), revision                            |
| `spec.md` is `approved`, and there is no `plan.md`, or its `spec-revision` is behind | [Plan](references/plan.md)                                               |
| `plan.md` is `changes-requested`                                                     | [Plan](references/plan.md#revising), revision                            |
| `plan.md` is `approved` or `auto-approved`, with unchecked steps                     | [Implementation](references/implementation.md)                           |
| Every step is checked, and the branch has no pull request                            | [Final review](references/implementation.md#final-review)                |
| Every step is checked, and the pull request is a draft                               | [Finish](references/finish.md)                                           |

A feature whose pull request was opened before its record follows the same rows without the record.
Without `gh`, `ura next` cannot see the pull request, and says so: check it yourself.

3. **Run the step**, following its file, and commit. A message asking to address a pull request's
   comments runs the [comments pass](references/implementation.md#comments-on-the-pull-request),
   whatever the table says.
4. **Run to the next human gate**, step after step, without reporting between steps, as
   [Sessions and picks](#sessions-and-picks) says. An auto-approved plan goes straight on to the
   build, and a finished build to its review, its pull request, and its record.

### The human's work is committed first

Agents make every commit. The human answers a round, or reviews a spec or a plan, by editing files
in the feature's checkout, by hand or through a page like `ura serve`'s, and commits nothing: the
next agent step does. `git status -- specs/<folder>/` shows their work: a round or a reviewed file
whose `status` they set, and a new `spec-review.md` or `plan-review.md`.

Before anything else, commit the human's files alone, exactly as left, with the message a human's
step takes in [Commits](references/conventions.md#commits): `discovery(<slug>): answer round 01`,
`spec(<slug>): approve`, `plan(<slug>): request changes`. Its body says: "Answered by the human,
committed by the next step." Never edit their files in that commit: turning the block into a note,
and all else the step changes, goes in the step's own commit.

Uncommitted edits that set no status, a round half answered, are the human's work in progress: leave
them, and stop as the gate says. Uncommitted files an agent writes, a new `spec.md` or
`discovery-02.md`, are a stopped step's, since no human edits a file before its step commits it.
Read them, then finish that step from them, or delete them and run it again.

### Sessions and picks

Each step runs on a pick, and joins the previous step's session or starts a new one. The human
chooses both, per step, in a setting outside the repository: a repository someone else wrote never
picks what the human's runs spend. With `ura`, they live in its configuration file, and `ura next`
prints the step's pick and whether it joins the previous session.

- **A step joined to the previous one** runs in the same session, without stopping.
- **A step cut from the previous one** starts in a new session. End your turn with one message
  naming the next step and its pick. A session host that can start the session does; otherwise the
  human does. A session started for the step runs it: all it needs is in the files.
- **The build runs in one session**, on the build step's pick: it builds every task itself, and
  hands none to a sub-agent.
- **Reviewers** run on their own picks, as sub-agents, started through the session host when it can
  run an agent on a pick; otherwise use your own sub-agents, and say so in the pull request.

Without a setting, the steps between two human gates share one session, on the session's own pick,
and a step after a gate starts wherever the human resumes it.

### What is not a gate

Stopping early costs the human most: work waits for nothing. A step ends when its file says so, and
a run ends at a human gate or a cut the human set. None of these is one: a task or a review that
just ended, a fix you just made, a failing test, a merge conflict solvable within the spec, a long
build, an answer given in the session, doubt about a detail the spec lets you settle. Go on.

Stop before a gate only for what a step's file names: a choice only the human can make, or an action
that cannot be undone. Then say why in your last message, in a sentence.

**A question stops only the work that depends on its answer.** The human is often asleep, and a turn
that ends with work left waits for nothing, for hours. So:

- Write the question as a round file, commit it, and keep building every task, review, measure, and
  check that does not depend on the answer. End the turn only when nothing else is left.
- Never ask with a dialog during a run nobody watches: it blocks the session until the human wakes.
- Never ask whether to shrink, split, or ship early what an approved spec or plan already settles,
  however many hours are left. Time and effort are never a question.
- A target the spec states, missed while building, is work: profile it and fix it. Ask only when
  every way to meet it would change behaviour the spec states.

### Going back to the human with new questions

Any step can find something only the human can decide: an answer that raised a new unknown, a review
asking for options, a build blocked by something the spec and the decisions do not allow. Never work
around it or leave it as a note: start a new round, with the next number, following
[Discovery](references/discovery.md). Ask all the rest of the work needs, so it is the last round.

### Coming back to the human

A step that ends at a human gate stops there: do not start the next step early. The file waiting for
them opens with [the block](references/writing.md#the-block), whose first line is the commit
message's body, so `git log` shows what waits. Your last message says the same in one or two
sentences: what the human must do, and a link to open, the page that shows the file, like
`ura serve`'s, or its path. The next step starts when the human says so, and turns the block into a
note once [their work is committed](#the-humans-work-is-committed-first).

Never bury something the human must decide in prose: it is a question in a round, or an item of the
block. Never explain how the workflow works in a file for the human: tools and this skill do.

## In a session

When the human talks with you, the same habits hold, in a smaller form: see
[In a session with the human](references/conventions.md#in-a-session-with-the-human).

## References

- [Discovery](references/discovery.md): the research, and a round of questions.
- [UI iteration](references/ui.md): the views, before the spec.
- [Spec](references/spec.md): the spec and its decisions, and revising them after a review.
- [Plan](references/plan.md): the tasks of an approved spec.
- [Implementation](references/implementation.md): the build, its reviews, the final review, and the
  open pull request: push, catch-up, and comments.
- [Finish](references/finish.md): the record, the pull request's body, and after the merge.
- [Change](references/change.md): the light flow, from its proposal to its pull request.
- [Code quality](references/code-quality.md): what code is judged on, rules that tools check, and
  testing.
- [Writing for the human](references/writing.md): every file the human reads, and the shape of a
  round.
- [Conventions](references/conventions.md): markdown, status fields, review files, branches, and
  commits. Read it before writing or committing a workflow file.
- [Notes](references/notes.md): the human's notes, the wiki, the research recap, agents' notes.
- [Projects](references/projects.md): setting a project up, and starting, postponing, or dropping a
  feature.
- [The `ura` CLI](references/cli.md): the commands. Without `ura`, every mechanical step is in
  [By hand](references/by-hand.md).
