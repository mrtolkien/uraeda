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

Active sessions are "only … the ones asking for my attention". A turn can end with something still
running, and that is two different things, with "a clear distinction of both":

- **It waits for its own job**, such as tests or a release, and goes on by itself: it is working.
- **It left something up for the human**, such as a preview, and is done: it is ready. "Your
  background task shows you as "working" in my views, I never saw you wanted me."

Paseo gives the same facts for both, and a command's words do not tell them apart: so the session
says that it waits, and is asked about it when it did not. Its word holds while the job runs, and
ends with the next thing it says, or once it answered the human. Without a word it is ready: a look
too many costs less than a session that is hidden.

It can also name the other sessions that it counts on (`wait_for`), beside a reply that the human
still has to read. Moyo Code reads that; the plugin's own sidebar shows such a session as ready.

On a theme that is not the plugin's, the state colours are Catppuccin's.

## The themes are glass over a wallpaper

> "I want it to look super cool while being extremely readable!"

> "Could any of those have a wallpaper? Or can we add our own wallpaper? And draw everything in
> glass panes above it?"

Catppuccin came first, Mocha in the dark and Latte in the light: "Ok with Catpuccin as the main
theme." Four more go further: Sakura, Neon, Ember, and Riso. Each one has its own wallpaper, glass,
light, and letters for titles.

- **One wallpaper lies behind the whole window.** It shows sharp between the panes and on the empty
  page, where nothing is read, and it never moves. On a narrow window a pane takes the whole width.
- **A wallpaper is composed around the panel of the empty page**, where it is seen the most: "Test
  the composition against the new workspace view." What matters in it is over the panel, under it,
  and at its sides. The panel lies low, with 7 parts of the free height over it and 3 under it, "so
  the tree is more visible". A wallpaper has the pixels of a 5K screen, and is judged on one.
- **Everything is a pane of glass over it.** The glass is a small blurred copy of the wallpaper
  under a tint, laid where the wallpaper is. Nothing is blurred as the page is drawn, so a scroll
  costs what it costs under Paseo's own themes. The tint is the most of it, "slightly less blur but
  more opacity", and a grain hides the steps of its few colours: "the gradient is not smooth".
- **On a Mac, the window's buttons lie in the head of the top left pane**, on the line of its icons,
  and never across its edge. Paseo draws them for flat heads, so `paseo/client/web-lights.ts` moves
  them down as much as a pane is, at any zoom of the page.
- **Every word can be read on the glass**, at a contrast of 4.5 or more, and of 7 for the main text.
  The tint starts thin, and thickens until the brightest and the darkest place of the wallpaper
  pass. `paseo/tests/skin.test.ts` counts it, for the user's own picture too.
- **What floats over text hides it.** A card is see-through only where nothing scrolls under it. A
  list or a search bar over a chat is as solid as a pane. The pills over the message box are
  frosted: the words that pass below show as a soft shade.
- **The light says where the keys go.** Two colours go around the field that has the keyboard, or
  the pane of a terminal, and mark the open session. They come and go, and never move by themselves.
- **Titles take the theme's letters.** What is read keeps the font of Paseo.
- **A state keeps its colour in every theme**: its orange, red, green, or blue is tuned to the
  glass, and is never the accent.

Paseo gives a theme fourteen flat colours. The rest is one sheet of styles (`paseo/client/skin.ts`),
which does nothing under any other theme. `paseo/wallpapers.py` renders the wallpapers in Blender,
without a window, and `paseo/street.py` holds the lane of Sakura, with its huts in `shacks.py`, its
towers in `houses.py`, and its food stall in `stalls.py`. Paseo's app on a phone has no page, and
shows the flat colours.

## Movement asks for attention

> "I want movement to be something that _requires my attention_. Not just an agent working …"

- **Only what needs the human moves by itself.** That is one thing today: the glow behind a
  session's dot, for what needs them, stopped, or is ready. It is "~5px", with grain, and ends when
  they open the session. Work that goes on is drawn still, however long it takes.
- **What the human's own act moves is animated**, briefly: a row that opens, a list that shifts.
  Content never jumps.
- **What the human reads or writes in stays where it is**, whatever the agent does meanwhile: "I was
  trying to respond to question ... and the chat jumped a full screen up". When the turn ends and a
  card moves under the last reply, it takes the same height on screen, with the field, the words,
  and the cursor. Only their own scroll, or a message that they send, moves it.

## What is done takes less room

> "The inbox is too big for past messages right now."

Something that waits is a card. Once read, answered, or done, it is one line, and a press opens it
again. A step that is over narrows to its time and its result. Several calm things of one sort fold
into one line with their count, and leave the fold as soon as they need the human.

> "Remember every inbox needs an archive"

