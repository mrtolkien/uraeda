---
status: awaiting-human
revision: 1
clarifications: 1
risk-tier: medium
plan-review: false
---

# Spec: PR review mode

> [!IMPORTANT]
>
> Spec to review, about 10 minutes.
>
> - You approve a page for the report of an open pull request, where you comment on lines and send
>   them to the agent, as you do for a spec.
> - Read as: "the report" is the feature's record, never the code's diff. The other reading, a diff
>   view with line comments, would be a second feature.
> - Your comments wait in one file on the branch, `specs/pr-review.md`. The comments pass reads it,
>   carries the comments out, and deletes the file, so it never merges.
> - A pull request you review here is asked for changes by this file, not by the forge: the forge's
>   own "changes requested" is not needed, and is not set.
> - No decision is created or changed. The plan's first task checks that `ura check` accepts the new
>   file.

The mode lets you review a ready pull request's report in `ura serve`, from a phone too. It shows
only while the pull request is open. See the [proposal](proposal.md), the
[discovery](discovery-01.md), the [clarifications](clarifications-01.md), and the [views](views.md).

## Decisions

No decision is created, changed, or removed.

Relied on:

| Decision                                       | What it means for this spec                                |
| ---------------------------------------------- | ---------------------------------------------------------- |
| [Git](../decisions/git.md)                     | the page writes a file, and the next agent step commits it |
| [Compatibility](../decisions/compatibility.md) | no upgrade path: the review file has one format            |

## User stories

### US1: Comment on the report of an open pull request (P1)

You open the pull request's page from the home page, tap a passage of the report, and write what is
wrong. Your comments are saved as you write them. You press "Send the comments", with a word for the
agent if you like, and the agent's comments pass runs next.

Agreed in the session on 2026-11-30:

[The report page](mockups/record-review.html)

Key scenarios:

1. **Given** the open pull request #31 of "Recurring tasks" with its record, **When** you comment on
   lines 12 to 14 of the record and press "Send the comments", **Then** `specs/pr-review.md` holds
   comment C1 on those lines under their heading, and `verdict: changes-requested`.
2. **Given** a page with no comment, **When** you press "Send the comments", **Then** nothing is
   written, and the page says that a comment is needed first.

More scenarios:

1. **Given** a comment you are still typing, **When** you press "Send the comments", **Then** it is
   refused until the comment is saved or emptied, as in a spec's review.

### US2: Show the mode only while the pull request is open (P1)

The home page lists "Pull request to review" for a feature whose pull request is open and whose
record is on its branch. Once the pull request merges or closes, the entry is gone and the page says
that nothing can be saved.

Agreed in the session on 2026-11-30:

[What waits on you](mockups/home.html)

[The page once the pull request is closed](mockups/closed.html)

Key scenarios:

1. **Given** an open pull request with its record, **When** you open the home page, **Then** the
   first card of that feature says "Pull request to review".
2. **Given** that pull request is merged, **When** you reload the report's page, **Then** it says
   that nothing can be saved, and shows no button.
3. **Given** a draft pull request with no record yet, **When** you open the home page, **Then** it
   lists no pull request to review.

More scenarios:

1. **Given** `gh` is signed out, **When** you open the home page, **Then** no pull request is
   listed, since its state cannot be known.

### US3: The agent carries the comments out (P1)

`ura next` names the step `comments` for a branch whose `specs/pr-review.md` has changes requested.
The comments pass reads the file as it reads forge threads, applies each comment in a commit of its
own, and deletes the file in its last commit.

Key scenarios:

1. **Given** a committed `specs/pr-review.md` with two comments, **When** the agent runs `ura next`,
   **Then** it names `comments` with the file as its input.
2. **Given** the comments pass has made both changes, **When** it ends, **Then** the file is deleted
   in the pass's last commit, and the pull request is marked ready again.

## Architecture

The core already reads the review files of a spec and a plan. This feature adds the record as a
third reviewed file, with one review file for the branch.

- **The review file** is `specs/pr-review.md`, with the format of `spec-review.md`. It names the
  record it reviews, `specs/done/<folder>.md`. A branch has one pull request, so it has one file.
- **The core** reads and writes it with the review code that exists, and its step logic says
  `comments` for a record whose file has changes requested, even when the forge shows none.
- **The page** is the spec review's page for a file found without a worktree: the record is read in
  the feature's checkout. Its verdict section has one action. Its address is
  `/{repo}/{folder}/review/record`.
- **The open pull request** is read from the snapshot of [`pulls.rs`](/crates/core/src/pulls.rs),
  never copied: the home page and the page's writes both ask it.
- **The skill** says in the comments pass where the file is and that the pass deletes it, and the
  conventions list it among the review files.

Tradeoffs:

- The forge shows none of your comments, so people and bots on the pull request do not see them.
- A second place for the comments pass to read, beside the forge's threads.

## Edge cases

| Importance | Situation                                                  | What happens                                                   |
| ---------- | ---------------------------------------------------------- | -------------------------------------------------------------- |
| High       | The record changed since the page was drawn, by a catch-up | A save is refused with "This file changed since you opened it" |
| High       | The pull request merged while you wrote                    | A save is refused, and the page says that nothing can be saved |
| Normal     | The agent finds an uncommitted `specs/pr-review.md`        | It commits it first, unchanged, then runs the comments pass    |
| Niche      | Two comments on the same lines                             | Both are kept, numbered in the order written                   |

## Success criteria

- **SC-001** (time to send): from the home page to a sent comment takes three taps and the typing.
- **SC-002** (no write when closed): no write succeeds on a merged or closed pull request.

## Assumptions

The points settled in the clarifications, [to check](clarifications-01.md#check-these) and
[without the human](clarifications-01.md#settled-without-the-human), hold as written there. Your
answers were "A" to [Q1](clarifications-01.md#q1-where-do-the-comments-go) and "A" to
[Q2](clarifications-01.md#q2-what-can-you-comment-on). Settled while writing this spec:

- **The file's place** is `specs/pr-review.md`, since `specs/done/` is read as a list of records by
  the release notes and by `ura status`. See [the discovery](discovery-01.md#likely-changes).
- **A change's pull request** is reviewed the same way, with its record in `specs/done/`.

## Constitution check

| I. Humans stay in control | II. Git and plain text first | III. Asynchronous by default | IV. Review effort | V. Tools are optional |
| ------------------------- | ---------------------------- | ---------------------------- | ----------------- | --------------------- |
| ✅                        | ✅                           | ✅                           | ✅                | ✅                    |

## Risk tier

**Medium**: it changes how the step of a branch with an open pull request is decided, but stores no
data users already have.
