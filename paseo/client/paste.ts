import { Keyboard, Platform, TextInput, type TurboModule, TurboModuleRegistry } from "react-native";

/** What Paseo's app on iPhone prepares a message box with, so that it takes pictures. */
interface PasteModule extends TurboModule {
  registerTextInput(
    id: string,
    config: { disableCopyPaste: boolean; smartPunctuation: string },
  ): void;
  unregisterTextInput(id: string): void;
}

/** A field on the screen, with what React Native keeps on it. */
interface Field {
  __nativeTag?: number;
  __internalInstanceHandle?: { memoizedProps?: { dataSet?: { composerInput?: string } } };
}

/** The message box that has the keyboard: Paseo marks each of its own, also for a page. */
function focusedBox(): number | undefined {
  const field = TextInput.State.currentlyFocusedInput() as Field | null;
  const marks = field?.__internalInstanceHandle?.memoizedProps?.dataSet;
  return marks && "composerInput" in marks ? field?.__nativeTag : undefined;
}

/**
 * WORKAROUND(paseo 0.22.4): on iPhone, a picture that is pasted in the box of a new session goes to
 * the chat behind it, and the person sees nothing. iOS gives the new box the text view of an older
 * one, and `@mattermost/react-native-paste-input` leaves the older one's name on it. A box that takes
 * the keyboard is prepared again from nothing, under its own name.
 * remove-when: `applyDynamicSubclassing` in `PasteInputModule.mm` names a view again when it already
 * has its class.
 */
export function mendPaste() {
  if (Platform.OS !== "ios") return () => {};
  const module = TurboModuleRegistry.get<PasteModule>("PasteInputModule");
  if (!module) return () => {};
  const shown = Keyboard.addListener("keyboardDidShow", () => {
    const tag = focusedBox();
    if (tag === undefined) return;
    const id = `PasteInput_${tag}`;
    module.unregisterTextInput(id);
    module.registerTextInput(id, { disableCopyPaste: false, smartPunctuation: "default" });
  });
  return () => shown.remove();
}
