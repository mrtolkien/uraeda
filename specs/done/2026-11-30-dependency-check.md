---
kind: change
finished: 2026-11-30
pull-request: https://github.com/mrtolkien/uraeda/pull/129
---

# Record: Dependency check

> [!NOTE]
>
> The record of a merged change, not instructions to follow. Started on 2026-11-30, finished on
> 2026-11-30, in [its pull request](https://github.com/mrtolkien/uraeda/pull/129). Its full files
> are in git: `git log -- specs/changes/2026-11-30-dependency-check/`.

## What and why

The human asked that agents stop writing code that a library already does well: "Don't reinvent the
wheel". In discovery and before the plan, an agent now checks whether a popular, well maintained
library can do the hard part of the feature. It tries the library in a small spike, "don't fully
assume", and asks the human before a big one.

## Behaviour

- Discovery runs a library check when the feature has a hard piece that many projects need, such as
  a parser or date maths, at every effort, `low` included: the project's own dependencies first,
  then the language's registry, and only popular, well maintained libraries. A feature that is
  internal to the project and not hard runs none.
- The best fit is tried in a spike, a small throwaway experiment in a temporary folder outside the
  repository, on the feature's real inputs.
- A spike is big when its library takes a long download or build, or needs a native toolchain, a
  system package, or an account. The agent asks first: at once in a session, otherwise in the round.
  On the human's yes, the spec step runs it before the spec is written.
- The discovery file then has a **Libraries** finding: each candidate, what its spike showed, and
  whether it fits. `ura check` does not require the section. It chooses nothing: a new dependency is
  a question of the round.
- The plan step checks again each piece the build would write itself, and runs the check for a piece
  the spec added. No library is added for a piece the project owns and keeps simple. A plan that
  adds a dependency no round asked about waits for the human's review.
- A change that adds code the ecosystem already has runs the check too, says what it tried in its
  commit's body, and asks before a new dependency or a big spike.

## Design

The change is wording in the skill, with its template and its example kept in agreement:

- [Discovery](/skills/uraeda/references/discovery.md#libraries-do-not-reinvent-the-wheel) holds the
  check, as a section of its own, with its line in the effort levels, the discovery file's parts,
  and the self-review.
- [Plan](/skills/uraeda/references/plan.md#libraries) holds the second pass, and
  [Spec](/skills/uraeda/references/spec.md#is-the-scope-clear) the run of a big spike the human
  agreed to.
- [Change](/skills/uraeda/references/change.md#investigating) runs the check, and lists a new
  dependency among what a change asks.
- The [template](/skills/uraeda/assets/templates/specs/YYYY-MM-DD-feature-slug/discovery-01.md) and
  the [example](/skills/uraeda/assets/example/specs/2026-10-06-recurring-tasks/discovery-01.md) each
  have the **Libraries** finding. The example's versions and release dates were read on npm on
  2026-11-30.
- [`README.md`](/README.md) and [the `specs/` folder's page](/docs/specs-folder.md) each say it in
  one sentence.

## Gotchas

- **The check is a section, not a bold paragraph**: a bold paragraph has no anchor, and `ura check`
  does not follow the anchors of links inside `skills/uraeda/references/`. The first version's four
  links to the check reached nothing, and every check passed.
- **The reason for the check is the code the project must maintain**, not code the human must read.
  The human said in the session that maintainability and quality are the goal, not readability by a
  human, though "they often go hand in hand". `SKILL.md` says so under what the work is judged on,
  as does the code-quality reference, and a technical user is one who "can read code".
- **The finding says what fits, and the round chooses**: the discovery file's own rule is "do not
  recommend or choose here", so the table's last column is "Fit", not a verdict.

## Changes after approval

- The human asked in the session, after the first finishing commit, that a new dependency is always
  asked, with discovery as the place that finds it. A plan that adds one no round asked now waits.
- The human asked that the skill's wording names maintainability and quality as the goal for code,
  not readability by a human.
- The human asked in the session to remove the `icon` field of decisions, which nothing draws any
  more. `ura check` reports it as an unknown field, so a project's decisions lose the line.
- The human asked in the session for a shorter skill, as it is "not made to be human-readable". A
  trim that removes no rule made `SKILL.md` and its 14 references 1.8% shorter: they are mostly
  rules, tables, and examples. A review of the trim restored 18 qualifiers it had lost.
- The human said in the session that a library is not looked for every time: "Most of the features
  are fully internal and not that hard." The check runs only for a hard piece that many projects
  need, and the discovery's **Libraries** section is optional, where it was required in round 01.
