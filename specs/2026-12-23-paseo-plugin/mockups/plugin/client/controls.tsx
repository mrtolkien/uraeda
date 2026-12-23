import { Icon, TextInput } from "@getpaseo/plugin/client/ui";
import {
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  Text,
  type TextInputKeyPressEventData,
  View,
} from "react-native";
import { type Press, size, type Theme } from "./look";

interface GrowingProps {
  theme: Theme;
  compact: boolean;
  label: string;
  placeholder: string;
  words: string;
  autoFocus?: boolean;
  /** The height it starts with. */
  least?: number;
  change(words: string): void;
  press?(event: NativeSyntheticEvent<TextInputKeyPressEventData>): void;
}

/** ⌘↵ keeps the words, and esc leaves the field. */
export const keys =
  ({ keep, leave }: { keep(): void; leave(): void }) =>
  (event: NativeSyntheticEvent<TextInputKeyPressEventData>) => {
    const { key, metaKey, ctrlKey } = event.nativeEvent as TextInputKeyPressEventData & {
      metaKey?: boolean;
      ctrlKey?: boolean;
    };
    if (key === "Escape") leave();
    if (key === "Enter" && (metaKey || ctrlKey)) {
      event.preventDefault();
      keep();
    }
  };

/** A text field that grows with its words and never scrolls. */
export function Growing({
  theme,
  compact,
  label,
  placeholder,
  words,
  autoFocus,
  least = 64,
  change,
  press,
}: GrowingProps) {
  const { base } = size(theme);
  const type = {
    padding: 12,
    paddingBottom: 4,
    fontSize: compact ? 16 : base,
    lineHeight: compact ? 23 : 21,
  };
  return (
    <View style={{ minHeight: least }}>
      {/* The same words, unseen, give the field its height. */}
      <Text aria-hidden style={{ ...type, opacity: 0 }}>{`${words}\u200b`}</Text>
      <TextInput
        autoFocus={autoFocus}
        multiline
        scrollEnabled={false}
        accessibilityLabel={label}
        value={words}
        onChangeText={change}
        onKeyPress={press}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.foregroundMuted}
        style={{
          ...type,
          position: "absolute",
          left: 0,
          right: 0,
          top: 0,
          bottom: 0,
          color: theme.colors.foreground,
          textAlignVertical: "top",
          ...(Platform.OS === "web" ? { outlineWidth: 0, overflow: "hidden" } : {}),
        }}
      />
    </View>
  );
}

export function IconButton({
  icon,
  label,
  theme,
  onPress,
}: {
  icon: string;
  label: string;
  theme: Theme;
  onPress(): void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      style={({ hovered }: Press) => ({
        width: 28,
        height: 28,
        borderRadius: 6,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: hovered ? theme.colors.surface2 : "transparent",
      })}
    >
      <Icon name={icon} size={14} color={theme.colors.foregroundMuted} />
    </Pressable>
  );
}

export function Button({
  label,
  icon,
  theme,
  strong,
  tall,
  off,
  onPress,
}: {
  label: string;
  icon?: string;
  theme: Theme;
  strong?: boolean;
  tall?: boolean;
  off?: boolean;
  onPress(): void;
}) {
  const { colors } = theme;
  const ink = strong ? colors.accentForeground : colors.foreground;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={off}
      onPress={onPress}
      style={({ hovered }: Press) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        height: tall ? 40 : 28,
        paddingHorizontal: 12,
        borderRadius: 7,
        borderWidth: strong ? 0 : 1,
        borderColor: colors.border,
        opacity: off ? 0.45 : 1,
        backgroundColor: strong ? colors.accent : hovered ? colors.surface2 : "transparent",
      })}
    >
      {icon ? <Icon name={icon} size={15} color={ink} /> : null}
      <Text style={{ color: ink, fontSize: size(theme).small + 1, fontWeight: "500" }}>
        {label}
      </Text>
    </Pressable>
  );
}
