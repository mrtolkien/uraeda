// The `gh` of the sandbox: it answers what Paseo and the plugin ask of GitHub about the sample
// branches, from the made-up pull requests of the scenes. Nothing reaches GitHub.
import { execFileSync } from "node:child_process";
import { basename, dirname } from "node:path";
import { type Scene, SCENES } from "./server/scenes.ts";

const args = process.argv.slice(2);
const git = (...words: string[]) => execFileSync("git", words, { encoding: "utf8" }).trim();
const say = (data: unknown) => process.stdout.write(`${JSON.stringify(data)}\n`);
const refuse = (words: string) => {
  process.stderr.write(`${words}\n`);
  process.exitCode = 1;
};
/** The project of the folder that it runs in, from a worktree too. */
const projectHere = () =>
  basename(dirname(git("rev-parse", "--path-format=absolute", "--git-common-dir")));

const sceneWith = (project: string, branch: string) =>
  SCENES.find((one) => one.pull && one.project === project && one.branch === branch);
const sceneNumbered = (number: number) => SCENES.find(({ pull }) => pull?.number === number);

const repository = (name: string) => ({
  owner: { login: "example" },
  name,
  defaultBranchRef: { name: "main" },
  isFork: false,
  parent: null,
});

const checksOf = ({ pull }: Scene) => [
  {
    __typename: "CheckRun",
    name: "test",
    status: pull?.checks === "pending" ? "IN_PROGRESS" : "COMPLETED",
    conclusion:
      pull?.checks === "pending" ? "" : pull?.checks === "failure" ? "FAILURE" : "SUCCESS",
    detailsUrl: "https://github.com/example/runs/1",
  },
];

function pullOf(scene: Scene) {
  const { number, conflicts, merged } = scene.pull!;
  return {
    number,
    url: `https://github.com/example/${scene.project}/pull/${number}`,
    title: scene.progress?.["title"] ?? scene.prompt,
    state: merged ? "MERGED" : "OPEN",
    isDraft: false,
    additions: 128,
    deletions: 41,
    baseRefName: "main",
    headRefName: scene.branch,
    headRepositoryOwner: { login: "example" },
    updatedAt: new Date().toISOString(),
    mergedAt: merged ? new Date().toISOString() : null,
    reviewDecision: null,
    mergeable: conflicts ? "CONFLICTING" : "MERGEABLE",
  };
}

function view(named = "") {
  const number = Number(/(?:^|\/pull\/)(\d+)$/.exec(named)?.[1]);
  const scene = number
    ? sceneNumbered(number)
    : sceneWith(projectHere(), git("branch", "--show-current"));
  if (!scene) return refuse("no pull requests found for this branch");
  say({ ...pullOf(scene), statusCheckRollup: checksOf(scene) });
}

/**
 * The queries of Paseo's poll, which ask for many branches at once: each `alias: repository(…)` of
 * the query gets its pull requests, or the checks of one.
 */
function graphql(query: string) {
  const data: Record<string, unknown> = {
    rateLimit: { limit: 5000, remaining: 4999, resetAt: new Date(Date.now() + 3e6).toISOString() },
  };
  const parts = query.split(/(\w+): repository\(owner: "[^"]*", name: "([^"]*)"\)/);
  for (let at = 1; at < parts.length; at += 3) {
    const [alias = "", name = "", body = ""] = parts.slice(at, at + 3);
    const branch = /pullRequests\(headRefName: "([^"]*)"/.exec(body)?.[1];
    const number = Number(/pullRequest\(number: (\d+)\)/.exec(body)?.[1]);
    const scene = branch === undefined ? sceneNumbered(number) : sceneWith(name, branch);
    const rollup = scene && { contexts: { nodes: checksOf(scene) } };
    data[alias] = {
      ...repository(name),
      ...(branch === undefined
        ? { pullRequest: { commits: { nodes: [{ commit: { statusCheckRollup: rollup } }] } } }
        : { pullRequests: { nodes: scene ? [pullOf(scene)] : [] } }),
    };
  }
  say({ data });
}

const [command, verb] = args;
const asked = args.find((arg) => arg.startsWith("query="))?.slice("query=".length);
if (command === "pr" && verb === "view") view(args[2]);
else if (command === "repo" && verb === "view") say(repository(projectHere()));
else if (command === "api" && asked) graphql(asked);
// Who is signed in: someone, so that Paseo goes on.
else if (command === "api" && args.at(-1) === "user") say({ login: "example" });
else if (command === "auth" && verb === "status") say("Logged in, in the sandbox alone.");
else if (command === "--version") process.stdout.write("gh version 2.0.0 (sandbox)\n");
else refuse("The sandbox's gh does not answer this.");
