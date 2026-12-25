# Specs of two apps

An example of `specs/` in a repository with two apps, Todo and Timer, over one shell of windows,
lists, and keys. It shows where each rule lives, and nothing of a feature: the example beside this
one, `example/specs/`, has every file of a feature.

| File                                                                   | It binds                                   |
| ---------------------------------------------------------------------- | ------------------------------------------ |
| [`CONSTITUTION.md`](CONSTITUTION.md)                                   | both apps and the common code              |
| [`decisions/keyboard.md`](decisions/keyboard.md)                       | both apps: the shell reads the keys        |
| [`apps/todo/CONSTITUTION.md`](apps/todo/CONSTITUTION.md)               | Todo                                       |
| [`apps/todo/decisions/due-dates.md`](apps/todo/decisions/due-dates.md) | Todo: only its code has due dates          |
| [`apps/timer/CONSTITUTION.md`](apps/timer/CONSTITUTION.md)             | Timer                                      |
| [`apps/timer/decisions/keyboard.md`](apps/timer/decisions/keyboard.md) | Timer: an exception to the global keyboard |

A change to the shell reads all six files. A change inside Timer reads four: the two global ones,
and its own two.
