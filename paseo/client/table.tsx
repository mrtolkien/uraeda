import { Markdown } from "@getpaseo/plugin/client/ui";
import { type ReactNode, useLayoutEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { longestCells, shortColumns } from "./blocks.ts";
import { size, type Theme } from "./look.ts";
import { type Room, TableRoom, watchRoom } from "./web.ts";

/** The width of a letter, as a part of its size. */
const LETTER = 0.5;
/** The human asked for it: a line of a cell holds about 60 letters at most. */
const WIDEST = 60;

/** The human asked for it: a small screen scrolls a table that is drawn at a width one can read. */
const LEAST = 720;

/** A table of a reply: no word is cut, a short column stays on one line, and no line is too long. */
export function Table({ text, theme }: { text: string; theme: Theme }) {
  const [width, setWidth] = useState(0);
  const letters = Math.floor(Math.max(width, LEAST) / (size(theme).content * LETTER));
  const longest = useMemo(() => longestCells(text), [text]);
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <TableRoom
        short={shortColumns(longest, letters)}
        widest={`${WIDEST * LETTER}em`}
        least={LEAST}
        // Filling the text's width would make the lines of a long cell longer than the widest.
        fill={longest.every((cell) => cell <= WIDEST)}
      >
        <Markdown>{text}</Markdown>
      </TableRoom>
    </View>
  );
}

/**
 * Gives what is in it the width it asks for, from the width of the text up to the whole pane, with
 * the text's column in its middle.
 */
export function Wide({ on, children }: { on: boolean; children: ReactNode }) {
  const column = useRef<View>(null);
  const [room, setRoom] = useState<Room | null>(null);
  useLayoutEffect(() => (on ? watchRoom(column.current, setRoom) : undefined), [on]);
  const wide = on && room !== null && room.left >= 1 ? room : null;
  return (
    <View ref={column}>
      <View
        pointerEvents="box-none"
        style={
          wide ? { width: wide.width, marginLeft: -wide.left, alignItems: "center" } : undefined
        }
      >
        <View style={wide ? { minWidth: wide.own, maxWidth: "100%" } : undefined}>{children}</View>
      </View>
    </View>
  );
}