Nothing is thrown away without a place to find it again, folded at the foot of its list. A session
that is done with is _settled_, "something lighter, smoother" than an archive: a mark that goes by
itself when the session works again. "Settling a thread should also shutdown running processes (dev
servers and all)": what it left running is listed in a dialog, and stops once the human says so.
With nothing left running, nothing is asked.

## Only the human marks as read

> "What marks a message as read? Imo it should just be human action."

A message is read once the human presses "Mark as read" or archives it, and a question once they
answer it. Nothing else counts: not being on screen, not being opened, not a time that passes. The
button stands under the message in the chat, where it is read. An answer counts once it is sent.

> "There should not be a popup here. It should focus it in the chat, that's it. The small list is
> good."

The inbox above the message box is a small list. It never shows a whole message: a press brings the
chat to it, with a ring around it for a moment. What is in the fold of a finished turn opens under
the last reply.

## Lists and flows

- "The top of sidebar is _ONLY IMPORTANT INFORMATION_." What is done with is "easy to _go and see_":
  one line at the bottom, folded, and always in reach. Nothing of it shows before the press, not
  even a count.
- Sessions are "grouped by project". In a project, the order is "based on when they were ready (and
  came back to the top part of the sidebar)", "oldest at the top. So they don't move", whatever its
  state: "I don't like that sessions move in the sidebar when I read them". So reading one never
  moves it, nor folds it away, and the dot alone says what needs the human. Drafts are under the
  sessions.
- "Working sessions that don't need me are too visible": all the blue ones are "grouped at the
  bottom of the sidebar, with the logo of their project", in the order of the projects, "but without
  the huge padding and bar". They are drawn muted, and lower than the others. Icons there "are
  distracting": "one icon per group", the logo beside its first session. A line names them,
  "Working", as one names the settled, and folds them too: it alone carries the blue dot, and their
  count.
- That list was "hard to read" while nothing stood between its rows: "each session should be
  separated from the others, the pane shouldn't be per-project". Space parts them, and a wider gap
  the projects. A faint ground under each was tried, and is gone: "we need to remove the backgrounds
  here". Only the row under the pointer, or open, has one, as wide as any other row's. One logo
  names all the sessions of its project. Under a muted title, what it does is smaller, and at rest
  on a dark theme fainter. Its platform, its severity, its parts, and its bar stay: "I like stuff
  like this".
- No row of the sidebar says how long ago something happened: "it's clutter".
- A row shows its number only while the modifier of the number keys is held. The number is drawn as
  a key at the end of the title's line, in the small code font, and no row moves or grows for it.
- The pull request of a session's branch is "a small mark on the row and in the overview": an icon
  and `#136`, in the small code font, at the end of the row's second line. A failed check or a
  conflict with the base branch changes the icon, in the red of a failure. No word repeats the icon,
  the mark goes once the pull request is merged or closed, and nothing lists the pull requests
  apart.
- A session that is written and not sent has a row, "like a workspace that hasn't started yet, and
  to which I could navigate, and which would stay as-is": its words, its project, and its model come
  back as they were left. An open circle stands where the others have their state, and its name is
  muted: it asks for nothing. An empty one leaves no row behind.
- Projects stand where the human dragged them: "it's weird that they jump around. Just let me order
  them manually, by dragging the project name." Nothing that happens in a project moves it.
- A feature reads as a flow: "1 card per step, linking the artifacts, and flowing from one step to
  the other", what a step made above it, and its subagents under it. A card is a step, never a task,
  so a build of thirty tasks still reads at a glance.
- A flow never scrolls sideways. Where it does not fit side by side, it goes from top to bottom in
  the same order.
- Nothing is placed by hand, so every feature is read the same way.
- A table of a reply takes "up to the full width of the pane/tab to reduce wrapping": wider than the
  text where its cells need it, in the chat alone. A cell has "a max width of ~60 characters", and a
  short column, like a size or a date, stays on one line. A small screen scrolls it sideways, "at a
  reasonable table width", 720 points, and never squeezes it: "The goal is READABILITY".

## Where things belong

- **What the human adds is part of the message box.** "It should be clear those comments are 'part'
  of the composer." They leave with the normal send, and stand there with the words they are about.
- **An answer is one of them.** "Answering questions should behave like commenting a line, or
  commenting an image: it should be put in the composer!" An answer that left at once made
  "answering multiple questions" start a turn each. It stands in the message box under its question,
  the chat goes to the next question, and all the answers leave together. Until they do, the
  question is calm, and the session still needs the human.
- **A press on an answer only picks it.** The pick waits in the message box, a second press takes it
  out, and "Send 2 answers" under the questions "sends them together and starts the next turn". It
  is the same on every question, and the button is the message box's own send: a comment that waits
  there goes along. Paseo's app on a phone lets no plugin send, so there the button is Paseo's.
