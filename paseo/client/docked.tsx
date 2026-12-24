import { type ReactNode, useLayoutEffect, useRef } from "react";
import { View } from "react-native";
import type { PageNode } from "./web.ts";
import { dock } from "./web-dock.ts";

/** Draws a pill's content inside the message box: see `dock`. Nothing shows until it is there. */
export function Docked({
  place,
  children,
}: {
  /** The same function at each drawing. */
  place(box: PageNode): PageNode | null;
  children: ReactNode;
}) {
  const home = useRef<View>(null);
  const body = useRef<View>(null);
  useLayoutEffect(() => dock(home.current, body.current, place), [place]);
  return (
    <View
      ref={home}
      style={{ position: "absolute", width: 0, height: 0, overflow: "hidden", opacity: 0 }}
    >
      <View ref={body}>{children}</View>
    </View>
  );
}
