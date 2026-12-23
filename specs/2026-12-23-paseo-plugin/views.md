---
status: awaiting-human
---

# Views: Paseo plugin

> [!IMPORTANT]
>
> Views to look at, about 10 minutes.
>
> - **Messages during a turn**, the one you asked for on 2026-12-23: the agent calls
>   `send_user_message`, you get a green card, a notification, and a green row in the sidebar.
> - **A question no longer waits for the turn's end**: the agent asks at once, and goes on with the
>   work that does not depend on your answer.
> - **What you send joins the running turn**, a comment or an answer, instead of waiting for its end
>   or stopping it.
> - **The sidebar by project, or by state**: one variant is open, and I would keep "by project".
> - **Not seen yet**: a real iPhone, a notification on its screen, and any agent but Claude calling
>   the two tools.

These views show the first of the three features, comments and the sidebar, for someone who follows
many sessions on a Mac and steers from a phone. They come from the [proposal](proposal.md), the
[discovery](discovery-01.md), and your [answers](clarifications-01.md).

The pictures are the real plugin in a real Paseo, with made-up sessions. To use it in your own
Paseo, run this from the feature's worktree, then pick "Uraeda: by project" in Settings > Sidebar:

```sh
paseo plugin install "$PWD/specs/2026-12-23-paseo-plugin/mockups/plugin"
```

## Views

### Messages during a turn

![A session that has worked for two days, with two green cards between its commands](mockups/message.png)

Look first at the third row of the sidebar: green says that something is there to read, while the
session still works. The two cards are what the agent said 21 hours ago and just now.

The pill above the message box opens every message of the turn, newest first, so nothing is searched
for between the commands. Each paragraph takes a comment, as in a reply.

![The list of messages, open above the message box](mockups/messages-list.png)

A message counts as read once its card has been on screen for a second and a half. The list is
emptied when your next turn starts, and the cards stay in the chat.

### Comments

![A comment being written under a paragraph of a reply](mockups/comment-open.png)

Look first at where the field opens: under the paragraph, which stays readable. "Send 2 comments"
sends them all, with what you typed in the message box and any field still open.

![The comments once sent: each stays under its paragraph, and the message quotes each passage](mockups/comments-sent.png)

A sent comment stays under its paragraph. Unsent ones are kept when the app reloads, and on your
other devices.

### A question

![The question card at the end of a reply, with what was found, tried, and guessed, and two answers](mockups/question.png)

Look first at the two answers: a press sends one. You can also type your own in the message box. The
card is the same when the agent goes on working, and then says so.

### The sidebar

- **A, by project, the one I would keep.** A row never moves, so you find a session where you left
  it. The three counts at the top say what waits, and a press on one opens the next session.

  ![The sidebar by project: three projects, with a dot, a title, and a line for each session](mockups/sidebar-by-project.png)

- **B, by state.** What needs you is always at the top, but rows jump each time a session changes.

  ![The sidebar by state: needs you, ready, stopped, and working](mockups/sidebar-by-state.png)

The colour says what you can do: orange needs you, green is there to read, blue works, red stopped,
and a hollow dot has nothing new. A dot that pulses belongs to an agent that still runs. The agent
writes both lines itself, with `set_title_and_progress`.

### The phone

The same views, at 390 points wide. Look first at the comment: a tap on a paragraph offers it, since
a phone has no pointer.

![A comment written on the phone](mockups/phone-comment.png)

![The messages of a turn on the phone](mockups/phone-message.png)

![The question card on the phone](mockups/phone-question.png)

![The sidebar on the phone, in the light theme](mockups/phone-sidebar.png)

## Persona walk

A developer with nine sessions in three projects walked every view: on a wide screen with a mouse
and a keyboard, then at a phone's width by touch, in both themes. A real agent was also given a
question and some work together: it answered the question first, then went on. The walk fixed:

- a comment closed with esc lost its words: they now come back when the field opens again;
- a comment in an open field was not sent with the others: it now is;
- archiving a session with unsaved work did nothing: the row now says why, with "Keep" and "Archive
  anyway";
- the archive button covered long titles, and the counts were cut in a narrow sidebar;
- the open session was not marked in the light theme;
- notes and fields jumped open: they now slide, in about 150 ms;
- in the sidebar by state, a session with a new message lost its project's name.
