# The Paseo plugin

[Paseo](https://paseo.sh) is an app that runs coding agents, on your computer and from your phone.
Uraeda's plugin adds to it what you need to follow many sessions: comments inside a reply, an inbox
to read and answer during a turn, a list of the choices an agent made without asking you, a sidebar
that says what each session needs, and an overview of where a feature stands.

It works with every session, with or without a `specs/` folder, and shares nothing with
[`ura`](cli.md): use either, or both. [INSTALL.md](../INSTALL.md#the-paseo-plugin) says how to
install it. Its views are a first version, and will change.

![The sidebar with sessions in every state, beside the overview of a feature at its build](images/paseo/overview.webp)

## The sidebar

Sessions are grouped by project, those without one together, and the one that waits for you the
longest is first. One that comes back to you, as its turn ended, or as it asked or told you
something, goes under the others, so no row moves down, and reading one never moves it. Those that
work are at the bottom, out of the way, in "Working", one card for each, with the logo of their
project beside its first one: press that line, which has their number, to fold them. Each row says
what the session is for and what it does now, with its task while it builds.

| Colour | State                                 |
| ------ | ------------------------------------- |
| Orange | it asks a question, or for permission |
| Red    | it stopped on an error                |
| Green  | it is ready, or has a message for you |
| Blue   | it works                              |
| Grey   | nothing new                           |

- **A glow means that you have not looked yet.** It ends when you open the session. The colour stays
  until you answer or the session goes on.
- **A session that waits for its own job is still at work.** When its turn ends only for a build,
  tests, or a workflow of subagents to finish, it stays blue, and goes on by itself. One that left a
  preview running for you is done, so it is green. The agent says which it is, and one that says
  nothing is green.
- **The counts at the top open the next session** of that state at each press.
- **A release shows its platforms** until all are out, with the reason under them when one fails.
- **A row ends with the pull request of its branch**, such as `#136`, until it is merged or closed.
  Its icon changes, and turns red, when a check failed or when it conflicts with its base branch.
  Paseo asks GitHub with your `gh`: the mark changes when its own "View PR" does.

**A session moves by itself** to the bottom when it starts to work, and back to its project when it
stops or needs you. A project whose sessions all work has no place of its own until then.

**Drag a project by its name to move it.** On a phone, hold the name first. The projects then stay
where you put them, on all your devices, whatever starts or ends in them. One that you never moved
comes at the end, by name.

**Settle a session when you are done with it**: press the check on its row, or ⌘S with the session
open (Ctrl+Shift+S on Linux and Windows). While you write in a file, ⌘S saves it, and ⇧⌘S settles.
On a phone, hold the row. Settling deletes nothing. A settled session moves to "Settled", the folded
line at the bottom of the sidebar, and comes back by itself when a turn starts in it. The same
shortcut, or the arrow on its line, takes it back. With a file or a terminal in front, the shortcut
is about every session of that workspace. After it settles one, the shortcut opens the next session
of the sidebar.

**Settling stops what the session left running, and asks you first.** A dialog lists each command,
such as a dev server, and each terminal. "Stop and settle" ends them, and "Cancel" leaves everything
as it was. With nothing left running, the session is settled at once.

- The commands of its subagents are stopped too, but not those of a subagent that still works.
- Terminals, and the scripts of a workspace, belong to the workspace: they stay while another
  session of it is not settled.
- Schedules stay, and one that starts a turn brings the session back.
- A session that you take back does not start its commands again.
- A program that an agent detached from its session, with `nohup` for example, is not in the list:
  Paseo does not know of it.

**A session that you write and do not send yet stays in the sidebar**, in its project, with a dashed
circle. ⌘N (Ctrl+N) starts one in the project that you look at, and the "+" beside a project's name
starts one there. While you write one, ⌘N opens Paseo's list of projects, to move it to another.
Each keeps its own words and pictures, its project, its model, and its worktree and branch, so you
can write several and go from one to the other. The row becomes the session once you send it. To
throw one away, press the ✕ on its row, or on a phone hold the row. One that you leave empty goes by
itself.

- They stay on the device where you write them. In Paseo's own app on a phone, there are none.
- The model that a draft puts back is also the one that Paseo proposes for your next session.
- In a narrow window, a draft opens with the last model that you used, not its own.
- "Existing worktree", or a branch to check out, is to be chosen again when you come back.

**Go from one session to another with the keys**, while the sidebar is open. You can change them in
the shortcuts of Paseo's settings:

| Keys           | What they open                                |
| -------------- | --------------------------------------------- |
| ⌘U (Ctrl+U)    | the first session that you have not looked at |
| Ctrl+Tab       | the next session, in the sidebar's order      |
| Ctrl+Shift+Tab | the one before                                |
| ⌘N (Ctrl+N)    | a new session, not sent yet                   |
| ⌘1 to ⌘9       | the 1st to 9th session of the sidebar         |

In Paseo's app, Ctrl+Tab then takes the place of its list of recent workspaces. A browser keeps
Ctrl+Tab for its own tabs, and ⌘N for its own windows.

**⌘3 opens the third session that you see.** Hold ⌘ and each of the first nine rows shows its
number. They are counted from the top of the list, where the sessions that work come last. The rows
of a closed fold are not counted, nor is a workspace with no session. A number with no row does
nothing.

- On Linux and Windows, the keys are Ctrl+1 to Ctrl+9. In a terminal, they stay the terminal's.
- In a browser, they are Alt+1 to Alt+9 (⌥ on a Mac).
- They take the place of Paseo's own numbers, which count the rows of its sidebar.
- In Paseo's app on a phone or a tablet, no row shows its number.

**A reply that you have not read opens at its first line.** When you go to a session that finished
with a long reply, its chat stands at the start of that reply, and you read down. Nothing is marked
as read by that. The chat opens at its end as before when the reply fits the pane, when you have
read it, while the session works, and when you left the chat scrolled up. It needs a page, on a
computer or in a browser.

**An “all good” does not hide the answer.** When a build, a subagent, or another session wakes a
session after its answer and the reply is short and asks nothing, the chat still opens at the
answer. Over it stands “3 small updates since”, with the words of the newest one, and a press goes
to them. Paseo's app on a phone or a tablet has neither: its chats open at their end. Agents are
told to end such a turn with a sentence or two when nothing changes for you, and else to write the
whole answer again.

"Archive" is behind the row's "…". It is Paseo's own archive, which stops the session's terminals
and frees its worktree. It takes every session of the workspace.

**An archive asks again when something waits for you.** With a question that you did not answer, or
a message that you did not read, Paseo archives nothing and shows which one, then offers to archive
anyway. This goes for every way of archiving a workspace: the sidebar, Paseo's own menus, its
command line, and an agent that archives one. A settled session is done with, and does not ask.
Closing a single tab is not an archive of the workspace, and does not ask.

## A project's page

**Press the "…" that shows over a project's name in the sidebar**, or on a phone the name itself:

- **Its icon**, from a picture of yours or one of the project. Paseo then shows it everywhere. In
  Paseo's own app on a phone, only the project's square PNG pictures can be chosen.
- **Its main branch**: the commits that the remote has and this computer does not, and "Pull". It
  works as `git pull` does with your settings, in the folder where the branch is checked out. When
  your own changes are in the way, everything stays as it was, and the page says why.

## Comments inside a reply

**Click a paragraph of a reply, or drag over a few words**, and a field opens under it. A click
anywhere else closes a field with nothing in it. ⌘C still copies the words that you dragged over.

| Keys        | In the field of a comment                                     |
| ----------- | ------------------------------------------------------------- |
| Enter       | keeps the comment, and goes to the next paragraph             |
| ⌘Enter      | sends it now, with everything that waits in the message box   |
| Shift+Enter | starts a new line                                             |
| Esc         | closes the field, and what you wrote is still there next time |

After Enter, start to write to comment on that next paragraph, press ↑ or ↓ to choose another, or
Esc to go back to the message box. After the last paragraph, Enter goes to the message box by
itself.

**Without the mouse**, press ⇧⌘L, move from one paragraph to the next with ↑ and ↓, and start to
write, or press Enter. On a phone, tap a paragraph, then "Comment".

A comment waits in the message box, with the words that it is about. Press it to see the whole
passage, or to change what you wrote. Send as usual: the agent gets one message, with each passage
marked as a quote above its comment. A comment that you have not sent, even half written, is still
there after a reload, and on your other devices.

**A picture that you paste is named where you paste it**, as `[Image 1]`, so that you can write
about each one. The pictures stay above the words, in the same order, and removing one takes its
name away. Paseo's own app on a phone does not name them.

**Every picture that you open is ready for notes**, from the chat, the message box, the overview, or
a file's tab: click a place, or drag a box around one, and write. Enter keeps the note. Every note
is in a list on the right, with its number: press one to change it. On a narrow window a note is at
its place instead. "Add to message", or Enter once no note is open, puts the picture in the message
box, with its numbers and boxes on it, or as it is when you wrote no note. ⌘Enter sends your notes
at once. Esc, or a click beside the picture, closes it. With notes that are not in the message box,
Esc asks first, and Esc once more leaves without them.

**The other pictures are one arrow away.** On a picture of a chat, of a report, or of a step, press
the arrows beside it, or ← and →. A chat's pictures are those that you attached, those that a tool
showed, and those that the agent read, wrote, or named. Your notes stay on each picture while you
move, and "Add to message" adds every picture that has notes.

A picture in a tab stays in its tab, beside your other tabs, and the notes go to the chat that you
see beside it, or else to the first chat of the workspace. Notes that you did not send come back
when you open the picture again, until the app starts again. A tab needs Uraeda's sidebar, or a chat
opened since the app started: without either, it shows Paseo's own view.

A picture opens whole, and never over 100%, where each of its pixels is one of the screen. To see it
larger, turn the wheel, pinch, or press the magnifier: the wheel zooms where the pointer is. Hold
the middle button to move the picture. On a trackpad, two fingers zoom too, and move the picture
with Shift.

Under your words, the agent gets each note with its x and y in pixels, two corners for a box, and
the size of the picture:

```
[Image 1] (1200×760), my notes at x, y:
1. (412, 230) Show the date in red
2. (640, 90) to (1180, 700) Too wide
```

A picture that was in the message box already is replaced. Until the app starts again, you can open
it once more to change its notes. Paseo's own app on a phone can put no numbers on a picture, and
opens a picture of a chat in its own view. There, the arrows go through the pictures of the overview
and of a report, without notes.

In a reply, a Mermaid block is drawn as a diagram, a file name shows its lines under the pointer,
and a shell block can run in a terminal.

## Another session in your message

Type `[[` in a message box, then a few letters of a session's title, project, or branch. ↑ and ↓
move in the list, Enter or Tab picks, and Esc closes it. The sessions that are not settled come
first. Your message then says `[[Its title]]`, and the agent also gets which session and workspace
it is, its project, its branch, its folder, and its state. Remove the words, and the rest goes with
them.

It works for a new session and a new workspace too. On a phone, Paseo leaves a plugin no place in
the message box of those two: press "+", then "Attach Workspace", which finds the same sessions. In
Paseo's own app on a phone, the first matches stand above the message box of a session, to press.

## The inbox

A turn can last hours. An agent puts in the inbox what you should not miss before it ends: an
answer, a finding, where things stand before a long run or download, or a question with its context,
its options, and what speaks for and against each. You get a notification, unless you are looking at
that session. Paseo limits how many it sends in a short time: what it holds back is in the inbox all
the same.

**A press in the inbox's list brings you to the message in the chat.** On a phone, one that the chat
cannot show opens in a sheet.

**A message stays new until you say otherwise**: press "Mark as read" under it, or archive it. Being
on screen does not count as read. Once nothing waits in the inbox, a session that works is blue
again in the sidebar.

Answer whenever you like: the agent goes on with what does not depend on your answer. A question
still open when the turn ends stands under the last reply, with all that it needs to be answered.
Press its title to fold it. When the turn ends while you read or answer it, it stays where it is on
your screen, with your words and your cursor.

**Your answers wait in the message box, as comments do**, so you can answer several questions and
send them at once. Press an answer to put it there, and press it again to take it out. For your own
words, "Answer", or Enter in the field, does the same and brings you to the next question. "Send 2
answers", or Cmd+Enter in the field, sends them all in one message, with your words and comments
that wait there. In Paseo's own app on a phone, its send button does that. Until then, the pencil
under the question changes the answer, and the cross in the message box takes it out. The session
stays orange, with "Answered, not sent" once no question is left.

<img src="images/paseo/answers.webp" alt="Two answers in the message box, each under its question, and the next question above them" width="420">

<img src="images/paseo/question.webp" alt="A question with its context, and its answers with what speaks for and against each" width="420">

## The last reply

When a turn ends with more than a few sentences, asks something, or shows something, the agent
writes its last message as Markdown with blocks between the words, and the chat draws each block
where it stands:

| Block     | What you see                                                                               |
| --------- | ------------------------------------------------------------------------------------------ |
| `ask`     | a question with its answers to press, side by side with their pictures when they have some |
| `show`    | pictures, large when there are one or two, such as before and after                        |
| `run`     | a command, and a button that runs it in a terminal beside the chat                         |
| `measure` | numbers before and after, as bars, or as words when they cannot be compared                |
| `chart`   | several numbers as bars on one scale, or a table when each name has several                |
| `changed` | the words that changed in a text, with what is gone struck through                         |
| `missing` | what is not there or not tested                                                            |

```text
# The widget shows whole names

:::ask Should the app take the new font too?
- Widget only | The app stays as you know it.
- Both | The lists of the app get one task less on a screen.
Pick: Widget only, because nobody asked for the app.
:::
```

Its first line says where it stands, and under it stands what the agent chose for you. You can
comment on each block as on any paragraph. What cannot be drawn is there as the agent wrote it, so
nothing is lost.

A question waits for you once its turn is over: until then its buttons are off. It is in the inbox
too, and one that the agent asks again in the same words waits once, with the answer that you picked
already. An old reply reads its pictures again after a restart, so it can show a newer file of the
same name.

A session that another agent started gets no instructions for this, since no person reads its reply.

## Decided for you

An agent that works for hours takes choices alone. It records the ones that you could reasonably
want otherwise, such as a default, a name that will stay, a new dependency, or something that it
left out. Each one says what was chosen, why, and what else was possible.

**Comment on a choice as on a paragraph of a reply**: click it, or drag over some of its words, and
write. The comment waits in the message box with the choice that it is about, and leaves with your
next message. The keys are the same, ⇧⌘L and the arrows too. On a phone, tap a choice, then
"Comment". Say nothing, and the choice stands.

A choice is found in three places:

- **In the chat**, where the agent recorded it. Once the turn ends, Paseo folds it with the other
  steps of the turn.
- **Over the message box**, behind "3 decided". Press it for the whole list, the newest first.
- **In the overview**, under "Decided for you": the four newest and the ones with a comment that you
  have not sent. The others are behind "Earlier".

It calls for nothing: no notification, no dot, no colour, and the session's state does not change.
An agent that changes a choice puts the new one in the place of the old one, and your comments stay
under it. A session keeps its last 100.

## The overview

**Double-click a session in the sidebar to open its overview**, also after you closed it. "Overview"
behind the row's "…" does the same, and on a phone, hold the row.

The overview is a tab of the session, and opens first for a feature, a release, a build, a report, a
fix, or a job. Its card names the project, the branch, and the branch's pull request: press the pull
request to open it on GitHub. The tasks come first, under the title, then what fits the kind:

- **A feature**: one card for each step, with the files and pictures that it made above, and its
  subagents under it. It finds the files of `specs/<branch>/` by itself.
- **A release or a build**: each platform, with its state, its time, and its link.
- **A report or a fix**: what the person wrote and their pictures, small until you press one, then
  the cause and the fix.
- **A job or a question**: its parts, or the answer.

**A workflow of Claude Code says how far it is** on its line among the subagents, since it runs many
agents as one. While it runs: the phases that agents are at work in, how many are done out of those
that started, how many failed, and a bar with one cell for each, green once done, red when it
failed, and blue at work. More can still start, so the number that started is not a total. Past 60
agents, the bar is one stretch for each state. Once it is over, how many agents it ran, or how many
of them failed, stays under its name.

**Press a workflow to open its agents** in a tab of its own, beside the overview on a computer. They
are listed by phase, in the order that they started, each with its state and its time, then what it
does now or why it failed. Press one to read what it was asked, its steps, and its answer, while it
runs and after. Press a step to see what was given and what came back.

- The answer of an agent that is over comes first. For one that you watch at work, it comes under
  the steps, so nothing that you read moves.
- Of a very long agent, the last 300 steps are shown.
- The tab reads the files that Claude Code writes for the run. Once those are gone, it says so.

Below, "Pictures" has the latest eight pictures of the chat in one line. A first tile, such as "+5",
holds the older ones. Press a picture to open it.

## The themes

The plugin adds six themes to Settings > Appearance. Sakura, Neon, Ember, and Mocha are dark. Latte
and Riso are light.

![The empty page in the six themes: Sakura, a tree of light in blossom over the wet lane of a town of scrap, Neon, black liquid metal lit in pink and cyan, Ember, dunes at sunset, Mocha, mountains under stars, Latte, waves of pastel paper, and Riso, a print in two inks](images/paseo/themes.webp)

- **A wallpaper lies behind the whole window**, and the sidebar, the chats, the settings, and the
  menus are panes of glass over it.
- **Your own picture can take its place**, under all six themes. Press Cmd+K (Ctrl+K), pick "Change
  the wallpaper", and choose a file. The same page is in Settings > Plugins > Uraeda. The glass gets
  thicker over a picture that would make the words hard to read. The picture stays on this device.
- **The light says where your keys go**: around the message box, a field of the plugin, or a
  terminal.
- **The colours of the states stay the same sort** in each: orange, red, green, blue, and grey.

In Paseo's app on a phone, a theme is its colours alone. In a browser on the phone, it is whole.

## What agents are told

The plugin tells every agent that Paseo starts how to write [its last reply](#the-last-reply), and
gives it five tools, with a few lines on when to use them. They write only what you see in these
views, and run without asking you:

| Tool                     | What it does                                                     |
| ------------------------ | ---------------------------------------------------------------- |
| `set_title_and_progress` | says what the session is for, its step, its tasks, and its parts |
| `send_user_message`      | puts an answer, a finding, or a checkpoint in the inbox          |
| `ask_user_question`      | asks a question without stopping the turn                        |
| `close_user_question`    | takes back a question that was answered elsewhere                |
| `record_decision`        | lists a choice made without asking you, with why                 |

It was tried with Claude Code. An agent that never calls them still has a row, with Paseo's title
and its state.

A session also starts with your own notes for the repository, when you keep some in
`AGENTS.local.md`, a file that git ignores. A new worktree never has that file, so the plugin takes
it from the main checkout, unless the worktree has its own. The whole text is in the context of
every session: keep it short.

## A script that says where it is

A release script can show each platform's state itself, while the agent waits for it. In any script
that an agent runs:

```sh
say() { "${URAEDA_PROGRESS:-true}" "$@" 2>/dev/null || true; }  # outside of Paseo, it does nothing

say Android working "Builds"                # a part, its state, and what it does now
say Android done "In review" https://example.com/app
say Linux failed "libssl is missing" build/linux.log   # its last lines are shown too
say --now "Waits for the stores"            # the session's own line
```

The states are `waiting`, `working`, `done`, `failed`, and `skipped`. Written as above, it prints
nothing and never stops the script. `--title` and `--kind` set the session's title and kind.

## A report from a user

When an agent works on a report that someone sent, it can name the report's folder, and the overview
shows it. The plugin reads, up to 500 files and four levels deep:

- a Markdown file, with the person's words first, then a list of facts such as `- Build: 2.3`
- pictures and videos
- `timeline.txt`, the last events before they sent it: the seconds left, what happened, and details,
  as in `12.4 press name="Done"`

## What it keeps

All that the plugin keeps is on Paseo's own sessions, on your machine: progress, messages, answers,
choices, and comments. It goes with its session, and nothing is sent anywhere else. The drafts of
sessions that you did not send are the one exception: they are in Paseo's app, on the device. What a
script says goes through a folder of the system's temporary folder, which only your account can
open. What decides something is still written in the feature's files, in git, by the agent.
