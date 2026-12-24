#!/usr/bin/env bash
# `scripts/paseo-sandbox.sh [--port N] [--folder DIR]`: a Paseo with the plugin of this checkout and
# made-up sessions in every state, as `just paseo-sandbox` starts it to try the views, until Ctrl+C.
#
# - It is apart from the person's Paseo: its home, its projects, and its port are its own, and it
#   never reads theirs. It needs the `paseo` command, and no account: a provider of
#   `paseo/samples/` plays the agents.
# - Its projects look like GitHub's to Paseo, and `paseo/samples/gh.ts` is its `gh`: the pull
#   requests are made up, and nothing reaches GitHub.
# - Each start builds the projects and the sessions again. The home keeps who it is, so a browser or
#   a phone that has opened it finds it again.
# - The plugin runs from this checkout: `paseo --home <folder>/home plugin reload uraeda` after a
#   change.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
folder=$root/.sandbox-paseo
port=4430
while [ $# -gt 0 ]; do
  case $1 in
    --port) port=$2; shift 2 ;;
    --folder) mkdir -p "$2"; folder=$(cd "$2" && pwd); shift 2 ;;
    *) echo "paseo-sandbox: unknown flag $1: it takes --port N and --folder DIR" >&2; exit 2 ;;
  esac
done
command -v paseo >/dev/null || {
  echo "paseo-sandbox: the paseo command is missing: install Paseo from https://paseo.sh, 0.22.3 or later" >&2
  exit 1
}

mkdir -p "$folder"
# It deletes what it made at each start, so it never works in a folder that holds something else.
mark=$folder/.paseo-sandbox
if [ ! -e "$mark" ] && [ -n "$(ls -A "$folder")" ]; then
  echo "paseo-sandbox: $folder holds other files: name an empty folder, or a new one" >&2
  exit 1
fi
touch "$mark"
exec 9>"$folder/lock"
flock -n 9 || {
  echo "paseo-sandbox: it already runs, at $(cat "$folder/address" 2>/dev/null): stop it, or name another --folder" >&2
  exit 1
}
[ "$port" != 0 ] || port=$(node -e 'const s = require("net").createServer().listen(0, "127.0.0.1", () => { console.log(s.address().port); s.close(); })')
echo "http://127.0.0.1:$port" >"$folder/address"

# Nothing of the session that runs this script, nor of the person's Paseo, reaches this one.
while IFS= read -r name; do unset "$name"; done < <(env | sed -n 's/^\(PASEO[A-Z_]*\)=.*/\1/p')
home=$folder/home
for kept in server-id daemon-keypair.json push-tokens.json; do
  [ ! -e "$home/$kept" ] || { mkdir -p "$folder/kept" && cp -p "$home/$kept" "$folder/kept/"; }
done
rm -rf "$home" "$folder/projects" "$folder/remotes" "$folder/bin" "$folder/sessions.log"
mkdir -p "$home" "$folder/projects" "$folder/remotes" "$folder/bin"
printf '#!/bin/sh\nexec node "%s" "$@"\n' "$root/paseo/samples/gh.ts" >"$folder/bin/gh"
chmod +x "$folder/bin/gh"
[ ! -d "$folder/kept" ] || cp -p "$folder/kept/"* "$home/"

# Each folder of a sample project is a branch: `main`, and the others on top of it.
git() { command git -c user.name=Sample -c user.email=sample@example.com "$@"; }
for sample in "$root"/paseo/samples/projects/*; do
  project=$folder/projects/$(basename "$sample")
  git init -q -b main "$project"
  cp -R "$sample/main/." "$project/"
  git -C "$project" add -A
  git -C "$project" commit -qm "The project"
  # Its remote has some commits more, for the project's page to pull.
  remote=$folder/remotes/$(basename "$sample").git
  git clone -q --bare "$project" "$remote"
  tree=$(git -C "$remote" rev-parse 'main^{tree}')
  for title in "Shows the day in full" "Keeps the order of the list" "Reads long names whole"; do
    git -C "$remote" update-ref refs/heads/main \
      "$(git -C "$remote" commit-tree -p main -m "$title" "$tree")"
  done
  # Paseo reads a GitHub address, and asks `gh` about the branches. Git still reaches the folder.
  address=https://github.com/example/$(basename "$sample").git
  git -C "$project" remote add origin "$address"
  git -C "$project" config "url.$remote.insteadOf" "$address"
  git -C "$project" fetch -q origin
  for branch in "$sample"/2*; do
    [ -d "$branch" ] || continue
    git -C "$project" switch -qc "$(basename "$branch")" main
    cp -R "$branch/." "$project/"
    git -C "$project" add -A
    git -C "$project" commit -qm "The feature's files"
    git -C "$project" switch -q main
  done
done

plugin() { printf '"%s": { "source": "directory", "path": "%s", "enabled": true }' "$1" "$2"; }
cat >"$home/config.json" <<CONFIG
{
  "daemon": { "listen": "127.0.0.1:$port" },
  "pluginsEnabled": true,
  "plugins": {
    $(plugin uraeda "$root/paseo"),
    $(plugin uraeda-samples "$root/paseo/samples")
  },
  "features": { "webUi": { "enabled": true }, "dictation": { "enabled": false } }
}
CONFIG
PATH="$folder/bin:$PATH" PASEO_RELAY_ENABLED=false paseo daemon run --home "$home" >"$folder/daemon.log" 2>&1 9>&- &
daemon=$!
trap 'kill "$daemon" 2>/dev/null; wait "$daemon" 2>/dev/null || true' EXIT
trap 'exit 0' INT TERM

ours() { paseo --home "$home" "$@"; }
for _ in $(seq 60); do
  kill -0 "$daemon" 2>/dev/null || break
  [ "$(ours plugin ls 2>/dev/null | grep -c running)" != 2 ] || break
  sleep 0.5
done
if [ "$(ours plugin ls 2>/dev/null | grep -c running)" != 2 ]; then
  echo "paseo-sandbox: it did not start:" >&2
  tail -n 20 "$folder/daemon.log" >&2
  ours plugin ls >&2 || true
  exit 1
fi

echo "http://127.0.0.1:$port"
echo "The first time: allow the plugin, then pick Uraeda in Settings > Sidebar."
echo "Its folder is $folder. The sessions come one after the other; Ctrl+C stops it."
node -e '
  import(process.argv[1]).then(({ SCENES }) => {
    for (const { project, branch = "", prompt, attached = "" } of SCENES.toReversed())
      console.log([project, branch, prompt, attached].join("|"));
  });' "$root/paseo/samples/server/scenes.ts" |
  while IFS="|" read -r project branch prompt attached; do
    where=(--new-workspace local)
    if [ -n "$branch" ]; then
      # A branch without files of its own starts where `main` is.
      git -C "$folder/projects/$project" rev-parse -q --verify "refs/heads/$branch" >/dev/null ||
        git -C "$folder/projects/$project" branch "$branch" main
      where=(--new-workspace worktree --worktree-mode checkout-branch --branch "$branch")
    fi
    [ -z "$attached" ] || where+=(--image "$root/paseo/samples/projects/$project/$attached")
    (cd "$folder/projects/$project" &&
      ours run --no-wait -q "${where[@]}" --provider stage --label "stage=$prompt" "$prompt" \
        </dev/null >>"$folder/sessions.log" 2>&1) || echo "paseo-sandbox: no session for: $prompt" >&2
  done
echo "All the sessions are there."
wait "$daemon"
