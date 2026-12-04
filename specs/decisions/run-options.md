# Run options

> "I want to be able to select models per step for the workflow still"
>
> "Make it only one review at the end by default, except if the user asks for more"
>
> "let's drop parallel implementers in uraeda, just do it all in the master session"
>
> "small, very inconsequential bugfixes for niche corner cases can be run as _fixes_ and not part of
> the feature itself"

Said of what any tool that runs the workflow must keep. A step is one stage of the workflow that an
agent runs, as the spec or the build. Its pick is what it runs on: an agent, a model, and an effort,
the model's depth of reasoning. `ura` runs no agent: the session host, or the human, starts each
session, and `ura next` tells it the pick.

## Rules

- The human picks how each step runs: its agent, model, and effort, and which steps share a session.
  The picks are in the settings file, which `ura serve`'s settings page edits, and `ura next` prints
  the step's. _So:_ steps share a session only where the human joined them: the plan starts in a new
  session unless they join it, and a step with no pick runs on the session's own.
- One session builds every task, on the build step's pick, in the feature's worktree. No sub-agent
  writes code. _So:_ there is no pick for implementers, a plan has no waves, and a fix found by a
  review is made by the session that built the task.
- The build's reviewers run on their own picks, as sub-agents, which the session host starts when it
  can run an agent on a pick. _So:_ an agent whose session host cannot start a session on the
  reviewers' pick uses its own sub-agents, and says so in the pull request.
- The branch is reviewed once, at the end, in one round. Its critical and important findings are
  fixed on the branch, and its minor ones wait in the project's list of fixes, or are dropped. _So:_
  the fix commits get no second review, unless the human asks or a fix rewrote a risky task. A task
  is reviewed before that only when the human asks for more reviews, or when the plan marks it as
  risky for the tasks built on it. _So:_ there is no setting for when reviews happen.

## Why

Some steps need a stronger model or a clean context, others a cheaper one. Tasks built at the same
time by sub-agents each made choices the others could not see: their fixes and merges took longer
than the building. The picks stay out of git, as [Settings](settings.md) says, an exception to the
constitution's "git and plain text first": a cloned repository would otherwise pick the models the
human pays for. History: [Run options](../done/2026-11-08-run-options.md).

## Alternatives considered

- Implementers as sub-agents, each building a task of a wave in its own worktree, on a pick of their
  own: what the build did until 2026-12-04. A feature took 7 to 15 hours, of which the tasks took
  about a third.
- Changing the model between a session's turns, as Claude Code and Codex allow: one session per
  feature, but the model drifts under its runs.
- Sub-agents started by Uraeda's own server, each as a session on its role's pick, with the agent's
  own sub-agent tool turned off, the 2.x way: a pick no agent could override, but a server that runs
  agents, which Uraeda light removed.

## Applies to

- The settings in [`crates/core/`](/crates/core/), `ura next` in [`crates/cli/`](/crates/cli/), the
  settings page in [`crates/serve/`](/crates/serve/), and the skill's guidance on sessions,
  sub-agents, and reviews
