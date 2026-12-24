# Distribution

> "I want the CLI to be simple to install even without a package manager. Ideally it should compile
> to a small native binary."

Uraeda ships as that binary, `ura`: the CLI, the pages of `ura serve`, and the Obsidian plugin the
vault's sync carries to the phone, all inside it. Beside it, the plugin for Paseo is installed by
Paseo itself, the app that runs it. A runtime is a program the user must install first, like Node.

## Rules

- Installing Uraeda needs no runtime and no package manager. _So:_ `ura serve` embeds its JavaScript
  and CSS, and fetches nothing when it runs. A release has a shell installer, and Homebrew is one
  more way to install, never the only one.
- The binary stays as small as possible while bringing in necessary features, and no size limit
  fails a build. _So:_ a feature that adds a dependency measures what it adds: a fix that cost 78 KB
  lost to one that cost nothing.
- The plugin for Paseo comes from this repository: Paseo installs and updates it from the `paseo/`
  folder of the default branch. _So:_ it is in no release and in no store, and a merge is what
  updates it. The library that draws its diagrams is a file of the folder, since an install that
  runs npm would need a package manager.
- Everything a release ships is inside `ura`, released from one tag, with one version. _So:_ the
  phone's Obsidian plugin is written into the vault by the `ura` that serves it, and reaches the
  phone through the sync, never through a store of its own.
- A release is published by CI, from its version tag. _So:_ nobody publishes from their own machine,
  and a branch that edits the release workflow cannot publish.

## Why

One binary installs in one step, and its pages and plugin cannot mismatch the commands that write
the same files. A size limit turns every dependency into an argument with a number, and stops a
build for a few kilobytes: judgement keeps the binary small. Publishing from CI, on a tag, means
users install what the repository holds. History: [Run UI](../done/2026-10-14-run-ui.md).

## Alternatives considered

- A fixed size limit in CI, or the human's approval of every measured growth: each stopped builds
  for a few kilobytes, and was asked about again by the next feature that added a dependency.
- The plugin for Paseo inside `ura`, installed by a command of it: always the same version, but the
  two share nothing.
- An npm package run on the user's Node, the earlier way: a runtime nothing else in Uraeda needs.

## Applies to

- [`crates/cli/`](/crates/cli/), [`crates/serve/`](/crates/serve/),
  [`crates/vault/`](/crates/vault/), `paseo/`, [`.github/workflows/`](/.github/workflows/),
  [`dist-workspace.toml`](/dist-workspace.toml), and every feature that adds a dependency or changes
  how Uraeda is installed or released
