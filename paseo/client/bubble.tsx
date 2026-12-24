import { Icon } from "@getpaseo/plugin/client/ui";
import { type RefObject, useLayoutEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { Choice } from "./choice.ts";
import { MONO, type Press, size, type Theme } from "./look.ts";
import { BUBBLE, marginOf } from "./web-choice.ts";

const HEIGHT = 32;
const GAP = 6;
/** How far into a framed part it reaches: less than the frame's padding over its first line. */
const LAP = 8;
/** About how wide it is, with some space on both sides. */
const WIDE = 150;
/** A page leaves no width to what stands in the margin, and breaks words anywhere to fit in it. */
const WHOLE = { flexShrink: 0 } as const;

/**
 * Stands at the words that are selected, or in the margin beside the part that is chosen, where it
 * covers nothing. A narrow chat has no margin: it is then over the corner of the part.
 */
export function Bubble({
  at,
  theme,
  part,
  room,
  framed = false,
  onPress,
}: {
  at: Choice["at"];
  theme: Theme;
  part: RefObject<View | null>;
  /** How wide the part is: the button stays over it. */
  room: number;
  /** The part has a frame of its own: the button lies on its top edge, where it hides no words. */
  framed?: boolean;
  onPress(): void;
}) {
  const { colors } = theme;
  const [wide, setWide] = useState(0);
  const [margin, setMargin] = useState(false);
  useLayoutEffect(() => setMargin(marginOf(part.current) > WIDE), [part, room]);
  const left = at ? Math.max(0, Math.min(at.left - wide / 2, room - wide)) : null;
  const over = framed ? LAP - HEIGHT : -HEIGHT - GAP;
  const top = at ? (at.under ? at.top + GAP : at.top - HEIGHT - GAP) : margin ? -3 : over;
  return (
    <View
      testID={BUBBLE}
      onLayout={(event) => setWide(event.nativeEvent.layout.width)}
      style={{
        position: "absolute",
        zIndex: 2,
        top,
        ...(left !== null
          ? { left }
          : margin
            ? { left: "100%", marginLeft: 16 }
            : { right: framed ? 12 : 0 }),
        // Its width is known a moment after it is drawn.
        opacity: wide ? 1 : 0,
        borderRadius: 8,
        backgroundColor: colors.surface2,
        boxShadow: "0 2px 10px rgba(0, 0, 0, 0.28)",
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={at ? "Comment on the selected words" : "Comment on this paragraph"}
        onPress={onPress}
        style={({ hovered }: Press) => ({
          flexDirection: "row",
          alignItems: "center",
          gap: 7,
          height: HEIGHT,
          paddingLeft: 10,
          paddingRight: 8,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: hovered ? colors.foregroundMuted : colors.border,
        })}
      >
        <View style={WHOLE}>
          <Icon name="MessageSquarePlus" size={15} color={colors.foreground} />
        </View>
        <Text
          numberOfLines={1}
          style={{
            color: colors.foreground,
            fontSize: size(theme).base,
            fontWeight: "500",
            ...WHOLE,
          }}
        >
          Comment
        </Text>
        <Text
          numberOfLines={1}
          style={{
            color: colors.foregroundMuted,
            fontSize: size(theme).small,
            fontFamily: MONO,
            ...WHOLE,
          }}
        >
          ↵
        </Text>
      </Pressable>
    </View>
  );
}
