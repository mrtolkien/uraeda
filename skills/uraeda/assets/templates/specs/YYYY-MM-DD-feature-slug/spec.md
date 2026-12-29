---
status: awaiting-human
revision: 1
clarifications: [latest round included: 1]
risk-tier: [low | medium | high]
plan-review: false
---

# Spec: [Feature name]

> [!IMPORTANT]
>
> Spec to review, about [M] minutes.
>
> - You approve [what users get, and what cannot be undone, in one sentence].
> - Most open to dispute: [the choice they are most likely to want otherwise].
> - [On a revision only: what changed since their last review]
> - [Only when there is one: a relaxed guard as what an attacker could do, a cost, a `medium` or
>   `high` risk tier with its reason, and whether the plan waits for their review]

## Your review

[Optional, from revision 2 on: one item per comment of the last review, with its answer.]

- **C1** ([the comment in a few words]): [done | declined]. [What was done, or why not.]

## What changes

**[The first story's title.]** [What people see, press, read, or lose that differs from today.]

[[State](/path/to/Component.stories.tsx#State) or [Screen](mockups/screen-name.html): UI work only,
the mockup of what the paragraph above says, alone in its paragraph]

**[The next story's title.]** [The same.]

## Decisions

[Optional: each decision the spec creates, changes, or removes, with every rule that changes. Leave
the section out when there is none.]

- **New: [[Topic]](../decisions/decision-topic.md)**. "[The human's exact words.]" [The rule, no
  stronger than those words. How far it holds, when they said it or it is hard to undo.]
- **Changed: [[Topic]](../decisions/decision-topic.md)**. "[Their words.]" [The rule as it now
  reads, and what it was.]
- **Removed: [Topic]** (`decision-topic.md`). [Why it goes.]

## Chosen for you

- **[What you chose, as what happens to people.]** [What lost, and what each costs.]

## Unproven

[Optional: what the spec relies on and nobody has seen work.]

- **[What is not known.]** [What was tried. What happens to people if it fails.]

## For the build

From the [proposal](proposal.md), the [discovery](discovery-01.md), and the
[clarifications](clarifications-01.md). The decisions this spec relies on:

| Decision                                  | What it means for this spec |
| ----------------------------------------- | --------------------------- |
| [[Topic]](../decisions/decision-topic.md) | [how the spec follows it]   |

## User stories

### US1: [Title] (P1)

Why this priority: [only when the order is not obvious]

Key scenarios:

1. **Given** [state], **When** [action], **Then** [outcome]

[Optional: the rarer scenarios. Leave out the paragraph and its list when there are none.]

More scenarios:

1. **Given** [state], **When** [action], **Then** [outcome]

## Replaced behaviour

[Optional: each behaviour the spec replaces, in bold, with the tests that guard it. Leave the
section out when nothing is replaced.]

- **[The behaviour replaced.]** Guarded by [the tests that guard it].

## Architecture

[The chosen approach in a few sentences, and why it fits. Links to the decisions and discovery
topics behind it.]

- **[Unit]** [what it does, and the rules it owns].

Tradeoffs:

- [A cost the approach accepts]

## Edge cases

| Importance                | Situation       | What happens        |
| ------------------------- | --------------- | ------------------- |
| [High \| Normal \| Niche] | [The situation] | [What happens then] |

## Success criteria

- **SC-001** ([measure in a few words]): [Measurable outcome]

## Assumptions

The points settled in the clarifications, [to check](clarifications-01.md#check-these) and
[without the human](clarifications-01.md#settled-without-the-human), hold as written there. [Link
each section the round has. A feature that is only a look has no round: link its views instead,
[views](views.md).] Settled while writing this spec:

- [Each point you settled yourself, in a sentence, with a link to its source]

## Constitution check

| I. [Principle] | II. [Principle] |
| -------------- | --------------- |
| ✅             | ✅              |

[A line per tension, its principle's cell reading ⚠️ instead.]

## Risk tier

**[Tier]**: [one-line reason]

## History

[Optional: the records of earlier reviews, oldest last.]

> [!NOTE]
>
> Changes requested on [YYYY-MM-DD]: [what was asked].
