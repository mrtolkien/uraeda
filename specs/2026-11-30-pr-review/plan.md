---
status: auto-approved
spec-revision: 1
---

# Plan: PR review mode

**Goal:** a page of an open pull request's report, where the human comments and sends their comments
to the agent, in `ura serve`.

**Architecture:** the core reads `specs/pr-review.md` of a finished feature and names the comments
step when it asks for changes. The core's report actions write the file, and the serve page reuses
the spec review's page and script. The serve pages read the pull requests with `gh`, at most every
30 seconds. See the [spec's architecture](spec.md#architecture).

**Spec:** [spec.md](spec.md)

## Review focus

1. **A sent review the agent has not handled** must refuse new comments. Task 1.
2. **A pull request that merged or closed** refuses every write. Task 2.

## Global constraints

- The page writes files and commits nothing: [Git](../decisions/git.md).
- A finished feature's folder is its record, so the review file lives outside it: `specs/done/` is
  read as a list of records.

## Test map

Tests run on temporary git repositories made with the git CLI, and `gh` is replaced by the snapshot
of pull requests the tests give the core.

| Spec                                | Task | Test                                                                     |
| ----------------------------------- | ---- | ------------------------------------------------------------------------ |
| US1 1, 2; Review focus 1            | 2    | `crates/serve/tests/report.rs`, the page sends comments, commits nothing |
| US2 1, 2, 3                         | 2    | `crates/serve/tests/report.rs`, listed while open, and not once closed   |
| US3 1; edge case: uncommitted file  | 1    | `crates/core/tests/pulls.rs`, a review that asks for changes             |
| US3 2                               | 3    | none: the comments pass is the skill's, run by an agent                  |
| US2 "gh signed out"; SC-001, SC-002 | 2    | covered by the same tests; SC-001 is by use                              |

## Waves

1. Tasks 1, 2 and 3 in order, each building on the one before.

---

## Task 1: The review file and the step it names

**Files:**

- Create: `crates/core/src/actions/review/report.rs`
- Modify: `crates/core/src/steps.rs`, `crates/core/src/workspace.rs`,
  `crates/core/src/workspace/read.rs`
- Test: `crates/core/tests/pulls.rs`

**Interfaces:**

- Produces: `PR_REVIEW_PATH`, the report actions `comment`, `edit`, `remove`, `request_changes`, and
  `Feature::pr_review_asks_changes`.

- [x] **Tests**
- [x] **Implement**
- [x] **Validate and commit**

## Task 2: The report's page and its card

**Files:**

- Create: `crates/serve/src/review/report.rs`
- Modify: `crates/serve/src/waiting.rs`, `crates/serve/src/review/view.rs`,
  `crates/serve/src/lib.rs`, `crates/serve/assets/ura.js`
- Test: `crates/serve/tests/report.rs`

**Interfaces:**

- Consumes: Task 1's actions.
- Produces: `/{repo}/{folder}/review/record`, its `comment` and `verdict`, and `Ask::PullRequest`.

- [x] **Tests**
- [x] **Implement**
- [x] **Use it**

Driven on the sandbox by HTTP: the card, the page, a comment, and a send.

- [x] **Validate and commit**

## Task 3: The skill and the documentation

**Files:**

- Create: `skills/uraeda/assets/templates/specs/pr-review.md`
- Modify: `skills/uraeda/SKILL.md`, `references/implementation.md`, `references/conventions.md`,
  `references/change.md`, `docs/cli.md`, `specs/README.md`

**Interfaces:**

- Consumes: the file's format, from Task 1.

- [x] **Implement**
- [x] **Validate and commit**
