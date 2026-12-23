---
ui: true
---

# Discovery, round 01: Paseo plugin

## Summary

The proposal asks for four things inside Paseo, the app that runs the human's agents: comments under
a paragraph of a reply, the components an agent changed shown live in a tab, a board of proposals,
and a sidebar that says what each session is for and does now. Paseo's plugin API reaches all four.
The two parts at risk were tried in an isolated Paseo, on 2026-12-23: a comment under a paragraph,
and one of Moyo's real Mac components in a tab at 60 frames a second. Uraeda already prints the
state a sidebar needs, `ura status --json`, and holds the proposals as Markdown. What is in the way
is Uraeda's own rules: a plugin is TypeScript, which the stack and the toolchain leave out. The
research recap is `projects/uraeda/research/2026-12-23-paseo-plugin-research.md`.

## Findings

### Paseo's plugin system

Paseo 0.22.3 is installed. A plugin is a folder of TypeScript that Paseo compiles itself, with a
client entry that runs in the app on the desktop, the web, iOS, and Android, and a server entry that
runs in a Node process of the daemon, with files and commands
([plugin reference](https://paseo.sh/docs/reference/plugins.md)).

- The spike's plugin ran from a plain folder with no `package.json`, no install, and no build. Types
  and a type check need npm packages, for development only.
- Client code is React Native. HTML and the page's own API are allowed only in a file kept for the
  web, so a view made of React Native parts is also the phone's.
- Installing a plugin trusts it: its server side runs with the user's rights, with no sandbox.
- `paseo plugin install <folder>` takes a local folder, a Git repository, an npm package, or a name
  of the registry.

| Part of the proposal | What the API gives                                                       |
| -------------------- | ------------------------------------------------------------------------ |
| Comments             | a renderer that replaces a reply's, a pill above the message box, `send` |
| Components           | a tab, a stream of bytes from the server side, a tool for the agent      |
| Board                | a full screen, calls to the server side, workspaces and agents to start  |
| Sidebar              | a replacement for the sidebar's list, which the user selects once        |

### Comments under a paragraph

The spike replaced each reply with the same text cut in blocks, each drawn by Paseo's own Markdown
component. Seen working, in a browser at 1280 and 390 points wide:

- a reply with a list, code, and a table looks like Paseo's own, and text can be selected across
  blocks;
- a button appears on the paragraph under the pointer, a field opens below it, and the comment stays
  under the paragraph;
- a pill above the message box, "Send 1 comment", sent one message: the passage as a quote, then the
  comment;
- a reply that streams for two seconds kept 60 frames a second, with no long task.

What it showed is missing: the comments were kept in memory, so a reload of the app loses them, and
sending removed them. A phone has no pointer, so the button needs another way in there. Only the
first plugin that replaces replies wins: another plugin that restyles them would conflict.

### Other plugins for the same needs

The registry listed 1,047 plugins on 2026-12-23. The closest ones, read as source or documentation,
and not run:

- [Smooth Chat](https://github.com/joaorrios/paseo-plugins/tree/main/plugins/smooth-chat) is the
  closest for comments, and is MIT licensed. The user selects an excerpt and presses ⌘L. A number
  marks the excerpt, a chip waits in the message box, and the next message carries every quote with
  its note. Comments are kept on the host. Another plugin can add comments through it. On Android it
  cuts the latest reply in excerpts to tap. It says of the iPhone "not tested yet".
- Smooth Chat differs from the proposal in two ways. The comment sits behind its number, not under
  the paragraph. On the desktop, it finds its place in Paseo's page and in the app's internal
  modules, so "some features turn off on Paseo builds the plugin does not recognize yet". It also
  holds a Markdown message box, previews, and a library, each with a switch.
- `neunzig-zehn/annotations` and `iicdii/annotate` comment on selected text, and drive the app's
  page from outside too.
- `shengdinghu/inline-comments` adds margin cards and a phone sheet. A second session summarizes the
  comments before the agent sees them.
- [Runway](https://github.com/junhodo/paseo-runway) is a sidebar as a queue, with "Goal" and "Now".
  It has no feature, step, or task, and it moves rows by state.
- `zedobaia/devices` shows phones' simulators in a tab, as still pictures, several a second. It
  shows no Mac component.
- [Kanban for Paseo](https://github.com/ActiveChooN/kanban-md-paseo) is a board in a tab, on its own
  files and its own command, not the vault's proposals.

### Native components in a tab

Moyo's components are written with Native Shell (NSH) 0.10.1, which draws real AppKit views on a
Mac. NSH has a `--headless` mode, whose windows sit below the desktop picture and still take input,
and Moyo's gallery opens one story alone with `bare=1` in its link. The spike ran a copy of that
gallery hidden, on the story `chatReactions.reactAll`, and showed it in a Paseo tab, 2400 by 1600
pixels. No window was seen, and macOS asked for no permission.

| Measured in the tab                          | Result                                  |
| -------------------------------------------- | --------------------------------------- |
| Frames drawn, at rest and while scrolling    | 60 a second, longest gap 17.7 ms        |
| From a click to its visible result, 8 clicks | 36 to 57 ms, median 43 ms               |
| Drawing one frame in the hidden app          | 2 to 5 ms                               |
| Video sent                                   | 0.8 Mbit/s at rest, 3.1 while scrolling |
| The hidden app, a debug build                | 18% of one core, 350 MB                 |

Clicks, hover, scrolling with its bounce, typing in the message field, and a popover all worked.

How it works, since the obvious ways fail:

- A small library is loaded in the app's own process. It draws the window's layers with `CARenderer`
  in a Metal texture, encodes them with the Mac's H.264 encoder, and writes them to a Unix socket.
  The plugin's server side forwards the packets, and the tab decodes them with `VideoDecoder` on a
  canvas. The desktop app's pages are a secure origin, which `VideoDecoder` needs.
- Capturing the hidden window with ScreenCaptureKit gave 17 frames a second, and none for a window
  outside every display. Moyo's own notes say 15 to 25.
- A popover is a window of its own in NSH: each child window is drawn and laid over the first.
- A click posted to the app is lost, since its window is never the active one: it must be handed to
  the view under the pointer.

`VideoDecoder` belongs to browsers, so Paseo's iPhone and Android apps have no such canvas.
[Judgement] A still picture that refreshes is within reach there. AdvCraft is a Godot game, with no
AppKit views: it needs another way to be drawn, which was not tried.

### What a session is for, and does now

- Paseo names a session after its first message. Of the 14 sessions listed on the human's Mac on
  2026-12-23, two are called "Start the uraeda development flow for obsidian://open?vault=", and
  this one "Big boy feature time:". Of the first eight, five belong to no feature.
- `ura status --json` gives, for each worktree, the step, who it waits on, and while building the
  task: its number, its title, and how many are done of how many. It took 1.7 seconds on Uraeda's
  repository.
- Paseo gives a session's status, whether it needs attention and why (`finished`, `error`,
  `permission`), and the commands still running after its turn.

[Tug](https://github.com/kocienda/tug) shows two lines per session, "for" and "now", each about 65
characters and starting with a verb. A second model writes both: it reads the session as it runs, at
the end of each turn and every 60 seconds (`tugrust/crates/tugcast/src/feeds/overview_agent.rs`).
Runway does the same with a smaller model, only for sessions the user opens. Tug's step count is not
written by that model: it is derived from the record the agent must keep anyway.

### Tug's language and workflow

Tug is MIT licensed. Read in its source, not run:

- one dot carries the state: a blue pulse works, a yellow pulse waits on a person, a green pulse is
  ready for a decision, a still green is finished and not seen, a ring is idle, red is an error;
- a long command never turns yellow, and "not seen" ends only when the user opens the session;
- rows keep one height, and nothing animates unless it is live (`tuglaws/animation-doctrine.md`);
- rows never move by state: the user orders them;
- a reply cannot be commented by passage: the nearest is a pasted quote.

[Judgement] Its workflow has four ideas Uraeda lacks: a question asked mid-build that says what was
found, guessed, and tried; replies that never repeat what the screen already shows; a figure whose
title is its finding; and a plain-words summary of each piece of work. It has no approval of a spec,
keeps its plans outside git, and needs a dozen words of its own, which go against
[principles I, II, and III](/specs/CONSTITUTION.md).

### Where Uraeda's rules meet a plugin

| Decision                                         | What it says                                                       | What the plugin needs                              |
| ------------------------------------------------ | ------------------------------------------------------------------ | -------------------------------------------------- |
| [Stack](/specs/decisions/stack.md)               | "Everything runs in the one `ura` binary, in Rust", "no Node"      | TypeScript, run by Paseo's own Node                |
| [Toolchain](/specs/decisions/toolchain.md)       | no check "needs Node, pnpm, or Vite+"                              | a type check, which runs on Node                   |
| [Distribution](/specs/decisions/distribution.md) | "Everything a release ships is inside `ura`", one tag, one version | kept, if `ura` holds the plugin's files            |
| [Stack](/specs/decisions/stack.md)               | the pages and the plugin "hold no workflow logic"                  | kept: every state and every write comes from `ura` |

## The code

### Important reads

- [`crates/vault/plugin/main.js`](/crates/vault/plugin/main.js): the board of today, 1,845 lines of
  plain JavaScript, embedded in `ura`. It holds the columns, the rank rule (`placeAt`), the merge of
  two cards, and the tags.
- [`crates/core/src/steps.rs`](/crates/core/src/steps.rs): the step, `task`, and `TaskProgress`,
  which `ura status --json` prints.
- [`crates/vault/src/notes.rs`](/crates/vault/src/notes.rs): what `ura vault` reads and writes, one
  frontmatter field at a time.
- [`crates/serve/assets/ura.js`](/crates/serve/assets/ura.js): comments on a spec's passage, the
  model the proposal names.

### The proposal's path and existing actions

1. **A reply arrives.** Today the human copies a passage in the message box, or scrolls between the
   two. With the plugin, they write under the paragraph.
2. **The agent changes a component.** Today it links a gallery that is a web page, about two minutes
   late. With the plugin, it opens the story in a tab beside the chat.
3. **An idea becomes a feature.** Today the board is in Obsidian, and the human starts a session by
   pasting a link. With the plugin, the board and the start are in Paseo.
4. **Several sessions run.** Today the sidebar shows first messages. With the plugin, it shows the
   work and who it waits on.

Existing actions that meet it: a reply that Paseo removes on a rewind takes its unsent comments with
it; a session that is archived keeps them in the plugin's data; a proposal edited in Obsidian and in
Paseo at once is one file, so the later save must not erase the other.

### Rules and their owners

- A feature's step and task: `crates/core`, read by the CLI and the pages.
- A proposal's place on the board: `placeAt` of the Obsidian plugin alone. A second board needs it
  in `ura`, so that the rule has one home.

### Likely changes

- A new folder for the plugin, `paseo/`, and its embedding, with option A of Q3.
- [`crates/cli/src/`](/crates/cli/src/): a command that installs or updates the plugin, with option
  A of Q3.
- [`justfile`](/justfile), [`flake.nix`](/flake.nix), the workflows of `.github/`: the plugin's type
  check, with options A and C of Q3.
- [`specs/decisions/stack.md`](/specs/decisions/stack.md) and
  [`toolchain.md`](/specs/decisions/toolchain.md), with every option but B of Q3.
- [`docs/`](/docs/), [`INSTALL.md`](/INSTALL.md), [`CONTRIBUTING.md`](/CONTRIBUTING.md).

## The proposal

### The four parts are not one design

The proposal allows a split: "you can suggest to break it down into future sessions so it stays
manageable". The comments' store and message are reused by comments on components, and the board
needs a rule moved to `ura` first. The components need a native library and changes in Moyo.

### "Mac first" and "native" exclude the phone for components

The tab's video needs a browser's decoder, which Paseo's phone apps do not have. The proposal keeps
the phone for "quick proposals capture and basic steering", so nothing it asks is lost.

## Worth it and feasibility

[Judgement] The comments and the sidebar answer two of the three complaints of the proposal, and
rest on documented API. The components answer the third, and cost the most to keep: a native library
that follows macOS and NSH. The board answers none of them: Obsidian's works.

- Checked by a run: the comments, the tab, the stream, the input, at the figures above.
- Checked in the documentation: the sidebar, the screen, the agent's tool, starting a workspace.
- A plugin of Paseo can break with a release of Paseo: the API is young, and its reference names
  parts added in 0.8, 0.16, and 0.19.

## Not checked

- Paseo's iPhone app: the spike was seen at a phone's width in a browser, never on a phone.
- A Godot component in a tab.
- Two components streamed at once, and a stream to another machine.
- The cost of a small model that writes the two lines: no call was measured.
- Tug was read, never run.
