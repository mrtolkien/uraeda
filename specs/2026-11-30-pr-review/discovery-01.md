---
ui: true
---

# Discovery, round 01: PR review mode

## Summary

The proposal asks for a review of the pull request's report, as `ura serve` already has for specs
and plans: the human opens a page, comments on one part, and the comments step carries them out. The
human added in the session that this mode shows in the web UI only while the pull request is open.

The report of a ready pull request is its record, `specs/done/<folder>.md`, which the finish step
writes and whose "What and why" and "Behaviour" the pull request's body repeats. The spec and plan
review has everything the mode needs except two things: a record has no review page, and the
comments step reads the forge's threads alone. No research recap is written: the feature is a reuse
of one mechanism, and the notes hold no matching library or standard.

## Findings

### Libraries

| Piece                      | Candidate                          | Spike (outside the repository) | Verdict                                            |
| -------------------------- | ---------------------------------- | ------------------------------ | -------------------------------------------------- |
| Page, comments, verdicts   | the review page's own code         | read, not run                  | Reuse: it already draws any Markdown file by lines |
| Posting a review to GitHub | `gh api`, already the forge's tool | none: the forge write is Q1.B  | Only if Q1 is B: nothing new to install            |

No library fits a piece the project does not already own.

### Pull request state is known to the core

- `ura serve` reads the pull requests with `gh pr list` and keeps the latest snapshot per
  repository: an open one is `Draft`, `Open`, or `ChangesRequested`, by its branch's name
  ([`pulls.rs`](/crates/core/src/pulls.rs)). A merged or closed one is not in the open list. When
  `gh` fails, the snapshot is `Unavailable` and keeps the last known one for 10 minutes.
- A feature carries its open pull request as `feature.pull_request`, so "only while the pull request
  is open" is a read of data the pages already have.

### The report exists only once the feature is finished

- The finish step replaces the feature's folder with one record, `specs/done/<folder>.md`, in a
  commit of the branch, then marks the pull request ready
  ([finish](/skills/uraeda/references/finish.md)). Before it, the pull request is a draft with no
  record.
- The workspace reads a record as a feature whose only file is `<folder>.md`, of kind `Record`, with
  no worktree and no status ([`record.rs`](/crates/core/src/workspace/record.rs)). The pages locate
  a feature by its folder and its worktree, so a record is not found by them today.

### The comments step reads the forge, not files

