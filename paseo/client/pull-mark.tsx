import { Icon } from "@getpaseo/plugin/client/ui";
import { Text, type TextStyle, View } from "react-native";
import { failedInk, type Theme } from "./look.ts";
import { type Pull, wordsOfPull } from "./pulls.ts";

const ICONS = { conflict: "GitMergeConflict", checks: "CircleX" } as const;

/** A pull request as its icon and its number. The icon says what keeps it from being merged. */
export function PullMark({ pull, theme, style }: { pull: Pull; theme: Theme; style: TextStyle }) {
  const { number, trouble } = pull;
  return (
    <View
      accessibilityLabel={wordsOfPull(pull)}
      style={{ flexDirection: "row", alignItems: "center", gap: 3 }}
    >
      <Icon
        name={trouble ? ICONS[trouble] : "GitPullRequest"}
        size={(style.fontSize ?? 11) + 1}
        color={trouble ? failedInk(theme) : theme.colors.foregroundMuted}
      />
      <Text style={style}>{`#${number}`}</Text>
    </View>
  );
}
