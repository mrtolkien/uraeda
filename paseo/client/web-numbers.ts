import { Platform } from "react-native";
import { digitOf, heldAfter, type NumberKeys, numberKeysOf } from "./numbers.ts";
import { type PageEvent, page } from "./web.ts";

/** As long as Paseo waits before it shows the numbers of its own sidebar: ⌘C does not flash them. */
const DELAY = 150;

/** What this file asks of the page. Only Paseo's desktop app has `paseoDesktop`. */
const host = page as unknown as {
  paseoDesktop?: object;
  /** What is being handled now. */
  event?: { code?: string };
  navigator: {
    userAgent: string;
    keyboard?: { getLayoutMap(): Promise<{ get(code: string): string | undefined }> };
  };
} | null;

/** A phone's app has no page: an iPad with a keyboard jumps with ⌘, and an Android one with Ctrl. */
export const numberKeys = (): NumberKeys =>
  numberKeysOf(
    host
      ? { browser: !host.paseoDesktop, mac: /Mac/.test(host.navigator.userAgent) }
      : { browser: false, mac: Platform.OS === "ios" },
  );

/**
 * Whether the top row of the keyboard types other signs than its digits, as a French one does with
 * "&". Paseo matches ⌘ or Ctrl with a digit by what is typed, and Alt by the place of the key. It
 * is asked once: the plugin adds its action before the sidebar takes it, as they asked in order.
 */
export const otherSigns: Promise<boolean> = (async () => {
  if (numberKeys() === "Alt") return false;
  const map = await host?.navigator.keyboard?.getLayoutMap().catch(() => undefined);
  // A page that says nothing of its keyboard counts as one that types digits.
  return (map?.get("Digit1") ?? "1") !== "1";
})();

/** The digit of the key being pressed: 0 outside a press, and for a key that a web page had. */
export const pressedDigit = () => digitOf(host?.event?.code ?? "");

/** Says when the modifier of the number keys is held, and when it is not anymore. */
export function watchModifier(held: (now: boolean) => void): () => void {
  if (!page) return () => {};
  const from = page;
  const keys = numberKeys();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const set = (now: boolean) => {
    clearTimeout(timer);
    if (now) timer = setTimeout(() => held(true), DELAY);
    else held(false);
  };
  const key = (event: PageEvent) => {
    const now = heldAfter(keys, event);
    if (now !== null) set(now);
  };
  // A window that loses the keys never hears that they were let go.
  const drop = () => set(false);
  from.addEventListener("keydown", key, { capture: true });
  from.addEventListener("keyup", key, { capture: true });
  from.addEventListener("blur", drop);
  from.document.addEventListener("visibilitychange", drop);
  return () => {
    clearTimeout(timer);
    from.removeEventListener("keydown", key, { capture: true });
    from.removeEventListener("keyup", key, { capture: true });
    from.removeEventListener("blur", drop);
    from.document.removeEventListener("visibilitychange", drop);
  };
}

/** A terminal has the keys: the programs in it use Ctrl with a digit. */
export const inTerminal = () =>
  Boolean(page?.document.activeElement?.closest('[data-testid="terminal-surface"], .xterm'));
