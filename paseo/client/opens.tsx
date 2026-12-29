import { useWorkspaceLayout } from "@getpaseo/plugin/client";
import { Icon, Markdown } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";
import { IS_PICTURE } from "../shared/pictures.ts";
import type { Shown } from "../shared/reply.ts";
import { accentInk, type Press, type Theme, type } from "./look.ts";
import { isAddress } from "./named.ts";

interface Props {
  one: Shown;
  workspaceId: string;
  theme: Theme;
  compact: boolean;
}

/** Whether it is a file whose picture can be drawn here. */
export const isDrawn = (path: string) => IS_PICTURE.test(path) && !isAddress(path);

/** What is shown by its name alone: an address, or a file that this app cannot draw. */
export function Opens(props: Props) {
  const { path, title } = props.one;
  return isAddress(path) ? (
    <Markdown>{`[${title || path}](${path})`}</Markdown>
  ) : (
    <OpensFile {...props} />
  );
}

/** A file that this app cannot draw, such as a live story: a press opens it beside the chat. */
function OpensFile({ one: { path, state, title }, workspaceId, theme, compact }: Props) {
  const layout = useWorkspaceLayout(workspaceId);
  const look = type(theme);
  const name = path.split(/[\\/]/).at(-1) ?? path;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${title || name}`}
      onPress={() =>
        void layout.open(
          { panelId: "paseo/file", params: { path } },
          { placement: { type: "beside" } },
        )
      }
      style={({ hovered }: Press) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        minHeight: compact ? 48 : 40,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 9,
        borderWidth: 1,
        borderColor: hovered ? accentInk(theme) : theme.colors.border,
      })}
    >
      <Icon name="FileText" size={15} color={accentInk(theme)} />
      <View style={{ flex: 1 }}>
        {title ? <Text style={look.h3}>{title}</Text> : null}
        <Text numberOfLines={1} style={look.fact}>
          {state ? `${name} · ${state}` : name}
        </Text>
      </View>
    </Pressable>
  );
}
