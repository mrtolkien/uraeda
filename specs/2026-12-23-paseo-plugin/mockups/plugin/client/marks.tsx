import { Platform, Text } from "react-native";
import { thin, type Theme } from "./look";

const MONO = Platform.select({
  ios: "Menlo",
  web: "ui-monospace, Menlo, monospace",
  default: "monospace",
});

/** An agent's short line inside a `Text`: its code and bold are drawn, and nothing else is read. */
export function Marks({ text, theme }: { text: string; theme: Theme }) {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*)/).map((part, index) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <Text
          key={index}
          style={{
            fontFamily: MONO,
            fontSize: (theme.fontSize?.base ?? 14) - 1,
            backgroundColor: thin(theme.colors.foreground, 0.1),
          }}
        >
          {part.slice(1, -1)}
        </Text>
      );
    }
    if (part.startsWith("**") && part.length > 4) {
      return (
        <Text key={index} style={{ fontWeight: "600" }}>
          {part.slice(2, -2)}
        </Text>
      );
    }
    return part;
  });
}
