import { usePaseo, useWorkspaceLayout } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { View } from "react-native";
import { Button } from "./controls.tsx";
import type { Theme } from "./look.ts";

const FENCE = /^\s*(?:```|~~~)\s*(bash|sh|zsh|shell)\s*\n([\s\S]*?)\n\s*(?:```|~~~)\s*$/;
/** The commands of a shell block, or null for any other text. */
export function shellIn(text: string) {
  const [, language, script] = FENCE.exec(text) ?? [];
  return language && script?.trim() ? { language, script } : null;
}

/** Names the tab, shows the commands, runs them in one go, then leaves the user's own shell open in the folder. */
const RUN = `printf '\\033]0;%s\\007' "$3"
printf '%s\\n' "$1" | while IFS= read -r line; do printf '\\033[2m$ %s\\033[0m\\n' "$line"; done
"$2" -c "$1"
printf '\\033[2mended with %s\\033[0m\\n' "$?"
exec "\${SHELL:-/bin/sh}" -l`;

interface Props {
  theme: Theme;
  workspaceId: string;
  compact: boolean;
}

/** Runs a shell block of a reply. */
export function RunInTerminal({ text, ...props }: Props & { text: string }) {
  const shell = shellIn(text);
  if (!shell) return null;
  return (
    <View style={{ paddingTop: 6 }}>
      <RunButton {...shell} {...props} />
    </View>
  );
}

/** Runs commands in a terminal beside the chat. Nothing runs before the press. */
export function RunButton({
  language,
  script,
  label = "Run in a terminal",
  strong = false,
  theme,
  workspaceId,
  compact,
}: Props & { language: string; script: string; label?: string; strong?: boolean }) {
  const paseo = usePaseo();
  const layout = useWorkspaceLayout(workspaceId);
  const toast = useToast();
  const [starting, setStarting] = useState(false);
  const run = async () => {
    setStarting(true);
    try {
      const first = script.split("\n").find((line) => line.trim() && !line.startsWith("#")) ?? "";
      const name = first.trim().slice(0, 40);
      const terminal = await paseo.workspaces.ref(workspaceId).terminals.create({
        name,
        command: "/bin/sh",
        args: ["-c", RUN, "run", script, language === "shell" ? "sh" : language, name],
      });
      const { tabId } = layout.open({
        panelId: "paseo/terminal",
        params: { terminalId: terminal.id },
      });
      // Paseo gives a new terminal its own tab first: it is then moved beside the chat.
      layout.move(tabId, { type: "beside" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    } finally {
      setStarting(false);
    }
  };
  return (
    <View style={{ flexDirection: "row" }}>
      <Button
        wraps
        icon="SquareTerminal"
        label={label}
        theme={theme}
        strong={strong}
        tall={compact}
        off={starting}
        onPress={() => void run()}
      />
    </View>
  );
}
