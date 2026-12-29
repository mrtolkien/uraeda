import { useEffect, useState } from "react";
import { atChat, useComments, viewOf } from "./comments.ts";
import { type OpenField, useOpenField } from "./fields.ts";
import type { Entry } from "./inbox.ts";
import type { Theme } from "./look.ts";
import { ChatAnswer } from "./question.tsx";
import { useCommentField } from "./reply.tsx";
import { Sheet } from "./sheet.tsx";

interface ChatProps {
  agentId: string;
  theme: Theme;
  compact: boolean;
}

/**
 * The sheets of a phone's chat, for an answer and for a comment. They are drawn at the end of the
 * chat, which stays when a turn ends and its cards are folded away.
 */
export function ChatSheets({
  inbox,
  put,
  ...props
}: ChatProps & {
  inbox: readonly Entry[];
  /** Keeps the card of a question at the end of the chat, as its own field does. */
  put(id: string, as: "begun" | "row"): void;
}) {
  const { field, shut } = useOpenField(props.agentId);
  // A sheet that closes is still on screen for a moment, so the last question stays.
  const [last, setLast] = useState<string | null>(null);
  if (field?.kind === "answer" && field.id !== last) setLast(field.id);
  const entry = inbox.find(({ item }) => item.id === last);
  const isOpen = field?.kind === "answer" && Boolean(entry?.waits);
  const isOver = field?.kind === "answer" && entry !== undefined && !entry.waits;
  useEffect(() => {
    if (isOver) shut();
  }, [isOver, shut]);
  return (
    <>
      {entry?.item.kind === "question" ? (
        <ChatAnswer
          key={entry.item.id}
          asked={entry.item}
          entry={entry}
          open={isOpen}
          close={shut}
          begun={() => put(entry.item.id, "begun")}
          answered={() => put(entry.item.id, "row")}
          {...props}
        />
      ) : null}
      <ChatComment field={field} shut={shut} {...props} />
    </>
  );
}

function ChatComment({
  field,
  shut,
  ...props
}: ChatProps & { field: OpenField | null; shut(): void }) {
  const { agentId } = props;
  const kept = useComments(agentId);
  const id = field?.kind === "comment" ? field.id : null;
  const comment = kept.comments.find((one) => one.id === id && one.open && atChat(one.open));
  const { close, draw } = useCommentField({
    ...props,
    kept,
    field: comment,
    view: () => comment && viewOf({ agentId, reply: comment.reply, block: comment.block }),
  });
  // It was kept, sent, or taken away elsewhere.
  const isOver = id !== null && !comment;
  useEffect(() => {
    if (isOver) shut();
  }, [isOver, shut]);
  return (
    <Sheet title="Your comment" open={comment !== undefined} close={() => close("hide")}>
      {draw({ inline: false, above: undefined, about: comment?.passage ?? null })}
    </Sheet>
  );
}
