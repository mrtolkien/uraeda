/** Paseo gives each session with no project a folder of its own: together, they are one group. */
export const NO_PROJECT = "none";

interface Named {
  projectId: string | null;
  projectDisplayName: string | null;
}

/**
 * The projects as the user placed them. One that was never placed comes after them, by its name, so
 * that no session that starts moves a project.
 */
export function byPlace(order: readonly string[]) {
  const places = new Map(order.map((id, index) => [id, index]));
  const placeOf = ({ projectId }: Named) => places.get(projectId ?? NO_PROJECT) ?? order.length;
  return (a: Named, b: Named) =>
    placeOf(a) - placeOf(b) ||
    Number(a.projectId === null) - Number(b.projectId === null) ||
    (a.projectDisplayName ?? "").localeCompare(b.projectDisplayName ?? "") ||
    (a.projectId ?? "").localeCompare(b.projectId ?? "");
}

/** A list with one of its items at another place. */
export function withMoved(list: readonly string[], id: string, to: number): string[] {
  const rest = list.filter((one) => one !== id);
  return [...rest.slice(0, to), id, ...rest.slice(to)];
}

/**
 * The order to keep once the projects on screen are placed. One that is not on screen, such as one
 * whose sessions are all settled, stays under the project that it was under.
 */
export function withPlaced(
  kept: readonly string[],
  all: readonly string[],
  placed: readonly string[],
): string[] {
  const known = [...new Set([...kept, ...all])];
  const seen = new Set(placed);
  const after = new Map<string | null, string[]>();
  let above: string | null = null;
  for (const id of known)
    if (seen.has(id)) above = id;
    else after.set(above, [...(after.get(above) ?? []), id]);
  return [null, ...placed].flatMap((id) => [...(id ? [id] : []), ...(after.get(id) ?? [])]);
}
