import { Icon, TextInput } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useSyncExternalStore } from "react";
import {
  Keyboard,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  Text,
  type TextInputKeyPressEventData,
  View,
} from "react-native";
import { type Press, size, type Theme } from "./look.ts";
import { hasKeyboard, toEnd } from "./web.ts";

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

interface Key {
  key: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  isComposing?: boolean;
  keyCode?: number;
}
/** An input method's own ↵ picks a word: it ends no comment. */
const COMPOSES = 229;

/**
 * A comment's field, with the keys of the message box: ↵ is done with it, ⌘↵ sends the message with
 * it, and ⇧↵ starts a line. A keyboard on the screen has its ↵ for a new line only.
 */
export const commentKeys =
  ({ keep, send, leave }: { keep(): void; send(): void; leave(): void }) =>
  (event: NativeSyntheticEvent<TextInputKeyPressEventData>) => {
    const { key, metaKey, ctrlKey, shiftKey, isComposing, keyCode } = event.nativeEvent as Key;
    if (isComposing || keyCode === COMPOSES) return;
    const strong = metaKey || ctrlKey;
    const act =
      key === "Escape"
        ? leave
        : key !== "Enter" || shiftKey || !(strong || hasKeyboard())
          ? null
          : strong
            ? send
            : keep;
    if (!act) return;
    event.preventDefault();
    event.stopPropagation();
    act();
  };

/** When a keyboard that says nothing is taken as gone: it closes in half of this. */
const GONE = 1000;
let leaving = false;
const watchers = new Set<() => void>();
const setLeaving = (next: boolean) => {
  leaving = next;
  for (const changed of watchers) changed();
};

/** Before a field goes away: the phone's app gives the keyboard to the next field otherwise. */
export function hideKeyboard() {
  if (Platform.OS === "web") return;
  if (Keyboard.isVisible() && !leaving) {
    setLeaving(true);
    const over = () => {
      clearTimeout(timer);
      hidden.remove();
      setLeaving(false);
    };
    const hidden = Keyboard.addListener("keyboardDidHide", over);
    const timer = setTimeout(over, GONE);
  }
  Keyboard.dismiss();
}

/**
 * True while the keyboard of the phone's app closes. A message box whose height changes at that time
 * stays where the keyboard held it, over the chat: what changes it waits for the end.
 */
export const useKeyboardLeaving = () =>
  useSyncExternalStore(
    (changed) => {
      watchers.add(changed);
      return () => watchers.delete(changed);
    },
    () => leaving,
  );

/** How long a sheet of the phone's app takes to open. */
const OPENED = 400;
/** The keyboard that comes moves the sheet, which takes the focus away at once: a person never does. */
const TAKEN = 250;

/** In the phone's app, gives a field its focus once its sheet is open, and back when the keyboard took it. */
function useFocus(autoFocus: boolean) {
  const field = useRef<{ focus(): void }>(null);
  const given = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const native = Platform.OS !== "web";
  useEffect(() => {
    if (autoFocus && !native) toEnd(field.current);
    if (native && autoFocus) timer.current = setTimeout(() => field.current?.focus(), OPENED);
    return () => clearTimeout(timer.current);
  }, [autoFocus, native]);
  return {
    ref: field as never,
    autoFocus: autoFocus && !native,
    onFocus() {
      given.current = Date.now();
    },
    onBlur() {
      if (native && Date.now() - given.current < TAKEN)
        timer.current = setTimeout(() => field.current?.focus(), 50);
    },
  };
}

/** A text field that grows with its words and never scrolls. */
export function Growing({
  theme,
  compact,
  label,
  placeholder,
  words,
  autoFocus = false,
  least = 64,
  change,
  press,
}: GrowingProps) {
  const { base } = size(theme);
  const focus = useFocus(autoFocus);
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
        {...focus}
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

/** How long a dialog takes to place the keys itself. */
const DRAWN = 50;

export function Button({
  label,
  hint,
  icon,
  theme,
  strong,
  first = false,
  tall,
  off,
  wraps = false,
  onPress,
}: {
  label: string;
  /** The keys that do the same. */
  hint?: string | undefined;
  icon?: string;
  theme: Theme;
  strong?: boolean;
  /** It has the keys as soon as it is drawn, on a computer: ↵ presses it. */
  first?: boolean;
  tall?: boolean;
  off?: boolean;
  /** Its words are an agent's: they take a second line where they have no room. */
  wraps?: boolean;
  onPress(): void;
}) {
  const { colors } = theme;
  const ink = strong ? colors.accentForeground : colors.foreground;
  const button = useRef<View>(null);
  useEffect(() => {
    if (!first || !hasKeyboard()) return;
    // A dialog gives the keys to its own close button first.
    const timer = setTimeout(() => button.current?.focus(), DRAWN);
    return () => clearTimeout(timer);
  }, [first]);
  return (
    <Pressable
      ref={button}
      accessibilityRole="button"
      disabled={off}
      onPress={onPress}
      style={({ hovered }: Press) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        ...(wraps
          ? { flexShrink: 1, minHeight: tall ? 40 : 28, paddingVertical: 4 }
          : { height: tall ? 40 : 28 }),
        paddingHorizontal: 12,
        borderRadius: 7,
        borderWidth: strong ? 0 : 1,
        borderColor: colors.border,
        opacity: off ? 0.45 : 1,
        backgroundColor: strong ? colors.accent : hovered ? colors.surface2 : "transparent",
      })}
    >
      {icon ? <Icon name={icon} size={15} color={ink} /> : null}
      <Text
        style={{
          ...(wraps ? { flexShrink: 1 } : {}),
          color: ink,
          fontSize: size(theme).small + 1,
          fontWeight: "500",
        }}
      >
        {label}
      </Text>
      {hint ? (
        <Text aria-hidden style={{ color: ink, opacity: 0.7, fontSize: size(theme).small }}>
          {hint}
        </Text>
      ) : null}
    </Pressable>
  );
}
