# Several apps in one repository

A monorepo can hold several apps over common code: a chat app and a notes app on one shell. Some
rules bind them all, and some bind one app alone. This page says where each rule lives, and which
ones to read. A repository with one app needs none of it: its `specs/` has no `apps/` folder.

## The layout

```sh
specs/
  CONSTITUTION.md           # optional: the principles of every app and of the common code
  decisions/                # global: they bind every app and the common code
  ui/                       # global guides: how every app's views look and behave
  guides/                   # global guides of other areas
  apps/
    todo/                   # one folder per app: what binds this app alone
      CONSTITUTION.md       # the app's principles, by priority
      decisions/
      ui/
      guides/
    timer/
      CONSTITUTION.md
      decisions/
  2026-10-06-recurring-tasks/  # features, changes, and records stay together
  changes/
  done/
```

An app's folder has the app's short name, the one people say. Its files are written from the same
templates as the global ones. A folder with nothing in it is not created.

Features, changes, and records are never split by app: one feature can change the common code for
two apps, and one history says what shipped. A proposal's note may name its apps among
[its tags](notes.md#proposals-and-priorities). Without them, the code that the feature touches says
which. The spec names them, in its constitution check.

The [example](../assets/example-apps/specs/README.md) is two small apps over one shell.

## Where a rule goes

**The place of the code decides.** Ask which code the rule governs:

- **Code that more than one app uses**, like a shell, a design system, or a sync library: the rule
  is global. So are the rules on tests, tools, and code quality.
- **Code of one app**: the rule is in that app's folder.
- **Both**: split it. Each part goes to its place, with the human's words that belong to it, and the
  app's part links the global one.

When a second app starts to use the code of one, its rules move up with it, in the same feature.
Moving a rule keeps its words. Making it bind an app that it did not bind before is a change of a
decision, which the human approves with the spec.

## What to read

Read the global files, then those of **each app that the work can reach**, wherever a step says to
read the constitution, the decisions, or the guides:

- work inside one app reads the global files and that app's;
- work on common code reads the files of every app that uses it, since a change there reaches them
  all.

Read the same folders again when you [catch up](implementation.md#catch-up-with-the-default-branch)
with the default branch. The spec's constitution check has one row for each constitution read, and
names the apps.

## When rules meet

- **A global rule binds every app.** An app's rule may ask for more, and never for less.
- **An exception is the human's.** It is written in the app's decision, and names the global rule it
  leaves and the human's words that allow it. An agent that needs one asks in a round.
- **The global constitution wins over an app's.** Without a global one, common code respects the
  constitution of every app that uses it. When two of them cannot both hold, stop and ask the human:
  each orders its principles for its own app, so neither ranks over the other.
- **Common code that must differ in one app takes an option**, whose default keeps the other apps as
  they are.

## Moving to this layout

When the human asks for it, as a [change](change.md) of its own with nothing else in it, since other
branches edit the same files:

1. Sort each decision and guide by the code that its **Applies to** names. Read a file in full
   before you move or split it: its rules may govern more than its title says.
2. Move with `git mv`, so that its history follows. Keep every quote as it is.
3. Ask the human which app the constitution belongs to, when it was written before the second app.
   Only they decide it, and only they write a new one.
4. Update every link in the same commit: other files of `specs/`, the records, the code's comments,
   and the project's agent instructions.
5. In the project's agent instructions, name the apps, their code, and the common code. An app's own
   code folder may hold instructions that point at its rules.
