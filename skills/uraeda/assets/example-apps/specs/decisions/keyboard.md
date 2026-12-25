# Keyboard

> "Everything I can click, I can do with a key, and it's the same key in both apps."

The shell reads the keys, and each app gives it the list of its actions.

## Rules

- Every action has a key, declared in the shell's one list. _So:_ a button that a feature adds comes
  with its key, and the list of keys shows it.
- A key does the same kind of thing in every app. _So:_ `n` makes a task in Todo and a timer in
  Timer, and never means "next".

## Why

The human goes from one app to the other all day. A key that changes meaning makes them delete
something they wanted to open.

## Applies to

- `shell/`, and every feature that adds an action to an app
