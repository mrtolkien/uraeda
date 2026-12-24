import { useRef, useState } from "react";
import type { Area, Pin, Point } from "./pins.ts";

export interface Drag {
  from: Point;
  /** The box, once it went far enough to be one. */
  area: Area | null;
}

/**
 * The notes, and the one whose field is open. One without words goes when its field closes. `kept` is
 * what was written on top of `start` by a view that is gone.
 */
export function usePins(start: readonly Pin[], kept = start) {
  const [pins, setPins] = useState(kept);
  const [open, setOpen] = useState<number | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const next = useRef(Math.max(0, ...[...start, ...kept].map(({ id }) => id)) + 1);
  const only = (id: number | null) => {
    setPins((all) => all.filter((pin) => pin.id === id || pin.words.trim()));
    setOpen(id);
  };
  return {
    pins,
    open,
    changed: pins.length !== start.length || pins.some((pin, at) => pin !== start[at]),
    /** Opens the field of a note that is there. */
    edit: only,
    close: () => only(null),
    /** What the pointer that is down marks so far. */
    drag,
    setDrag,
    /** The one whose number is under the pointer. */
    over,
    setOver,
    add(at: Area) {
      const id = next.current++;
      only(id);
      setPins((all) => [...all, { ...at, id, words: "" }]);
    },
    write: (id: number, words: string) =>
      setPins((all) => all.map((pin) => (pin.id === id ? { ...pin, words } : pin))),
    remove(id: number) {
      setPins((all) => all.filter((pin) => pin.id !== id));
      setOpen((now) => (now === id ? null : now));
    },
  };
}

export const written = (pins: readonly Pin[]) => pins.filter(({ words }) => words.trim());
export type Notes = ReturnType<typeof usePins>;
