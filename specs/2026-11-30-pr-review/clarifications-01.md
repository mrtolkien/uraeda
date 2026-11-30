---
status: awaiting-human
---

# Clarifications, round 01: PR review mode

> [!IMPORTANT]
>
> 2 questions, about 5 minutes.
>
> - Verdict: worth building as proposed, as a review of the pull request's report, written like a
>   spec's.
> - The choice that lasts is where the comments are kept: in a file on the branch, or on the forge.
> - Check the four points below: how the mode appears only while the pull request is open, and what
>   the human can send.

## Context

### Goal

The [proposal](proposal.md) asks for "PR/report review", the same way specs are reviewed, "where
it's easy to comment a single part", and "that's the comments step". You added that the mode shows
in the web UI only while the pull request is open. I read it as a page for a ready pull request's
report. You comment on lines and send them, and the comments pass carries them out.

### Today

You review a ready pull request on the forge, where it is awkward on a phone. `ura serve` lists no
pull request, and the comments pass reads only the forge's threads. The report is the feature's
record, which the finish step writes.

### Scope

The report of a finished feature or change, while its pull request is open. The code's diff stays on
the forge.

### Sources

- The review page, the pull-request snapshot, and the comments pass, read in the code and the skill.
- GitHub's REST page on reviews.
- What the questions rely on is in [discovery](discovery-01.md).

## Check these

- **The mode shows only while the pull request is open.** The home page lists "Pull request to
  review" and the page opens for an open pull request that has its report. Once the pull request
  merges or closes, the page says so and writes nothing. When `gh` is signed out, nothing shows,
  since the state cannot be known. See
  [pull request state](discovery-01.md#pull-request-state-is-known-to-the-core).
- **You send one thing: your comments.** There is no approve button: you merge on the forge, and no
  tool merges. Sending needs at least one comment, and the agent's comments pass runs next.
- **The comments pass removes the review once it carries it out**, so a review never merges into the
  default branch.
- **A catch-up or a pass that changes the report** stops an open comment from saving, as for a spec.
  Nothing is saved, and you reload the page to see the new text.

## Q1: Where do the comments go?

A spec's review is a file next to the spec, which the next agent step commits. The pull request's
review could be the same, or a review posted on the forge. GitHub takes a whole review with line
comments in one call, and the comments pass already reads reviews posted there. More in
[discovery](discovery-01.md#what-github-offers-for-the-same-review).

Why it matters: it decides whether the comments pass changes and whether other people and bots on
the pull request see your comments.

- **A (recommended). Write a review file on the branch, like `spec-review.md`. The comments pass
  reads it.**
  - [pro] it works offline, on a phone, and without `gh` signed in for writing.
  - [pro] it follows the git decision: pages write files, and agents commit.
  - [con] the forge shows none of it, and the comments step must read a second place.
- **B. Post one review on the forge with `gh`, and the comments pass reads it as it does today.**
  - [pro] your comments are on the pull request, where others see them, and the pass is unchanged.
  - [con] a page would write on the forge, which no page does now.
  - [con] GitHub may refuse changes requested from the pull request's own author, which you are in
    this project, and the call's line positions are unverified.

**Answer:**

## Q2: What can you comment on?

The report is a few sections: what and why, behaviour, design, questions, and changes after
approval. The code's changes are another thing: a diff, which no page draws.

Why it matters: a diff view is as big as the rest of the feature put together.

- **A (recommended). The report only.**
  - [pro] the report is where the proposal's "single part" fits, and it is cheap on the same page.
  - [con] a comment on a line of code is still written on the forge.
- **B. The report and the code's diff.**
  - [pro] one page for the whole review.
  - [con] a diff view with per-line comments is a second feature, and the forge does it better.

**Answer:**

## Settled without the human

- **The report is the record**, `specs/done/<folder>.md`, for a feature and a change alike.
- **A pull request still a draft shows nothing**, because it has no record until the finish step.

**Notes:**
