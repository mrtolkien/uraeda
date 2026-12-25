# Due dates

> "A task due Monday stays due Monday, wherever I am."

Due dates are calendar days, like `2026-10-12`, without a time or a timezone.

## Rules

- A due date is a calendar day, never an instant. _So:_ it is stored as `2026-10-12`, and a feature
  that needs "at 3pm" changes this decision first.

## Why

A timestamp at local midnight drifts across a daylight saving change, and the task moves to the day
before. A calendar day has no time to drift.

## Applies to

- `apps/todo/`, and any feature of Todo with dates. Timer has none: once it does, this decision
  moves to the global ones
