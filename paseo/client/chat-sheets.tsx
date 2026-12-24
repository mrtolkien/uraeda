import { useEffect } from "react";
import { atChat, useComments, viewOf } from "./comments.ts";
import { useOpenField } from "./fields.ts";
import type { Entry } from "./inbox.ts";
import type { Theme } from "./look.ts";
import { AnswerForm } from "./question.tsx";
import { useWriting } from "./reply.tsx";
import { Sheet } from "./sheet.tsx";

/**
 * The sheets of a phone's chat, for an answer and for a comment. They are drawn at the end of the
 * chat, which stays when a turn ends and its cards are folded away.
 */
export function ChatSheets({
  inbox,
  begun,
  ...props
}: {
  inbox: readonly Entry[];
  agentId: string;
  theme: Theme;
  compact: boolean;
  /** Once something of an answer is written. */
  begun(id: string): void;
}) {
  const { agentId, theme, compact } = props;
  const { field, shut } = useOpenField(agentId);
  const kept = useComments(agentId);
  const id = field?.id;
  const entry =
    field?.kind === "answer" ? inbox.find((one) => one.item.id === id && one.waits) : undefined;
  const comment =
    field?.kind === "comment"
      ? kept.comments.find((one) => one.id === id && one.open && atChat(one.open))
      : undefined;
  const { close, draw } = useWriting({
    agentId,
    theme,
    compact,
    kept,
    field: comment,
    view: () => comment && viewOf({ agentId, reply: comment.reply, block: comment.block }),
  });
  // It was sent, closed, or taken away elsewhere.
  const isOver = field !== null && !entry && !comment;
  useEffect(() => {
    if (isOver) shut();
  }, [isOver, shut]);
  return (
    <>
      <Sheet title="Your answer" open={entry !== undefined} close={shut}>
        {entry?.item.kind === "question" ? (
          <AnswerForm
            key={entry.item.id}
            question={entry.item.question}
            options={entry.item.options}
            entry={entry}
            begun={() => begun(entry.item.id)}
            {...props}
          />
        ) : null}
      </Sheet>
      <Sheet title="Your comment" open={comment !== undefined} close={() => close("hide")}>
        {draw(comment?.passage ?? null)}
      </Sheet>
    </>
  );
}