- **What the agent chose alone is commented on, not switched.** A list of those choices was proposed
  with a button to change one: "Instead of "change it" it should behave like our comment system imo.
  I can just click one and enter text, and it goes in the composer. I like the idea though." Why and
  what else was possible are open on each card, since a press is the field's. The list calls for
  nothing: its count over the message box is grey, and nothing lights, moves, or notifies.
- **A press opens the field itself.** A click on a paragraph, or words dragged over, "should open
  the comment field directly ... I don't think the extra steps adds anything". It closes "if they
  click anywhere else", unless something is written in it.
- **A remark on a picture has a place.** "I want to be able to write a note _at a location_, with
  X/Y. I don't care about drawing": a press on the picture opens the field there, and there is no
  tool to choose. "Tapping should put a note at the X/Y location. Dragging should do the box".
- **A picture opens ready for notes.** "I'd like it to be the default mode ... I don't want two
  clicks": a picture of the chat, the message box, a report, or a tab has no button to find first,
  and with nothing written it closes as easily as a view. All the notes stand on the right, "I liked
  seeing all comments". A picture is "never zoom over 100% by default".
- **A mouse moves an open picture.** "Scrollwheel should zoom, middle click hold should pan": the
  wheel needs no key, and the left button stays the notes'.
- **The keys are the message box's.** "Enter should comment, CMD + Enter should send. Shift + Enter
  for line jumps like the normal composer." After Enter in the comment of a paragraph, "the focus
  should go to the next paragraph, not the composer".
- **An open picture has Enter and Esc.** "Enter should add to the chat. Escape should leave." Enter
  adds a picture with no notes too, and the message box behind it never gets either key. Notes that
  would be lost are asked about once, and Esc again leaves.
- **A question can be answered days later, with nothing else open.** "I want context, pros and cons,
  ... Like uraeda's clarifications." It shows what exists, an example with real names, and what
  speaks for and against each answer.
- **A question starts unfolded in the chat.** "It should start unfolded in the chat, not in the
  inbox/overview": while it waits, all of it is open under the last reply, on a phone too, and a
  press on its title folds it. The inbox's list and the overview keep it short.
- **An unread reply is read from its start.** A session with a finished reply that the human did not
  read opens with the first line of that reply at the top of its chat. A reply that fits the pane, a
  read session, a turn that runs, and a chat left scrolled up open as before. It is no setting, and
  it marks nothing as read.
- **A small reply never hides the answer.** "Another agent wakes up the session with some pointless
  info and the original session replies with 'all good'", and "I have to scroll back up, sometimes
  up 3/4 messages above, to find the actual 'last message'". A reply is small when something other
  than the human woke the session, it has under 500 characters and less than half of those of the
  answer, and it asks nothing. The chat then opens at the answer, and small replies in a row all
  belong to it. One quiet line over the answer counts them and gives the words of the newest in
  full, since a short "the release failed" matters, and a press goes to them. They stay where they
  are in the chat. Any other reply is the new answer (`paseo/shared/turn.ts`). Agents are told the
  same (`paseo/server/reply.ts`): one or two sentences when nothing changes for the human, else the
  whole answer again.
- **A last reply is read in seconds.** "Good formatting, visual hierarchy, graphics, buttons", with
  "the same amount of information. If anything, I would want a bit more. I just want to be able to
  digest it almost instantly". It is the agent's own text: a headline, then blocks between the words
  for questions, pictures, commands, numbers, changed words, and what is missing, each drawn where
  it stands (`paseo/shared/reply.ts`). Nothing that the agent wrote disappears: what cannot be drawn
  is shown as words. A question has the colour of what needs the human until it is answered, and its
  buttons are off while its turn runs. The choices made for them stand under the reply, three in
  sight and the others folded.
- **Both apps read one text.** `paseo/tests/replies/` has the texts of Moyo Code with what is read
  in each, and the plugin's reader gives the same.
- **A question says how far its answer reaches**, such as "For the widget only", when it could be
  taken for a rule.
- **A picture is seen without a press.** "I shouldn't have to click a small line to see images btw.
  Should have small thumbnails at least." One that the agent read is small in its row. Once Paseo
  folds the turn into "Read 3 files", they stand at the end of the chat, but for those that the last
  reply shows itself.
- **The views know no project.** "Should be pretty agnostic to the project": the names of platforms,
  steps, and parts are the agent's words, never a list in the plugin.

## The phone

The same views, in the same order, 390 points wide. Text that wraps takes the full width, and icons,
counts, and times go on the line of the title. An overview never opens by itself there.

A field, and what a press opens at the end of the chat, open in a sheet: it stays above the
keyboard, and is read from its top. The end of the chat draws it (`paseo/client/chat-sheets.tsx`),
never the card that opened it: a turn that ends folds that card away, and the sheet would close on
the words that are typed.
