import { useActionHandler, type useActionScope } from "@getpaseo/plugin/client";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { Text, View } from "react-native";
import { MONO, size, type Theme, thin } from "./look.ts";
import { ANY_NUMBER, createRowNumbers, NUMBERS, type RowNumbers } from "./numbers.ts";
import { inTerminal, numberKeys, otherSigns, pressedDigit, watchModifier } from "./web-numbers.ts";

/** The numbers of the rows of one sidebar. */
export const Numbers = createContext<RowNumbers>(createRowNumbers(() => []));
/** The number of the row around, while it shows. */
const RowNumber = createContext(0);

/** A row that the number keys can open. */
export function Numbered({ id, children }: { id: string; children: ReactNode }) {
  const numbers = useContext(Numbers);
  const number = useSyncExternalStore(numbers.subscribe, () => numbers.of(id));
  return <RowNumber.Provider value={number}>{children}</RowNumber.Provider>;
}

/** Its number, drawn as a key, while the modifier is held. It is lower than the title's line. */
export function NumberKey({ theme }: { theme: Theme }) {
  const number = useContext(RowNumber);
  if (!number) return null;
  const { foreground } = theme.colors;
  return (
    <View
      testID="uraeda-number"
      style={{
        width: 18,
        height: 18,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 5,
        borderWidth: 1,
        borderColor: thin(foreground, 0.22),
        backgroundColor: thin(foreground, 0.08),
      }}
    >
      <Text
        style={{
          color: foreground,
          fontFamily: MONO,
          fontSize: size(theme).small - 1,
          lineHeight: 14,
        }}
      >
        {number}
      </Text>
    </View>
  );
}

type Scope = ReturnType<typeof useActionScope>;

/** Takes one number key. It keeps a key with no row: Paseo would jump in its own order. */
function Takes({
  action,
  number,
  scope,
  open,
}: {
  action: string;
  /** The number that was asked for, or 0 when the key does not say. */
  number(): number;
  scope: Scope;
  open(number: number): void;
}) {
  const [keys] = useState(numberKeys);
  useActionHandler(
    action,
    () => {
      const asked = number();
      // A terminal keeps Ctrl with a digit.
      if (!asked || (keys === "Ctrl" && inTerminal())) return { handled: false };
      return void open(asked);
    },
    { scope },
  );
  return null;
}

/** Takes the number keys while the sidebar is there, and shows the numbers while ⌘ is held. */
export function NumberKeysOfSidebar({ scope, open }: { scope: Scope; open(number: number): void }) {
  const numbers = useContext(Numbers);
  const [any, setAny] = useState(false);
  useEffect(() => watchModifier(numbers.hold), [numbers]);
  useEffect(() => void otherSigns.then(setAny), []);
  const taken = NUMBERS.map((number) => (
    <Takes key={number} action={`open.${number}`} number={() => number} scope={scope} open={open} />
  ));
  if (!any) return taken;
  return [
    ...taken,
    <Takes key={ANY_NUMBER} action={ANY_NUMBER} number={pressedDigit} scope={scope} open={open} />,
  ];
}