- The comments pass runs when the pull request has changes requested, or when the human's message
  asks. It reads unresolved review threads and reviews posted after the last push
  ([implementation](/skills/uraeda/references/implementation.md#comments-on-the-pull-request)).
- `ura next` names `comments` from the forge's `reviewDecision` of `CHANGES_REQUESTED`, in the
  pull-request snapshot only. A review file on disk does not change the step.
- The agent writes nothing on the forge but the pull request and its body.

### How a spec review works today

- The page draws the reviewed file by lines. A comment is anchored to a line range and its nearest
  heading, written in `spec-review.md` next to the file with `verdict: pending`, then `approved` or
  `changes-requested`, and the version reviewed. A write on a page drawn on an older version of the
  file is refused ([`review/routes.rs`](/crates/serve/src/review/routes.rs),
  [review files](/skills/uraeda/references/conventions.md#review-files)).
- Nothing commits: the next agent step commits the human's files first
  ([git decision](/specs/decisions/git.md)).
- The home page lists what waits from files marked `awaiting-human` while the core says the step is
  a human gate ([`waiting.rs`](/crates/serve/src/waiting.rs)). A ready pull request is the step
  `pull-request`, a human gate with no file, so nothing lists it today.

### What GitHub offers for the same review

- A review with comments on lines is one call: `POST /repos/{owner}/{repo}/pulls/{n}/reviews`, with
  `comments` of `path`, `line`, `side`, and `body`, and `event` `REQUEST_CHANGES` to submit it. The
  record is a file the pull request adds, so every line of it is in the diff. It notifies the
  repository's watchers, and rapid creation can hit a secondary rate limit
  ([GitHub REST: reviews](https://docs.github.com/en/rest/pulls/reviews)).
- A pending review can be deleted, a submitted one cannot. The page's `position` is a count down the
  diff, not a line of the file, and `line` and `side` are listed without explanation, so a spike
  against a real pull request would be the plan's first task.

## The code

### Important reads

- [`review/routes.rs`](/crates/serve/src/review/routes.rs) (266 lines) and
  [`review/view.rs`](/crates/serve/src/review/view.rs) (300): the spec and plan page. `reviewed`
  refuses any file but `spec.md` and `plan.md`, and the page's address has `{folder}` and `{file}`.
- [`actions/review.rs`](/crates/core/src/actions/review.rs) and
  [`files/review.rs`](/crates/core/src/files/review.rs): comments, verdicts, and the review file's
  parse and write. The review file names its reviewed file by kind.
- [`waiting.rs`](/crates/serve/src/waiting.rs) (374 lines): `locate` needs a worktree, which a
  record has none of in this read.

### The proposal's path and existing actions

- The human opens the ready pull request's page, selects lines of the report, comments, and sends
  them. The comments pass then reads them. Today the human does this on the forge.
- A page opened after the pull request merged or closed must say so and write nothing.
- A comment written on a version of the record that changed since, by a catch-up or a comments pass,
  is refused as a spec's is.
- Existing: the comments pass makes a commit per comment and updates the record's **Behaviour** in
  place, so the record changes under the review. The review's version check covers it.

### Rules and their owners

- The pull request's state is owned by [`pulls.rs`](/crates/core/src/pulls.rs), and `steps` decides
  the step from it. Showing the mode only while the pull request is open must read it there, never
  copy it into the page.
- The review file's format is owned by `files/review.rs`, and a second reader would copy it.

### Likely changes

- [`crates/core/src/files/review.rs`](/crates/core/src/files/review.rs) and
  [`actions/review.rs`](/crates/core/src/actions/review.rs): a record as a reviewed file.
- [`crates/core/src/steps.rs`](/crates/core/src/steps.rs): a pending review of the record with
  changes requested names the step `comments`, under option A of Q1.
- [`review/routes.rs`](/crates/serve/src/review/routes.rs),
  [`waiting.rs`](/crates/serve/src/waiting.rs), and [`lib.rs`](/crates/serve/src/lib.rs): a route
  for a record, found without a worktree, and a line on the home page that shows only while the pull
  request is open.
- The skill:
  [implementation](/skills/uraeda/references/implementation.md#comments-on-the-pull-request),
  [conventions](/skills/uraeda/references/conventions.md#review-files), and the example.
- Tests that guard what changes: the pull-request and step cases of
  [`pulls.rs`](/crates/core/tests/pulls.rs), and the review page's cases in `crates/serve/tests`.
- Where the review file lives is the spec's: `specs/done/` is globbed for records by the release
  notes ([`xtask/main.rs`](/crates/xtask/src/main.rs)) and by `ura status`, so a second file there
  would read as a record.

## The proposal

### "Report" and "comment a single part"

The proposal says "PR/report". The pull request is the diff and its body, and the report is the
record. A comment "on a single part" fits lines of the report. Comments on the code's diff are the
forge's strength and need a diff view, which no page has.

### "That's the comments step"

The proposal ends by naming the comments step as where the review's comments land. Under option B of
Q1 the step stays as it is. Under A it also reads the review file.

## Worth it and feasibility

The human reviews a pull request about as often as a spec, and today leaves the page for the forge
to do it, where a phone is awkward. The cost is one more review kind to maintain, mostly reused
code. The forge write of option B relies on a response shape that its documentation does not settle
(see the last finding above), so its spike is unverified and would be the plan's first task. No
option relaxes a guard: the page writes a file, or one forge review the human sent.

## Not checked

- Whether GitHub accepts `REQUEST_CHANGES` from the author of the pull request, which is the case of
  a one-person project like this one. It is my recollection that it refuses, not a source read:
  checking needs a real pull request, so it is left to the plan's first task if the human picks B.
