---
status: answered
---

# Clarifications, round 01: Paseo plugin

> [!NOTE]
>
> Answered on 2026-12-23.
>
> - Verdict: worth building, with changes. All four parts can work in Paseo, and they are better
>   built as three features than as one.
> - The biggest risk was tested: one of Moyo's real Mac components ran in a Paseo tab, at 60 frames
>   a second. Clicks, scrolling, and typing worked.
> - A free plugin, Smooth Chat, is close to the comments you describe. Q2 asks whether to build them
>   or to use it.
> - The recommended home of the plugin changes two of your decisions, on the stack and on the
>   toolchain.
> - A session that belongs to no feature needs something to write its two lines. A model that does
>   it spends a little on each message.
> - Four points are settled without you, under "Check these": read them before the questions.

## Context

### Goal

The [proposal](proposal.md) asks for "an orchestrator that fits my workflow, not the other way
around", built on Paseo. You comment in the middle of a reply, use the components an agent changed,
and handle proposals. You see at a glance what each session is for, does now, and needs from you. It
works when you stop scrolling between a long reply and the message box, use the components view
again, and can follow long sessions. [Tug](https://github.com/kocienda/tug) is the model for the
sidebar's look and for ideas on the workflow.

### Today

| Need                           | Today                                                                | What was tried or read for the plugin                        |
| ------------------------------ | -------------------------------------------------------------------- | ------------------------------------------------------------ |
| Comment on a reply             | copy the passage, or scroll                                          | works, in a test Paseo                                       |
| Use a changed component        | Moyo's web gallery, outside the session                              | works in a tab, with Moyo's native Mac component             |
| Proposals                      | the [Obsidian board](/crates/vault/plugin/main.js)                   | Paseo has the screen for it, and `ura` reads the same files  |
| What a session is for and does | its first message, "Start the uraeda development flow for obsidian…" | `ura status` already knows the step, and the task of a build |

Among the 1,047 plugins of Paseo's registry, one comes close for the comments,
[Smooth Chat](https://github.com/joaorrios/paseo-plugins/tree/main/plugins/smooth-chat), and Q2 is
about it. None was found for the rest: the closest sidebar,
[Runway](https://github.com/junhodo/paseo-runway), has no feature and no task.

### Scope

The four parts of the proposal, on the Mac first. The proposal leaves three things for later: the
map of what blocks what, comment threads, and a feed of all sessions. Rounds and specs are still
answered and reviewed where they are today.

### Sources

- Paseo's plugin reference and source, Tug's source, and the closest plugins of its registry.
- The vault's board, the core's steps, and the decisions, linked in the discovery.
- Two experiments, run in a Paseo apart from yours. What the questions rely on is in
  [discovery](discovery-01.md).

## Check these

- **Components are streamed, not embedded.** The real Mac component runs hidden and its picture
  plays in the tab, about 43 ms after your click. Moyo comes first. AdvCraft, a Godot game, needs
  another way, which was not tried. See [discovery](discovery-01.md#native-components-in-a-tab).
- **Components stay on the Mac.** Paseo's phone app cannot play that video, so a phone gets a still
  picture at best. See [discovery](discovery-01.md#native-components-in-a-tab).
- **Comments sent while the agent works** wait for the end of its turn, and never interrupt it. Sent
  ones stay under their paragraph, marked as sent. See
  [discovery](discovery-01.md#comments-under-a-paragraph).
- **Tug's ideas for the workflow itself** become a change of their own, apart from the plugin. The
  first two are a mid-build question that says what was found, guessed, and tried, and replies that
  never repeat what the screen shows. See [discovery](discovery-01.md#tugs-language-and-workflow).

## Q1: Should the four parts be one feature, or several, and which comes first?

You wrote that the work can be broken down "into future sessions so it stays manageable". Each
feature has its own questions, views, spec, and pull request. The comments come before the
components in every option, because notes on a component reuse how comments are kept and sent. The
board needs a rule moved from the Obsidian plugin to `ura` first, and Obsidian's board works in the
meantime. More in [discovery](discovery-01.md#the-four-parts-are-not-one-design).

Why it matters: it decides what you can use first, and how much you review at once.

- **A (recommended). Build three features, one after the other: the plugin with comments and the
  sidebar, then the components, then the board.**
  - [pro] the first one answers two of your three complaints, long replies and long sessions.
  - [con] the components, your reason for "a real view", come second.
  - Why recommended: each part is in your hands sooner, and what you learn by using it changes the
    next. The other two become proposals in your notes as soon as you answer.
- **B. Build three features, with the components in the first one: the plugin with comments and
  components, then the sidebar, then the board.**
  - [pro] the view you stopped using comes back first.
  - [con] the first feature is the largest, with a native library, and changes in Moyo too.
- **C. Build everything as one feature.**
  - [pro] one round, one spec, and one look for all four.
  - [con] a very long spec to review, and nothing to use before the end.

**Answer:** A

## Q2: Should Uraeda have its own comments, or should you use Smooth Chat?

Example: you select a sentence of a reply, press ⌘L, and write "Let's fix this one next." Smooth
Chat puts a number beside the sentence, and your next message carries the quote and the note.

Smooth Chat is free, and does most of what you ask for today. It was read, not run. Two things
differ from your proposal: the comment hides behind its number instead of staying under the
paragraph, and it relies on Paseo's internals. Its documentation says that "some features turn off
on Paseo builds the plugin does not recognize yet". More in
[discovery](discovery-01.md#other-plugins-for-the-same-needs).

Why it matters: it decides whether the plugin has comments to build, or only the other three parts.

- **A (recommended). Build Uraeda's own comments, under the paragraph, with one button that sends
  them all.**
  - [pro] it is what you described, and the test of it uses only what Paseo documents.
  - [con] you wait for it, and Uraeda keeps code that another plugin nearly has.
  - Why recommended: comments you see in place are the point of your request. Comments on specs and
    on components can then look and work the same.
- **B. Use Smooth Chat for the comments, and build the other three parts.**
  - [pro] you can comment today, and there is less to build and to keep.
  - [con] a release of Paseo can turn the comments off until Smooth Chat follows, and its author has
    not tested the iPhone.

**Answer:** A

## Q3: Where does the plugin live, and how does it reach your Paseo?

A Paseo plugin is a folder of TypeScript that Paseo compiles itself: it needs no build step. Its
type check needs Node, on the machine that develops it. Two decisions stand in the way. The
[stack](../decisions/stack.md) says "no Node", and that everything is Rust or plain JavaScript in
the one `ura` binary. The [toolchain](../decisions/toolchain.md) says that no check needs Node. In
every option, the workflow's logic stays in `ura`, and the plugin only shows it. More in
[discovery](discovery-01.md#where-uraedas-rules-meet-a-plugin).

Why it matters: it changes two decisions, and sets whether the plugin and `ura` can get out of step.

- **A (recommended). Keep it in this repository, inside `ura`: one command, `ura install paseo`,
  puts it in Paseo and updates it.**
  - [pro] the plugin always matches the `ura` that it calls, as Obsidian's does today.
  - [con] the stack decision allows TypeScript for this folder, and the full check gains Node for
    its types.
  - Why recommended: it keeps your rule that "everything a release ships is inside `ura`", and users
    still install no runtime.
- **B. Give it a repository of its own, published in Paseo's registry.**
  - [pro] no decision here changes, and Paseo's users can find it.
  - [con] two versions to keep in step, and two pull requests for a change that touches both.
- **C. Keep it in this repository, and let Paseo install it from GitHub.**
  - [pro] nothing is added to `ura`.
  - [con] the same two decisions change, and the plugin can be newer or older than your `ura`.

**Answer:** C: This is separate from the ura cli. It should not re-use anything from the ura CLI.

For the moment we'll have them cohabitate but we'll remove the old CLI once all features are ported.

## Q4: Who writes what a session is for, and what it does now?

Example: one session builds the feature "Extension keys", at task 4 of 9. Another began with "The
photos page does not load", and belongs to no feature.

For the first, `ura` already knows the feature, the step, and the task. For the second, only the
conversation says it, and of your first eight sessions today, five are like that. Tug and Runway
have a second model read the session and write both lines. In every option, the state (working,
needs you, ready) comes from Paseo and `ura`, never from a model. More in
[discovery](discovery-01.md#what-a-session-is-for-and-does-now).

Why it matters: these two lines are what you read all day, and a model that writes them uses your
subscription.

- **A (recommended). Take them from Uraeda's files for a feature, and let a small model write them
  for the other sessions.** It runs when you send a message and when a turn ends.
  - Example: the first session shows "Extension keys · task 4 of 9: Save a key". The second shows
    "Fix access to the photos page · Reading the proxy's logs".
  - [pro] every session has two useful lines, and a feature's are exact.
  - [con] about two short calls to a small model for each message, whose cost was not measured.
  - Why recommended: it is the only option where the lines of every session stay up to date. A
    setting turns the model off.
- **B. Take them from Uraeda's files alone, and show the first message for the other sessions.**
  - Example: the second session stays "The photos page does not load", with no second line.
  - [pro] nothing spent, and nothing that can be wrong.
  - [con] most of your sessions gain only their state.
- **C. Ask each agent to write its own two lines, with a tool that the plugin gives it.**
  - Example: the second session's agent sets "Fix access to the photos page" itself.
  - [pro] no second model, and the agent knows best what it does.
  - [con] an agent forgets, so a line can stay old for an hour without a sign that it is.

**Answer:** A: No second model though, provide a tool to the agent and tell it to use to inform the
user of the progress.

Something like `set_title_and_progress` or similar. If it doesn't work well, we'll review that
later.

## Settled without the human

- **The Obsidian board** stays, and both boards edit the same files. See
  [discovery](discovery-01.md#rules-and-their-owners).
- **The sidebar replaces Paseo's list** once you select it in Paseo's settings, and Paseo's own
  comes back the same way. See [discovery](discovery-01.md#paseos-plugin-system).

**Notes:**

- **Components are streamed, not embedded.**: I think this should be its own feature and really
  depend on the project itself.

  We're also working on a paseo plugin for moyo extensions and it's working pretty well with web
  views.

- **Tug's ideas for the workflow itself**: Well it impacts what the plugin shows
