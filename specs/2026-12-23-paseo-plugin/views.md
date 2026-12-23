---
status: awaiting-human
---

# Views: Paseo plugin

> [!IMPORTANT]
>
> Views to look at again, about 10 minutes: they hold your second pass of comments.
>
> - **One pill per comment** in the message box. The normal send takes them along.
> - **The overview** opens by itself as the first tab of a feature, and past messages are one line.
> - **Every inbox has an archive**, the overview's too.
> - **Diagrams by Pele** in the chat, with more from Smooth Chat: a larger view, a terminal, and
>   previews of files and pull requests.
> - **Permissions, still open**: in Paseo's mode that asks before each tool, these tools ask too. I
>   would let them through, since they only write to the inbox and the overview.
> - **Not seen yet**: a real iPhone, a notification on its screen, an agent taking back a question
>   it no longer needs, and any agent but Claude calling the tools.

These views show the first of the three features, comments and the sidebar, for someone who follows
many sessions on a Mac and steers from a phone. They come from the [proposal](proposal.md), the
[discovery](discovery-01.md), and your [answers](clarifications-01.md).

The pictures are the real plugin in a real Paseo, with made-up sessions. To use it in your own
Paseo, run this from the feature's worktree, then pick "Uraeda" in Settings > Sidebar, and "Uraeda
Mocha" in Settings > Appearance:

```sh
npm install --prefix specs/2026-12-23-paseo-plugin/mockups/plugin
paseo plugin install "$PWD/specs/2026-12-23-paseo-plugin/mockups/plugin"
```

The first line brings Pele, which draws the diagrams. Without it, the plugin does not start.

## Views

### The overview

![The overview tab: the session's card, its inbox in small lines, the stages, and the tasks](mockups/overview.png)

Look first at the order: the card says what the session is and what it needs, in the colour of its
state. Then come the inbox, the stages with the time each took, the tasks of the one that runs, and
the files and links of the chat.

It opens once for each feature, before the chat's tab, and stays closed when you close it. "Task 5
of 9", above the message box, opens it again. On a phone it never opens by itself.

The agent writes the title, the stages, and the tasks, with `set_title_and_progress`.

### The inbox

![The inbox open above the message box, with three messages already read, one line each](mockups/inbox.png)

What waits for you is a card, and what you read is a line. The pill is green while a message is not
read, orange while a question waits, and grey otherwise.

![The overview's archive open under the inbox, and the sidebar's archive open under the sessions](mockups/archived.png)

Each line has its archive button when the pointer is on it, and the button beside "Inbox" archives
all that was read. The archive is folded under the inbox, and gives a line back.

![A finished session: the last reply, then the question and the message that still wait under it](mockups/turn-over.png)

Paseo folds a finished turn down to its last reply. So what you did not answer or read then stands
under that reply, and opens in place.

### A question

![A question with its context, a table on real tasks, and its answers with their pros and cons](mockups/question.png)

Look first at the sizes: the question, then its parts with an icon each, then each answer, then what
speaks for and against it. Colour is kept for the state, and for what you picked.

### The sidebar

Every picture shows it: sessions under their project, and in a project, what needs you first. The
glow is now 5 pixels wide, and still breathes until you open the session. Nothing else moves.

### Comments

![Three comments as pills in the message box, with one open to change its words](mockups/comment-open.png)

A comment becomes a pill in the message box as soon as you write it. A press opens it, and its cross
removes it. The pills shorten their words to fit the line. When even short ones do not fit, Paseo
folds them into a list, and a press on a line of the list opens that comment.

![The comments once sent: each stays under its paragraph, and the message quotes each passage](mockups/comments-sent.png)

You can also select a few words, then press ⇧⌘L or the comment button: the comment is about those
words alone. ⌘L is Paseo's own key for the message box.

### Diagrams, files, and commands in the chat

![A sequence diagram in the chat, and a flow opened larger beside it](mockups/diagram.png)

Pele draws a Mermaid block in the theme's colours. Its buttons show the source, copy it, and open
the diagram beside the chat, where you zoom and drag.

![The lines of a file around the one that the reply names](mockups/file-preview.png)

The pointer on a file shows its lines, and on a pull request its title and its state. A shell block
has "Run in a terminal". "Files and links", in the overview, lists all that a chat named.

Three things of Smooth Chat are left out: its Markdown message box, which changes Paseo's own code,
its suggestions of prompts, which call a model each time, and its card of what fills the context.

### The light theme

![The overview in the light theme, Catppuccin Latte](mockups/theme-light.png)

Catppuccin is the theme: Mocha in the dark, Latte in the light. On any other theme that you pick,
the state colours stay Catppuccin's.

### The phone

The same views, at 390 points wide.

![The sidebar on the phone](mockups/phone-sidebar.png)

![A question in the inbox on the phone](mockups/phone-question.png)

![The overview on the phone](mockups/phone-overview.png)

![Two comments on the phone, as pills in the message box](mockups/phone-comment.png)

In Paseo's own app on a phone, a press on a pill does not open its comment, since Paseo gives
plugins no way to know of it. The comment is changed under its paragraph.

## Persona walk

A developer with nine sessions in three projects walked every view again: on a wide screen, with the
sidebar at its narrowest, then at a phone's width, in both themes. The walk fixed:

- a sent comment was gone from the chat after a reload: it now has its own place under the message;
- a question opened at the end of the chat left the screen, because Paseo follows the chat's end:
  its title now stays where you pressed it;
- "Show it in the chat", in an open comment, did nothing for the same reason;
- "You answered" was larger than the question above it;
- the inbox and an open comment had their title twice on the phone;
- the tint behind a commented paragraph was cut inside a card;
- two replies with the same words shared their comments.
