# Conventions

What every step shares: how workflow files are written and track their state, how the human reviews
them, where each feature's branch lives, and how every step commits.

## Markdown

Workflow files read well as plain text, on GitHub, and in Obsidian: use GitHub Flavored Markdown,
plus these extensions, readable where they do not render:

- **Callouts**: `> [!IMPORTANT]`, `> [!NOTE]`, `> [!TIP]`, `> [!WARNING]`, `> [!QUESTION]`.
- **Typed bullets**: `- [pro]`, `- [con]`, `- [?]` question, `- [!]` important.
- **List callouts**, to highlight one bullet: `- ! warning`, `- ? question`, `- & note`.
- **Links**: markdown links, with a relative path (`[spec](spec.md)`) or a path from the repository
  root (`[auth](/src/auth.ts)`). Humans may write wikilinks (`[[due-dates]]`): read them, but do not
  write them.
- **Story links**: a link to a stories file, then `#` and the story's export name:
  `[Repeat menu, open](/src/tasks/RepeatMenu.stories.tsx#Open)`. With an active preview decision, a
  story link alone in its paragraph, with a blank line before and after, is a mockup, drawn live by
  a tool showing the preview. Link each story you wrote or changed this way in your reports too.
- **Diagrams**: a fenced code block whose language is `mermaid`: a `flowchart`, a `sequenceDiagram`,
  or a `stateDiagram-v2`. Never an image of a diagram, or an ASCII drawing.
- **Images**: `![alt](images/name.webp)`, in the `images/` folder next to the file, committed with
  it, re-encoded once as WebP without metadata, at most 2576 pixels on its long edge. An animated
  GIF stays a GIF. In the human's notes, images stay as the notes app saved them, beside their note,
  until a feature's start copies them into git, re-encoded.

Templates are strict where tools and agents need to find things, and free elsewhere:

- **Frontmatter**: exactly the fields this skill defines.
- **Headings**: the template's text, level, and order. Leave out an optional section entirely, never
  rename it. In the templates, an optional section's placeholder starts with `[Optional`, and says
  so when that holds in some rounds only, `[Optional from round 02 on`.
- **Structured items** follow fixed patterns:
  - questions `## Q1: ...`, each with its `**Answer:**` line, and follow-ups `### Q1.B: ...`;
  - options `- **A (recommended). ...**` with `[pro]` and `[con]` bullets;
  - settled points starting with a bold subject, under `## Check these` or
    `## Settled without the human`;
  - user stories `### US1: Title (P1)`, their scenarios in a "Key scenarios:" list and an optional
    "More scenarios:" list, each with **Given**, **When**, **Then**;
  - success criteria `- **SC-001** (<measure>): <outcome>.`, the measure optional;
  - edge cases as a table whose importance is `High`, `Normal`, or `Niche`;
  - a spec's answers to its last review, `- **C2** (<the comment>): <done or declined>. <what>.`;
  - a spec's decisions, `- **New: [<title>](../decisions/<name>.md)**. <words, rule>`, the same with
    `Changed:`, and ``- **Removed: <title>** (`<name>.md`). <why>``;
  - plan tasks `## Task 1: ...`, rulings `## R1: ...`, review comments `## C1: ...`.
- **Everything else**, inside sections, is free text.

With `ura`, run `ura check` before every commit of workflow files: it verifies these rules, the
links, and the limits of [Writing for the human](writing.md), reporting each problem's file and
line.

## Workflow status

Workflow files track their state in frontmatter fields.

