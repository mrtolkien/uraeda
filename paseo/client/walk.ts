/** A session of the sidebar, as the keyboard goes from one to the next. */
export interface Stop<Ref> {
  ref: Ref;
  open: boolean;
  /** Something came that the user did not look at. */
  unread: boolean;
}

/** The session after the open one, or before it, in the order of the sidebar and around its ends. */
export function besideOpen<Ref>(stops: readonly Stop<Ref>[], by: 1 | -1): Ref | undefined {
  const at = stops.findIndex(({ open }) => open);
  const next = at < 0 ? (by > 0 ? 0 : -1) : at + by;
  return stops.at(next % stops.length)?.ref;
}

/** Where to go on once the sessions named are done with: the first one that stays, under them. */
export function afterGone<Ref extends { id: string }>(
  stops: readonly Stop<Ref>[],
  gone: readonly string[],
): Ref | undefined {
  const at = stops.map(({ ref }) => gone.includes(ref.id)).lastIndexOf(true) + 1;
  const around = [...stops.slice(at), ...stops.slice(0, at)];
  return around.find(({ ref }) => !gone.includes(ref.id))?.ref;
}

export const firstUnread = <Ref>(stops: readonly Stop<Ref>[]): Ref | undefined =>
  stops.find(({ open, unread }) => unread && !open)?.ref;
