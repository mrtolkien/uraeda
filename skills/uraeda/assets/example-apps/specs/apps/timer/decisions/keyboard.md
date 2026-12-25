# Keyboard in Timer

> "In Timer, Space is start and stop. Nothing else, ever. I hit it without looking."

An exception to the global [keyboard](../../../decisions/keyboard.md), where a key does the same
kind of thing in every app: Space opens the selected row in Todo.

## Rules

- Space starts or stops the timer in view, whatever is selected. _So:_ a list of past timers opens a
  row with Enter alone.

## Why

A person starts a timer while they do something else, with their eyes on it and not on the screen.

## Applies to

- `apps/timer/`, and every feature that adds a key to Timer
