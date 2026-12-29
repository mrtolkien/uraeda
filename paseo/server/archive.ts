import type { PluginArchiveWarning, PluginServerContext } from "@getpaseo/plugin/server";
import { newMessages, openQuestions } from "../shared/inbox.ts";
import { readProgress } from "../shared/progress.ts";
import { isSettled } from "../shared/settled.ts";
import { type Stored, storedSessionsOf } from "./session.ts";

/** Paseo's own mark on a session that another one started. It has no row in the sidebar. */
export const PARENT = "paseo.parent-agent-id";

/** Longer words make the warning a page. */
const LONGEST = 100;

type Candidate = Stored & { status?: string; background?: boolean };

const quoted = (words: string) => {
  const line = words.replace(/\s+/g, " ").trim();
  return `“${line.length > LONGEST ? `${line.slice(0, LONGEST - 1).trimEnd()}…` : line}”`;
};

/** What a session still asks and says, in a sentence for each. A settled one is done with. */
function waiting({ status, lastStatus, metadata = {} }: Candidate) {
  if (isSettled({ status: status ?? lastStatus ?? "idle", metadata })) return [];
  const [question, ...questions] = openQuestions(metadata);
  const [message, ...messages] = newMessages(metadata);
  return [
    ...(question
      ? [
          {
            code: "question",
            message: questions.length
              ? `${questions.length + 1} questions wait for your answer, such as ${quoted(question.question)}`
              : `A question waits for your answer: ${quoted(question.question)}`,
          },
        ]
      : []),
    ...(message
      ? [
          {
            code: "message",
            message: messages.length
              ? `${messages.length + 1} messages are not read, such as ${quoted(message.about)}.`
              : `A message is not read: ${quoted(message.about)}.`,
          },
        ]
      : []),
  ];
}

/**
 * An archive takes a workspace out of the sidebar, with what its sessions still ask and say. Paseo
 * shows each warning, and archives once the user says so again.
 */
export function guardArchive(server: PluginServerContext) {
  server.addHook("workspace.archive.before", async ({ workspace }, { paseo }) => {
    const { entries } = await paseo.agents.list({
      filter: { workspaceId: workspace.id },
      page: { limit: 200 },
    });
    const listed = entries
      .map(({ agent }): Candidate => agent)
      .filter((agent) => agent.workspaceId === workspace.id);
    const sessions = (listed.length ? listed : await storedSessionsOf(workspace)).filter(
      (agent: Candidate) =>
        !agent.archivedAt && !agent.internal && !agent.background && !agent.labels?.[PARENT],
    );
    const found = sessions.map((agent) => ({ agent, said: waiting(agent) }));
    const asking = found.filter(({ said }) => said.length > 0);
    // With one session, the workspace's own name says whose it is.
    const warnings: PluginArchiveWarning[] = asking.flatMap(({ agent, said }) => {
      const name = readProgress(agent.metadata ?? {}).title ?? agent.title ?? "A session";
      const of = sessions.length > 1 ? `${name}: ` : "";
      return said.map(({ code, message }) => ({ code, message: `${of}${message}` }));
    });
    return warnings.length ? { warnings } : undefined;
  });
}
