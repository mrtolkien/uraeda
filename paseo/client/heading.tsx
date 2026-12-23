import { Icon } from "@getpaseo/plugin/client/ui";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { accentInk, type Theme, type } from "./look.ts";

/** A part of a view: its icon and its size say that something new starts. */
export function Heading({
  icon,
  title,
  theme,
  children,
}: {
  icon: string;
  title: string;
  theme: Theme;
  /** What can be done with the whole part, at the end of its line. */
  children?: ReactNode;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 28 }}>
      <Icon name={icon} size={17} color={accentInk(theme)} />
      <Text accessibilityRole="header" style={{ ...type(theme).h2, flex: 1 }}>
        {title}
      </Text>
      {children}
    </View>
  );
}
