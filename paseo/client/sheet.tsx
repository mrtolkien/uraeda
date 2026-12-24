import { Modal } from "@getpaseo/plugin/client/ui";
import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from "react";
import { hideKeyboard } from "./controls.tsx";

/** True in what is already a sheet, like the inbox on a phone: nothing opens a second one there. */
const InSheet = createContext(false);

/**
 * On a phone, the keyboard covers a field of the overview, and moves the chat away from one of its
 * own. What is opened at the end of the chat loses its start above the screen. Both open in a sheet,
 * which stays above the keyboard and is read from its top.
 */
export const useSheets = (compact: boolean) => !useContext(InSheet) && compact;

/** What is drawn in a sheet that is not the plugin's own, like a popover of Paseo's on a phone. */
export const InASheet = ({ children }: { children: ReactNode }) => (
  <InSheet.Provider value>{children}</InSheet.Provider>
);

/** A sheet that costs nothing until it is opened. While it closes, it keeps what it showed. */
export function Sheet({
  title,
  open,
  close,
  children,
}: {
  title: string;
  open: boolean;
  close(): void;
  children: ReactNode;
}) {
  const [used, setUsed] = useState(open);
  const last = useRef({ title, children });
  useEffect(() => {
    if (open) return setUsed(true);
    // The field that had the keyboard is gone with the sheet, and the keyboard would stay.
    if (used) hideKeyboard();
  }, [open, used]);
  if (open) last.current = { title, children };
  if (!used) return null;
  return (
    <Modal
      title={last.current.title}
      open={open}
      onOpenChange={(next) => (next ? undefined : close())}
    >
      <Modal.Content
        contentContainerStyle={{ paddingHorizontal: 24, paddingVertical: 16, gap: 12 }}
      >
        <InSheet.Provider value>{last.current.children}</InSheet.Provider>
      </Modal.Content>
    </Modal>
  );
}