| File                   | Field             | Set by the agent                    | Set by the human                                  |
| ---------------------- | ----------------- | ----------------------------------- | ------------------------------------------------- |
| `proposal.md`          | `discovery`       |                                     | `low`, `medium`, or `high`                        |
| `discovery-NN.md`      | `ui`              | `true` for views that need a step   |                                                   |
| `discovery-NN.md`      | `round`           | `none` for a feature only a look    |                                                   |
| `clarifications-NN.md` | `status`          | `awaiting-human`                    | `answered`                                        |
| `clarifications-NN.md` | `resumes`         |                                     | `implementation`, on a round asked while building |
| `views.md`             | `status`          | `awaiting-human`                    | `approved`, in the session, at their "ok"         |
| `spec.md`              | `status`          | `awaiting-human`                    | `approved` or `changes-requested`                 |
| `spec.md`              | `revision`        | `1`, then `+1` at every change      | `+1` when editing it                              |
| `spec.md`              | `clarifications`  | the last round it includes: `2`     |                                                   |
| `spec.md`              | `risk-tier`       | `low`, `medium`, or `high`          | may change it on approval                         |
| `spec.md`              | `plan-review`     | `false`                             | may change it on approval                         |
| `plan.md`              | `status`          | `awaiting-human` or `auto-approved` | `approved` or `changes-requested`                 |
| `plan.md`              | `spec-revision`   | the spec `revision` it implements   |                                                   |
| `decisions/preview.md` | `preview-folder`  | where the preview runs: `.`, `web`  |                                                   |
| `decisions/preview.md` | `preview-command` | its command, with `{port}`          |                                                   |

Both fields of `discovery-NN.md` are optional: a discovery without them is a round of questions
about a feature with no UI work. `round: none` says that the discovery has no `clarifications-NN.md`
on purpose: see [UI iteration](ui.md).

A decision has no status: the one on the default branch is in force. A branch that creates or
changes a decision edits it in place, and the default branch keeps its text until the branch merges.
The human approves the difference with the spec, or in a change's round.

