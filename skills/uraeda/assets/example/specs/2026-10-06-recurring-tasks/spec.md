---
status: approved
revision: 2
clarifications: 1
risk-tier: high
plan-review: true
---

# Spec: Recurring tasks

> [!NOTE]
>
> Approved on 2026-10-09.
>
> - You approve tasks that repeat from a menu, a custom screen, or the end of their title, and an
>   upgrade of every saved due date with no way back.
> - Most open to dispute: a repeat phrase is read in every title, a new task's too. You said "when
>   editing the task's title".
> - Since your review: "weekends" joins the menu, and the undo stays 5 seconds.
> - Risk tier `high`, because of the upgrade: the plan waits for your review.

## Your review

- **C1** (add weekends): done. "Weekends" follows "Weekdays" in the menu, and a title takes "every
  weekend".
- **C2** (undo too short): done. The undo now stays 5 seconds, in the task row.

## What changes

**Make a task repeat.** The edit panel gets a repeat menu: Never, Daily, Weekdays, Weekends, Weekly,
Monthly, Yearly, Custom. "Weekly" takes its day from the due date, and the menu then reads "Every
week on Monday".

[Repeat menu, open](/src/tasks/RepeatMenu.stories.tsx#Open)

**Complete a repeating task.** Its box never stays checked. The row says "Next: Monday 12", with an
"Undo" button. When the save fails, the task keeps its date, and the row says "Could not save".

[Repeating task, completed](/src/tasks/RepeatMenu.stories.tsx#Completed)

**Repeat on a custom schedule.** "Custom" opens a screen of its own: every N days, weeks, months, or
years, and for weeks, on which days. Choosing Mondays and Thursdays for a task due Tuesday moves its
due date to that Thursday at once.

[Custom repeat screen](/src/tasks/RepeatMenu.stories.tsx#Custom)

**Type a repeat in the title.** "Water the plants every monday", typed on a Thursday, is saved as
"Water the plants", due Monday. A task that was due another day moves to that Monday too. A phrase
the app does not know, "every so often" or "every 2 years", stays in the title, and nothing says
that it was not understood.

## Decisions

- **New: [Repeating tasks](../decisions/repeating-tasks.md)**. "We're a todo app, not a calendar." A
  repeating task is one task, whose due date moves when it is completed, and the app keeps no
  history of completions. Statistics added later would start from nothing.
- **New: [Due dates](../decisions/due-dates.md)**. "A task due Monday stays due Monday, wherever I
  am." A due date is a calendar day, for every feature with dates, and one module does all the date
  arithmetic. Reminders, next in your priorities, need a field of their own for "at 3pm".

## Chosen for you

- **Saved due dates are rewritten once, with no way back.** Keeping the old dates beside the new
  ones would allow a return, and leave two dates per task that can disagree. A saved date that
  cannot be read is removed and logged, and its task stays, without one.
- **A phrase is read when a task is created too**, as in Todoist. Read on edits alone, a new "Water
  the plants every monday" would keep its words, and repeat only once someone edits it.
- **A title loses a phrase you meant as words.** "Plan every week" becomes "Plan", repeating weekly.
  Asking first would put a question on the fastest path.
- **Moving a due date by hand moves the schedule.** A monthly task moved from the 5th to the 8th
  stays on the 8th. Coming back to the 5th would need a second kind of move, "only this time".
- **Titles read English only**, whatever the browser's language. Each other language needs its own
  list of phrases.
- **The undo scrolls away with its row.** A message at the bottom of the screen would stay in sight,
  and would be the app's first.

- **The rules are the app's own, not iCalendar's**, the format that calendars exchange. The library
  that reads it had no release in almost three years. An export to a calendar, later, would have to
  translate every rule.

## Unproven

- **How often a title ends in such a phrase by accident.** The app collects no usage data, so nobody
  knows. If it is common, people find words missing from their titles, and the app has to ask first
  after all.

## For the build

From the [proposal](proposal.md), the [discovery](discovery-01.md), and the
[clarifications](clarifications-01.md). The mockups are the [views](views.md) agreed on 2026-10-08.
The decisions this spec relies on:

| Decision                                       | What it means for this spec                                        |
| ---------------------------------------------- | ------------------------------------------------------------------ |
| [Task storage](../decisions/task-storage.md)   | the `repeat` field and the new due date format come with upgrade 2 |
| [UI components](../decisions/ui-components.md) | the menu uses `Select`, and the custom screen is built here        |
| [Preview](../decisions/preview.md)             | the mockups are stories of the real components, one per state      |

## User stories

### US1: Make a task repeat (P1)

Key scenarios:

1. **Given** an open task due Monday the 5th, **When** the user opens the repeat menu and picks
   "weekly", **Then** the task repeats every Monday, and shows the repeat icon in the list.
2. **Given** an open task without a due date, **When** the user picks "weekly", **Then** its due
   date becomes today, and it repeats on today's day of the week.

More scenarios:

1. **Given** a repeating task, **When** the user picks "never", **Then** it stops repeating, keeps
   its due date, and loses the icon.

### US2: Complete a repeating task (P1)

Key scenarios:

1. **Given** a weekly task due Monday the 5th, **When** the user completes it on Thursday the 8th,
   **Then** it stays in the list, not done, due Monday the 12th.
2. **Given** a repeating task just moved from the 5th to the 12th, **When** the user clicks undo
   within 5 seconds, **Then** it is due the 5th again.

More scenarios:

1. **Given** a weekly task due Monday the 5th, **When** the user completes it on Monday the 5th,
   **Then** it is due Monday the 12th.
2. **Given** a weekly task due Monday the 5th, **When** the user completes it on Wednesday the 14th,
   **Then** it is due Monday the 19th: the 12th is already past.

### US3: Repeat on a custom schedule (P2)

Why this priority: you need weekdays against weekends, and intervals like "every 2 weeks"
([how users pick a repeat](clarifications-01.md#q1-how-should-users-pick-when-a-task-repeats)).

Key scenarios:

1. **Given** a task due Monday the 5th, **When** the user sets "every 2 weeks", **Then** completing
   it moves it to Monday the 19th.
2. **Given** a task due Monday the 5th, set to repeat on Mondays and Thursdays, **When** the user
   completes it on Monday, **Then** it is due Thursday the 8th.

More scenarios:

1. **Given** a task due Tuesday the 6th, **When** the user sets it to repeat on Mondays and
   Thursdays, **Then** its due date moves to Thursday the 8th, the first chosen day from its due
   date.

### US4: Type a repeat in the title (P3)

Key scenarios:

1. **Given** a new task, **When** the user saves the title "Water the plants every monday" on
   Thursday the 8th, **Then** the title is "Water the plants", it repeats every Monday, and it is
   due Monday the 12th.
2. **Given** a task, **When** the user saves the title "Read every so often", **Then** the title is
   unchanged, and nothing repeats.

More scenarios:

1. **Given** a task due Wednesday the 7th, **When** the user edits its title to "Call mom every
   monday", **Then** the title is "Call mom", and it is due Monday the 12th.
2. **Given** a task without a due date, **When** the user saves the title "Call mom every 2 weeks"
   on Thursday the 8th, **Then** the title is "Call mom", it is due today, and repeats every 2
   weeks.

## Architecture

A repeating task stays a normal task with a repeat rule. Rules are plain data with pure functions,
so the menu, the custom screen, and the title parser all make the same rule. With calendar days,
next dates have no timezone to get wrong. See the [discovery](discovery-01.md#dates-in-javascript).

- **Date helpers** compute on calendar days, in `src/lib/dates.ts`, and own all date arithmetic.
- **Repeat rules** hold the presets, the next due date, and the title parser, in
  `src/lib/repeat.ts`.
- **The task store** completes tasks, sets repeats, and runs the one-time upgrade of saved due
  dates.
- **The edit panel, the custom screen, and the task row** show the menu, the custom rule, the icon,
  and the undo.

Tradeoffs:

- The rules are the app's own, not iCalendar's: an export to a calendar would have to translate
  them.

## Edge cases

| Importance | Situation                                            | What happens                                                        |
| ---------- | ---------------------------------------------------- | ------------------------------------------------------------------- |
| High       | Saving a moved due date fails                        | the task keeps its previous date, and the row says "Could not save" |
| Normal     | A monthly task due on the 29th to 31st               | due on the last day of shorter months, and back on its day after    |
| Normal     | A repeating task is deleted                          | it is deleted, which ends the repetition                            |
| Niche      | A title made only of a repeat phrase, "every monday" | it is kept as a title, without a repeat                             |

## Success criteria

- **SC-001** (two clicks): Setting a preset repeat takes two clicks from the open task.
- **SC-002** (no slower): Rendering a list of 5,000 tasks is not slower than before the feature.
- **SC-003** (every phrase): The title parser recognizes every phrase in its list, and leaves every
  other title unchanged.

## Assumptions

The points settled in the clarifications, [to check](clarifications-01.md#check-these) and
[without the human](clarifications-01.md#settled-without-the-human), hold as written there. Settled
while writing this spec:

- The presets are those of Microsoft To Do, plus weekends
  ([discovery](discovery-01.md#recurrence-rules)).
- The title parser knows these phrases, at the end of the title: "every day", "every weekday",
  "every weekend", "every week", "every month", "every year", "every N days", "every N weeks",
  "every N months", and "every" followed by day names.

## Constitution check

| I. Simple for non-technical users | II. Local first | III. Fast with thousands of tasks |
| --------------------------------- | --------------- | --------------------------------- |
| ✅                                | ✅              | ✅                                |

## Risk tier

**High**: it changes the format of every saved due date, in an app with no backup of users' data.

## History

> [!NOTE]
>
> Changes requested on 2026-10-08: 2 comments in spec-review.md.
>
> - Two new decisions: repeating tasks, one task whose due date moves; and due dates, calendar days
>   for every feature with dates.
> - Every saved due date is converted once, when users get the new version.
> - Risk tier `high`, because of the upgrade of every saved due date: the plan waits for your
>   review.
