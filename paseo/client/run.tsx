import { Text, View } from "react-native";
import { DONE, FAILED, OPEN, type Run, runWords, tallyOf } from "../shared/flow.ts";
import { dotColor, failedInk, type Theme, type } from "./look.ts";
import { Cells } from "./parts.tsx";

/** Up to here each agent has a cell of its own. Past it, a cell is all those in one state. */
const EACH = 60;
const STATE = { [DONE]: "ready", [FAILED]: "failed", [OPEN]: "working" } as const;

function cellsOf(run: Run, theme: Theme) {
  const color = (letter: keyof typeof STATE) => dotColor(theme, STATE[letter]);
  if (run.agents.length <= EACH)
    return [...run.agents].map((letter, index) => ({
      key: String(index),
      color: color(letter as keyof typeof STATE),
    }));
  const { started, done, failed } = tallyOf(run);
  return (
    [
      [DONE, done],
      [FAILED, failed],
      [OPEN, started - done - failed],
    ] as const
  )
    .filter(([, many]) => many)
    .map(([letter, many]) => ({ key: letter, color: color(letter), flex: many }));
}

/** How far a workflow that runs is: its phase, its agents that are done, and a cell for each. */
export function RunProgress({ run, theme }: { run: Run; theme: Theme }) {
  const look = type(theme);
  const { words, failed } = runWords(run);
  return (
    <View style={{ gap: 5 }}>
      <View
        style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: 8 }}
      >
        {run.phases ? (
          <Text
            numberOfLines={1}
            style={{ ...look.meta, color: theme.colors.foreground, flexShrink: 1 }}
          >
            {run.phases}
          </Text>
        ) : null}
        <Text style={look.fact}>{words}</Text>
        {failed ? (
          <Text style={{ ...look.fact, color: failedInk(theme), fontWeight: "700" }}>{failed}</Text>
        ) : null}
      </View>
      <Cells cells={cellsOf(run, theme)} height={4} gap={run.agents.length <= 30 ? 2 : 1} />
    </View>
  );
}
