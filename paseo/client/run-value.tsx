import { Text, View } from "react-native";
import { type Theme, type } from "./look.ts";
import { Marks } from "./marks.tsx";

/** The data that a script asked an agent for, laid out to be read, not as code. */

/** Past this depth, the data is written as it is. */
const DEEPEST = 4;
const nameOf = (key: string) => {
  const words = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ");
  return `${words.charAt(0).toUpperCase()}${words.slice(1).toLowerCase()}`;
};
const isPlain = (value: unknown) => value === null || typeof value !== "object";

function Words({ value, theme }: { value: unknown; theme: Theme }) {
  const look = type(theme);
  if (value === null || value === "")
    return <Text style={look.quiet}>{value === null ? "None" : "Empty"}</Text>;
  return (
    <Text selectable style={look.body}>
      {typeof value === "boolean" ? (
        value ? (
          "Yes"
        ) : (
          "No"
        )
      ) : (
        <Marks text={String(value)} theme={theme} />
      )}
    </Text>
  );
}

export function Value({
  value,
  theme,
  depth = 0,
}: {
  value: unknown;
  theme: Theme;
  depth?: number;
}) {
  const look = type(theme);
  if (isPlain(value)) return <Words value={value} theme={theme} />;
  if (depth >= DEEPEST) return <Words value={JSON.stringify(value)} theme={theme} />;
  if (Array.isArray(value)) {
    if (!value.length) return <Text style={look.quiet}>None</Text>;
    // Each thing of a list is a card of its own, and each word of one a line.
    const cards = !value.every(isPlain);
    return (
      <View style={{ gap: cards ? 10 : 4 }}>
        {value.map((item, index) =>
          cards ? (
            <View
              key={index}
              style={{
                padding: 12,
                borderRadius: 10,
                borderWidth: 1,
                borderColor: theme.colors.border,
              }}
            >
              <Value value={item} theme={theme} depth={depth + 1} />
            </View>
          ) : (
            <View key={index} style={{ flexDirection: "row", gap: 8 }}>
              <Text style={look.quiet}>•</Text>
              <View style={{ flex: 1 }}>
                <Words value={item} theme={theme} />
              </View>
            </View>
          ),
        )}
      </View>
    );
  }
  return (
    <View style={{ gap: 10 }}>
      {Object.entries(value as object).map(([key, one]) => (
        <View key={key} style={{ gap: isPlain(one) ? 2 : 8 }}>
          <Text style={{ ...look.meta, fontWeight: "700" }}>{nameOf(key)}</Text>
          <Value value={one} theme={theme} depth={depth + 1} />
        </View>
      ))}
    </View>
  );
}
