import { unmarked } from "../shared/answers.ts";
import type { PluginSidebarViewProps } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Button } from "./controls.tsx";
import type { Draft } from "./drafts.ts";
import { LIFT } from "./glass.ts";
import { SideButton } from "./lines.tsx";
import { thin } from "./look.ts";
import { BOX, Name, Under } from "./row.tsx";
import { Smooth } from "./smooth.tsx";

/** A session that is written and not started: an open circle stands where the others have their state. */
export function DraftRow({
  draft,
  view,
  active,
  onPress,
  discard,
}: {
  draft: Draft;
  view: PluginSidebarViewProps;
  active: boolean;
  onPress(): void;
  discard(): void;
}) {
  const [over, setOver] = useState(false);
  const [asks, setAsks] = useState(false);
  const { colors } = view.theme;
  const { compact } = view.layout;
  const title = unmarked(draft.title) || "New session";
  // An empty one has nothing to lose.
  const ask = () => (draft.title ? setAsks(!asks) : discard());
  return (
    <View
      onPointerEnter={() => setOver(true)}
      onPointerLeave={() => setOver(false)}
      style={{ paddingHorizontal: 6, paddingBottom: 2 }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}. Draft`}
        aria-selected={active}
        onPress={onPress}
        onLongPress={compact ? ask : undefined}
        style={{
          ...BOX,
          backgroundColor: thin(colors.foreground, active ? LIFT.open : over ? LIFT.over : 0),
        }}
      >
        <View style={{ width: 16, alignItems: "center", paddingTop: 3 }}>
          <Icon name="CircleDashed" size={13 + (compact ? 1 : 0)} color={colors.foregroundMuted} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Name
            view={view}
            title={title}
            strong={active}
            fontWeight="400"
            buttons={over && !compact ? 1 : 0}
          />
        </View>
      </Pressable>
      {over && !compact ? (
        <View style={{ position: "absolute", right: 10, top: 4 }}>
          <SideButton icon="X" label={`Discard ${title}`} view={view} onPress={ask} />
        </View>
      ) : null}
      <Smooth>
        {asks ? (
          <Under view={view} words="You cannot get back a draft that you discard.">
            <Button
              label="Discard"
              icon="Trash2"
              tall={compact}
              theme={view.theme}
              onPress={discard}
            />
            <Button label="Keep" tall={compact} theme={view.theme} onPress={() => setAsks(false)} />
          </Under>
        ) : null}
      </Smooth>
    </View>
  );
}