The human sets their statuses by editing the file, or through a page like `ura serve`'s: nothing is
committed until the next agent step
[commits it first](../SKILL.md#the-humans-work-is-committed-first).

**Set a human status only when the human expressly asks you to in the session**, "the spec is
approved". Commit it as their work, `spec(recurring-tasks): approve`, and say so in its body:
"Approved by the human in the session." A gate the human waived is recorded the same way, in their
words. With `ura`, `ura answer` and `ura review` write the same files a page does.

The views are the one status set at the human's word that is not committed alone: `views.md` goes in
the [UI iteration](ui.md#when-the-human-says-it-is-right)'s last commit, with the views, and its
body quotes their "ok".

## A file in an old format

When a workflow file of the target fails `ura check` because the skill changed its format, first
rewrite it from its template, keeping its content and the human's words exactly. Commit it alone,
`chore(<slug>): rewrite <file> in the new format`, then run the step.

## Review files

A review of `spec.md` or `plan.md` writes its comments in `spec-review.md` or `plan-review.md`, next
to it, from [the template](../assets/templates/specs/YYYY-MM-DD-feature-slug/spec-review.md). The
review file exists only when the latest review has comments: the next review replaces it, and git
keeps the earlier ones. The reviewed file keeps its `status`, the source of truth.

- **Frontmatter**: `verdict`, `pending` while the human writes it, then `approved` or
  `changes-requested`; and `commit`, the short hash of the version reviewed. `ura review` writes it.
  By hand it may stay empty: the version reviewed is then the commit the human's work follows, since
  every agent step commits before stopping at a gate.
- **Comments**: `## C1: ...`, numbered from C1. A comment points to
  `Lines 50–52, under "<heading>"`, `Line 50, under "<heading>"`, or `General`, quotes its lines as
  a quote block, then says its piece.
- **A comment on a decision** the spec lists points into the decision's file:
  `## C4: Decision task-storage, lines 20–21, under "Rules"`. The lines are the decision file's at
  `commit`, on the branch. A comment on a part the branch removed points to the default branch's
  lines, with `removed` after them.
- **A comment on a story** starts with `Story <file name>#<export>`, then the element picked, when
  one was: `Story RepeatMenu.stories.tsx#Open, phone, button “Weekly”: Too small to tap.`
- **Changes requested** need at least one comment.
- **Approved with comments**: the comments do not change the approved file. The next step carries
  them out and says how: the plan for a spec's, the pull request for a plan's. A comment that
  answers a block item, or adds a case, needs no request for changes.

With `ura`, `ura review` writes the comments, `--comment 50-52 "<text>"`, then the verdict,
`--approve` or `--request-changes`, and commits nothing.

### The report's review

The human may review a finished feature's record, the report of its open pull request, in the same
way: their comments go in `specs/pr-review.md`, one file for the branch, from
[the template](../assets/templates/specs/pr-review.md). It has a spec review's format, and `verdict`
is `pending` while the human writes it, then `changes-requested`: there is no approval, since the
human merges the pull request themselves. Its comments point to lines of the record, or are
`General`. The [comments pass](implementation.md#comments-on-the-pull-request) carries them out and
deletes the file in its last commit, so it never reaches the default branch. With `ura`, the page of
the report on `ura serve` writes it, and only while the pull request is open.

## Branches

Each feature lives on its own branch, named after its folder (`2026-10-06-recurring-tasks`), in a
worktree of its own. Its first commit is its proposal, made when it
[starts](projects.md#starting-a-feature), and it holds everything after: discovery, questions, spec,
decisions, plan, and code, until its folder is [finished](finish.md) into a record. Its pull request
merges all of it at once. A change lives on `change/YYYY-MM-DD-<slug>`, its folder in
`specs/changes/`. Run every step in the target's worktree: the human answers and approves there too.

**The default branch gets nothing but merges.** No step commits on it: ideas, priorities, and
proposals live in the human's notes, and a feature's folder reaches it as a record.

**Never switch the human's checkout to reach a branch.** Write where the branch is checked out, or
in a new worktree, as [starting a feature](projects.md#starting-a-feature) makes one.

## Commits

One commit per step, holding only its files, one per task during the implementation, plus one for a
task's structural step. A [UI iteration](ui.md) has two: its first draft, and the views the human
agreed to. The description is the feature's name for a first version, and what changed after.
Messages follow [Conventional Commits](https://www.conventionalcommits.org/), with one extra type
per workflow step. The scope is the feature's or the change's slug: its folder's name without the
date.

| Type         | Step                                     | Example                                            |
| ------------ | ---------------------------------------- | -------------------------------------------------- |
| `discovery:` | A round of questions, and its research   | `discovery(recurring-tasks): recurring tasks`      |
| `ui:`        | The views of a UI iteration              | `ui(recurring-tasks): first draft of the views`    |
| `spec:`      | Write or revise a spec and its decisions | `spec(recurring-tasks): recurring tasks`           |
| `plan:`      | Write or revise a plan                   | `plan(recurring-tasks): split the store migration` |
| `finish:`    | Replace the folder with its record       | `finish(recurring-tasks): recurring tasks`         |

Code commits use the plan's messages, with the standard types and the same scope:
`feat(recurring-tasks): repeat menu`. A change's code commits use `fix(<slug>):` for a bug and
`feat(<slug>):` for a change. A commit that waits for the human has the block's first line as its
body.

The human's work, committed first by the next step, takes the type of what it answers:
`discovery(<slug>): answer round 01`, `spec(<slug>): approve`, `spec(<slug>): request changes`,
`plan(<slug>): approve`. Its body says who wrote it: "Answered by the human, committed by the next
step." The start's commit is `chore(<slug>): proposal`.

Agents make every commit. A tool that writes the human's files, like `ura`, commits nothing.

The commit type is only a label: the `status` fields and the checkboxes are the source of truth.

## In a session with the human

When the human talks with you, the same habits hold, smaller:

- **Answer short.** What changed, what they must decide, and the next action. One recommendation,
  backed by your work, never "X or Y" for them to sort out.
- **A code change is offered as a change.** When the human asks a session on the default branch for
  a fix or a small change to the code, offer to start it as a [change](change.md#starting-a-change),
  with its own branch and pull request. Start nothing without their yes. Typos, formatting, and
  comments stay in the session.
- **A round asked in the session.** When the human asks for it, ask the round's questions in the
  session instead of a file: the same questions, each with its recommended answer, in small batches.
  There is no `clarifications-NN.md`: the spec carries what they decided, quoting their words, as
  [Spec](spec.md#read-the-humans-words) says.
- **An answer given beside the chat is an answer.** A session host can carry a question, or a
  comment on a passage, in an inbox of its own. What such an answer decides is written in the
  feature's files at once, in the human's words, as one said in the chat: the inbox is no record.
- **Views are changed as the human comments.** In a [UI iteration](ui.md), change the view at once,
  commit nothing per comment, and when they say it is right, set `views.md` approved and commit
  once.
- **A file reviewed live is one revision.** When the human works through a round, a spec, or a plan
  with you in the session, edit it in place as they speak, and commit once, when they say it is
  done.
- **Set a human status only when they say so**: "the spec is approved". See
  [Workflow status](#workflow-status).
