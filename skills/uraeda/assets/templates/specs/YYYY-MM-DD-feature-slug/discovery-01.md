---
ui: [true when the views need a step of their own; false for a small UI change or none]
round:
  [Optional: none, when the feature is only a look and asks no round. Remove the line otherwise.]
---

# Discovery, round [NN]: [Feature name]

## Why this round

[Optional, later rounds only: what triggered this round, with a link to it. Remove this section in
round 01.]

## Summary

[What this kind of feature usually looks like, in a few sentences, and what the proposal asks for
within that range. What the code has today, and what is in the way. [Optional: the research recap's
name in the human's notes, `projects/<repository>/research/<folder>-research.md`.]]

## Findings

### [A finding a question or a settled point rests on]

- [What was found, in a few lines, with its source: the page read, never the wiki](https://...)

### Libraries

[Optional: only when the feature has a hard piece that many projects need, such as a parser or date
maths. One line per such piece: the candidate, its version and last release, what its spike showed
on the feature's real inputs, and whether it fits, with the reason. A library that was read and does
not fit is a line, and so is "no maintained library does X". A big spike that waits for the human's
yes says so. Choose nothing here: the choice is a question or a settled point of the round.]

| Piece   | Candidate                     | Spike (outside the repository) | Fit                     |
| ------- | ----------------------------- | ------------------------------ | ----------------------- |
| [Piece] | [Name, version, last release] | [What it did on the real data] | [Fits, or not, and why] |

## The code

### Important reads

- [File or folder](/path): [what it showed, and what is in the way: a function or file over the
  project's limits, a responsibility tangled with another]

### The proposal's path and existing actions

- [Optional from round 02 on: each step of the proposal's user path, and each existing action that
  meets the feature (undo, delete, uncheck, edit, empty fields): what happens today, and what
  changes with the feature]

### Rules and their owners

- [Optional, when the feature touches a rule of the code: each rule, the code that owns it, with a
  link, and every place that copies it]

### Likely changes

- [`path`](/path): [what changes, and why. Under every option, or "with option [X] of the question
  it depends on"]
- [Optional: each test that guards behaviour the feature changes, by file and name]

## The proposal

[Optional from round 02 on: what in the proposal cannot be met as written, one section each.]

### [Constraint, ambiguity, or gap]

[What the proposal says, what was found, and why they do not fit.]

## Worth it and feasibility

[Optional: what the feature gives against what it costs. The outside behaviour it relies on: each
checked, with how, or, when no experiment in reach can settle it, unverified, with why and what the
plan must check first. Each guard an option relaxes, as what an attacker could then do. Left out
when the feature is small and relies on nothing new.]

## Not checked

- [What was searched for and could not be found or reached]
