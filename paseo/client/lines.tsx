import { unmarked } from "../shared/answers.ts";
import type { PluginSidebarViewProps } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { type ReactNode, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { MONO, type Press, size, thin } from "./look.ts";
import { Leaves } from "./slide.tsx";

type Side = PluginSidebarViewProps;

/** How many lines a list at the foot shows, before it is asked for more. */
export const STEP = 8;

const pressed = ({ theme }: Side, hovered = false, on = false) => ({
  borderRadius: 8,
  marginHorizontal: 6,
  backgroundColor: on
    ? thin(theme.colors.foreground, 0.09)
    : hovered
      ? thin(theme.colors.foreground, 0.05)
      : "transparent",
});

export function lineOf({ theme, layout: { compact } }: Side) {
  const { small, base } = size(theme);
  const color = theme.colors.foregroundMuted;
  return {
    muted: { fontSize: small + (compact ? 1 : 0), lineHeight: compact ? 18 : 16, color },
    title: { fontSize: base - 1 + (compact ? 2 : 0), lineHeight: 20, color },
  };
}

export function SideButton({
  icon,
  label,
  view,
  onPress,
}: {
  icon: string;
  label: string;
  view: Side;
  onPress(): void;
}) {
  const box = view.layout.compact ? 44 : 24;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ hovered }: Press) => ({
        width: box,
        height: box,
        borderRadius: 6,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: hovered ? view.theme.colors.surface2 : "transparent",
      })}
    >
      <Icon name={icon} size={14} color={view.theme.colors.foregroundMuted} />
    </Pressable>
  );
}

/** The line that opens a list, and folds it back. */
export function Fold({
  view,
  icon,
  title,
  many,
  open,
  press,
}: {
  view: Side;
  /** The name of an icon, or what is drawn in its place. */
  icon: ReactNode;
  title: string;
  /** How many it holds, for a list whose number says something. */
  many?: number;
  open: boolean;
  press(): void;
}) {
  const color = view.theme.colors.foregroundMuted;
  return (
    <Pressable
      accessibilityRole="button"
      aria-expanded={open}
      accessibilityLabel={many ? `${title} sessions: ${many}` : `${title} sessions`}
      onPress={press}
      style={({ hovered }: Press) => ({
        ...pressed(view, hovered),
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingHorizontal: 6,
        minHeight: view.layout.compact ? 44 : 30,
      })}
    >
      <View style={{ width: 16, alignItems: "center" }}>
        {typeof icon === "string" ? <Icon name={icon} size={14} color={color} /> : icon}
      </View>
      <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Text style={lineOf(view).muted}>{title}</Text>
        {many ? (
          <Text style={{ ...lineOf(view).muted, fontFamily: MONO, fontVariant: ["tabular-nums"] }}>
            {many}
          </Text>
        ) : null}
      </View>
      <Icon name={open ? "ChevronDown" : "ChevronRight"} size={14} color={color} />
    </Pressable>
  );
}

export function More({ view, left, press }: { view: Side; left: number; press(): void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={press}
      style={({ hovered }: Press) => ({
        ...pressed(view, hovered),
        paddingLeft: 30,
        paddingVertical: view.layout.compact ? 12 : 7,
      })}
    >
      <Text style={lineOf(view).muted}>{`Show more, ${left} left`}</Text>
    </Pressable>
  );
}

/** A session that is done with: its title, and its project. */
export function Line({
  item,
  word,
  view,
  on,
  leaves = false,
  press,
  back,
}: {
  item: { title: string; project: string };
  /** What it is, for a screen reader: "settled". */
  word: string;
  view: Side;
  on: boolean;
  leaves?: boolean;
  press(): void;
  /** Takes it back among the sessions. */
  back?(): void;
}) {
  const [over, setOver] = useState(false);
  const { muted, title } = lineOf(view);
  const { compact } = view.layout;
  const name = unmarked(item.title);
  const button = back && (compact || over);
  return (
    <Leaves on={leaves}>
      <View onPointerEnter={() => setOver(true)} onPointerLeave={() => setOver(false)}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${name}, ${word}`}
          onPress={press}
          aria-selected={on}
          style={{
            ...pressed(view, over && !compact, on),
            paddingVertical: compact ? 8 : 5,
            paddingLeft: 30,
            paddingRight: compact && back ? 48 : 8,
          }}
        >
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <Text numberOfLines={1} style={{ ...title, flex: 1 }}>
              {name}
            </Text>
            {button && !compact ? <View style={{ width: 20 }} /> : null}
          </View>
          <Text numberOfLines={1} style={{ ...muted, opacity: 0.75 }}>
            {item.project}
          </Text>
        </Pressable>
        {button ? (
          <View style={{ position: "absolute", right: compact ? 6 : 10, top: compact ? 5 : 3 }}>
            <SideButton icon="Undo2" label={`Take ${name} back`} view={view} onPress={back} />
          </View>
        ) : null}
      </View>
    </Leaves>
  );
}
