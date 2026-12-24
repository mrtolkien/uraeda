# The Paseo plugin

How the plugin's views look, move, and speak. Read it before you draw or change one. The human said
all of this on views they had in front of them, in December 2026.

It is a first version. The human approved the views as a start: "it's more that I want to iterate
after once the core is done. Don't be too strict in your language." What they say next on a view
changes this page.

## What the views are for

> "The idea is really to see at a glance where this feature is at."

The human follows many sessions, on a Mac first, then on a phone, "with turns sometimes taking days
now". A view answers three questions, in this order: does anything need me, where does this stand,
and what came out of it. What answers none of them waits behind a press.

The chat keeps the agent's natural words, and scrolls. What the human must not miss lives beside it:
"They should not be just in the main view but be separated imo. Because the main view will scroll."

> "Checkpoints before big runs/downloads/waits are inbox-worthy"

Where things stand goes in the inbox before a long wait, because the human may leave during it. The
steps of the work do not: the sidebar and the overview show those.

## Hierarchy comes from size, and colour from the state

> "Visual hierarchy is KEY. We transmit temporal information with color, so we need to transmit
> information hierarchy with font sizes/weight (or even different fonts!). And likely icons."

- **Size and weight rank.** A category is a clear heading, "at h2", and what is under it, like the
  answers of a question, is "at ~h3". A fact, a time, or a path is small, in the code font.
- **An icon names what a thing is**: a section, a kind of session, a file, a subagent.
- **Colour says the state, and nothing else.** Severity, a kind, and a platform have no colour of
  their own: severity is arrows and weight.

| State                       | Colour | What it asks of the human |
| --------------------------- | ------ | ------------------------- |
| Needs you                   | orange | an answer or a permission |
| Stopped                     | red    | a look at the error       |
| Ready, or a message to read | green  | a look at the result      |
| Working                     | blue   | nothing                   |
| Quiet                       | grey   | nothing                   |

On a theme that is not the plugin's, the state colours are Catppuccin's.

## The themes are glass over a wallpaper

> "I want it to look super cool while being extremely readable!"

> "Could any of those have a wallpaper? Or can we add our own wallpaper? And draw everything in
> glass panes above it?"

Catppuccin came first, Mocha in the dark and Latte in the light: "Ok with Catpuccin as the main
theme." Three more go further: Neon, Ember, and Riso. Each one has its own wallpaper, glass, light,
and letters for titles.

- **One wallpaper lies behind the whole window.** It shows sharp between the panes and on the empty
  page, where nothing is read, and it never moves. On a narrow window a pane takes the whole width.
- **Everything is a pane of glass over it.** The glass is a small blurred copy of the wallpaper
  under a tint, laid where the wallpaper is. Nothing is blurred as the page is drawn, so a scroll
  costs what it costs under Paseo's own themes.
- **Every word can be read on the glass**, at a contrast of 4.5 or more, and of 7 for the main text.
  The tint starts thin, and thickens until the brightest and the darkest place of the wallpaper
  pass. `paseo/tests/skin.test.ts` counts it, for the user's own picture too.
- **What floats over text is solid.** A card is see-through only where nothing scrolls under it: the
  pills over the message box, a list, or a search bar would show the words that pass below.
- **The light says where the keys go.** Two colours go around the field that has the keyboard, or
  the pane of a terminal, and mark the open session. They come and go, and never move by themselves.
- **Titles take the theme's letters.** What is read keeps the font of Paseo.
- **A state keeps its colour in every theme**: its orange, red, green, or blue is tuned to the
  glass, and is never the accent.

Paseo gives a theme fourteen flat colours. The rest is one sheet of styles (`paseo/client/skin.ts`),
which does nothing under any other theme. `paseo/wallpapers.py` renders the wallpapers in Blender,
without a window. Paseo's app on a phone has no page, and shows the flat colours.

## Movement asks for attention

> "I want movement to be something that _requires my attention_. Not just an agent working …"

- **Only what needs the human moves by itself.** That is one thing today: the glow behind a
  session's dot, for what needs them, stopped, or is ready. It is "~5px", with grain, and ends when
  they open the session. Work that goes on is drawn still, however long it takes.
- **What the human's own act moves is animated**, briefly: a row that opens, a list that shifts.
  Content never jumps.

## What is done takes less room

> "The inbox is too big for past messages right now."

Something that waits is a card. Once read, answered, or done, it is one line, and a press opens it
again. A step that is over narrows to its time and its result. Several calm things of one sort fold
into one line with their count, and leave the fold as soon as they need the human.

> "Remember every inbox needs an archive"

Nothing is thrown away without a place to find it again, folded at the foot of its list. A session
that is done with is _settled_, "something lighter, smoother" than an archive: a mark that stops
nothing, and that goes by itself when the session works again.

## Only the human marks as read

> "What marks a message as read? Imo it should just be human action."

A message is read once the human presses "Mark as read" or archives it, and a question once they
answer it. Nothing else counts: not being on screen, not being opened, not a time that passes. The
button stands under the message in the chat, where it is read.

> "There should not be a popup here. It should focus it in the chat, that's it. The small list is
> good."

The inbox above the message box is a small list. It never shows a whole message: a press brings the
chat to it, with a ring around it for a moment. What is in the fold of a finished turn opens under
the last reply.

## Lists and flows

- "The top of sidebar is _ONLY IMPORTANT INFORMATION_." What is done with is "easy to _go and see_":
  one line at the bottom, folded, and always in reach. Nothing of it shows before the press, not
  even a count.
- Sessions are "grouped by project" and "sorted by status inside the project", what needs the human
  first.
- Projects stand where the human dragged them: "it's weird that they jump around. Just let me order
  them manually, by dragging the project name." Nothing that happens in a project moves it.
- A feature reads as a flow: "1 card per step, linking the artifacts, and flowing from one step to
  the other", what a step made above it, and its subagents under it. A card is a step, never a task,
  so a build of thirty tasks still reads at a glance.
- A flow never scrolls sideways. Where it does not fit side by side, it goes from top to bottom in
  the same order.
- Nothing is placed by hand, so every feature is read the same way.

## Where things belong

- **What the human adds is part of the message box.** "It should be clear those comments are 'part'
  of the composer." They leave with the normal send, with no button of their own.
- **A question can be answered days later, with nothing else open.** "I want context, pros and cons,
  ... Like uraeda's clarifications." It shows what exists, an example with real names, and what
  speaks for and against each answer.
- **The views know no project.** "Should be pretty agnostic to the project": the names of platforms,
  steps, and parts are the agent's words, never a list in the plugin.

## The phone

The same views, in the same order, 390 points wide. Text that wraps takes the full width, and icons,
counts, and times go on the line of the title. An overview never opens by itself there.

A field, and what is opened at the end of the chat, open in a sheet: it stays above the keyboard,
and is read from its top.
