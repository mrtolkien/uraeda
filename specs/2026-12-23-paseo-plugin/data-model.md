# Data model: Paseo plugin

The stored data and file formats that [the spec](spec.md) adds. All of it is new. Paseo keeps free
data on each session, under a key, and sends it to every device: the plugin's keys start with
`uraeda.`. They are archived and deleted with their session.

The plugin's server writes every key, one change at a time for each session. So the agent, a script,
and the human on two devices never overwrite each other.

| Key                | Changed by                                    | Holds                                                                               |
| ------------------ | --------------------------------------------- | ----------------------------------------------------------------------------------- |
| `uraeda.progress`  | the agent's tool, and the script's command    | what the session is for, and its steps                                              |
| `uraeda.subagents` | the recorder                                  | the last 200 subagents                                                              |
| `uraeda.inbox`     | the agent's tools                             | the last 100 messages and questions                                                 |
| `uraeda.read`      | the human, on any device                      | what was read, answered, and settled                                                |
| `uraeda.comments`  | the human, on any device                      | the comments on replies                                                             |
| `uraeda.feature`   | the plugin, from the session's branch         | the feature's folder in `specs/`, and the way up to the root for a session below it |
| `uraeda.turn`      | the plugin, when a turn starts, asks, or ends | the last turn                                                                       |

## Progress

Every field is optional: a session that said nothing has none.

| Field               | Type                         | Meaning                                                                              | Change |
| ------------------- | ---------------------------- | ------------------------------------------------------------------------------------ | ------ |
| `kind`              | one of 8                     | feature, change, fix, feedback, release, build, question, or job                     | New    |
| `title`, `now`      | text                         | what the session is for, and what it does now                                        | New    |
| `stages`, `stage`   | names, name                  | the steps in order, and the current one, always one of them                          | New    |
| `since`, `said`     | a time and a text per step   | when each step started, and the last `now` said in it, which is its result once over | New    |
| `tasks`, `done`     | titles, number               | the tasks of the current step, and how many are finished                             | New    |
| `parts`             | list                         | a name, a state, what it does now, a link, and when it started and ended             | New    |
| `artifacts`         | list                         | a path or an address, a title, and the step that made it                             | New    |
| `notes`             | list                         | a title and a text: the cause, the fix, the proof, or the answer                     | New    |
| `where`, `severity` | text, one of 3               | for a fix or a feedback: the platform, and serious, ordinary, or minor               | New    |
| `report`            | path                         | for a feedback: the folder of its report                                             | New    |
| `ask`               | words, and paths of pictures | the human's first message, for a fix                                                 | New    |

A part is `waiting`, `working`, `done`, `failed`, or `skipped`. The files in the feature's folder
are never stored: the overview reads them from the folder. A session keeps its last 60 parts and 100
artifacts, and each text has a limit, since every device reads all of it at each change.

## Subagent

| Field      | Type      | Meaning                                                                      | Change |
| ---------- | --------- | ---------------------------------------------------------------------------- | ------ |
| `id`       | text      | Paseo's own, which opens its chat                                            | New    |
| `task`     | text      | what it was asked to do, in a few words                                      | New    |
| `state`    | one of 4  | `working`, `done`, `failed`, or `apart`, in the background with no known end | New    |
| `stage`    | name      | the step that started it                                                     | New    |
| `at`, `to` | times     | when it started and ended                                                    | New    |
| `log`      | path      | the file whose last lines say that a background one ended                    | New    |
| `own`      | yes or no | an agent of Paseo's own, not a subagent of the provider                      | New    |

## Inbox

| Field                        | Type      | Meaning                                                                            | Change |
| ---------------------------- | --------- | ---------------------------------------------------------------------------------- | ------ |
| `id`, `at`, `kind`           | text      | its identity, its time, and `message` or `question`                                | New    |
| `about`, `message`           | text      | of a message: its subject, and its words in Markdown                               | New    |
| `question`, `why`, `context` | text      | of a question: all that deciding needs, in Markdown                                | New    |
| `options`                    | list      | 2 to 5 answers: the effect, what speaks for and against, and why it is recommended | New    |
| `closed`                     | yes or no | the agent took the question back, or it was answered in the chat                   | New    |

## Read

| Field      | Type                              | Meaning                                                 | Change |
| ---------- | --------------------------------- | ------------------------------------------------------- | ------ |
| `seen`     | ids                               | what was opened                                         | New    |
| `answers`  | an answer and a time per question | what the human answered                                 | New    |
| `archived` | ids                               | what was put away                                       | New    |
| `drafts`   | an answer per question            | what is picked or written, and not sent yet             | New    |
| `checked`  | time                              | when the session was last opened, which ends its glow   | New    |
| `settled`  | a time and a turn, or none        | when the human was done with it, and its last turn then | New    |

## Turn

| Field  | Type         | Meaning                           | Change |
| ------ | ------------ | --------------------------------- | ------ |
| `from` | time         | when the last turn started        | New    |
| `to`   | time or none | when it ended, none while it runs | New    |
| `asks` | ids, or none | the permissions that it waits for | New    |

A session is settled when no turn runs, and its last turn is still the one that `settled` names. The
two are compared as they are, never by which comes first, so the clocks of two devices do not
matter. A session's row counts its age from here too.

## Comment

| Field            | Type         | Meaning                                                                                                       | Change |
| ---------------- | ------------ | ------------------------------------------------------------------------------------------------------------- | ------ |
| `id`             | text         | its identity, and its pill's                                                                                  | New    |
| `reply`, `block` | text, number | the reply, and its paragraph                                                                                  | New    |
| `passage`        | text         | the words it is about                                                                                         | New    |
| `text`           | text         | the comment                                                                                                   | New    |
| `sentAt`         | time or none | none while it waits                                                                                           | New    |
| `open`           | text or none | only while it is written: the view whose field is open, or empty once closed. It has no pill, and is not sent | New    |
| `changes`        | id or none   | of one that is written: the comment that waits, whose words it changes                                        | New    |
| `after`          | id or none   | of one sent with no typed words: the reply that shows it, the last one before the message                     | New    |

Paseo keeps the typed words of a message, without its comments. So the comments are also a row of
the chat, under their message. Paseo leaves out a message with no typed words: its comments stand
under the reply before it instead.

## What a script says

The command in `URAEDA_PROGRESS` is in Paseo's folder for the plugin's data, where no session of an
agent writes. It adds a line to a file of the session, in a folder of the system's temporary folder
that only the human's account can open. A folder there that belongs to another account is never
used. The plugin reads each line once, and stores the news in the progress.

| Call                                   | Effect                                    | Change |
| -------------------------------------- | ----------------------------------------- | ------ |
| `<part> <state> [what it does] [link]` | sets one part: the states are those above | New    |
| `--now <words>`, `--title <words>`     | sets the session's line, or its title     | New    |
| `--kind <kind>`                        | sets the kind                             | New    |

## A report's folder

What the overview reads for a feedback. Any app can write one.

| File                     | Meaning                                                                        | Change |
| ------------------------ | ------------------------------------------------------------------------------ | ------ |
| the first `.md` file     | the person's words, then an optional list of facts, `- Build: 2.3 on Android`  | New    |
| pictures and videos      | shown beside the words, up to 30 MB each                                       | New    |
| `timeline.txt`, optional | one line per event: the seconds before the end, what happened, and its details | New    |
