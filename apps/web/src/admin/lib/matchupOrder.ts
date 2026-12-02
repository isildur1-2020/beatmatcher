import type { Matchup } from '@beatmatcher/shared';

export function sortByPosition(matchups: readonly Matchup[]): Matchup[] {
  return [...matchups].sort((a, b) => a.position - b.position);
}

/** Returns a copy of `list` with the item at `from` moved to `to` (null if out of bounds). */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] | null {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return null;
  const next = [...list];
  const [item] = next.splice(from, 1) as [T];
  next.splice(to, 0, item);
  return next;
}

/** Move `id` one or more steps up (negative) or down (positive). */
export function moveIdBy(ids: readonly string[], id: string, delta: number): string[] | null {
  const from = ids.indexOf(id);
  if (from === -1) return null;
  return moveItem(ids, from, from + delta);
}

/** Drag and drop: put `activeId` where `overId` currently is. */
export function reorderIds(
  ids: readonly string[],
  activeId: string,
  overId: string | null | undefined,
): string[] | null {
  if (!overId || activeId === overId) return null;
  const from = ids.indexOf(activeId);
  const to = ids.indexOf(overId);
  if (from === -1 || to === -1) return null;
  return moveItem(ids, from, to);
}

/** Apply a new order: matchups follow `ids` and get consecutive positions. */
export function applyOrder(matchups: readonly Matchup[], ids: readonly string[]): Matchup[] {
  const byId = new Map(matchups.map((m) => [m.id, m]));
  const ordered = ids.flatMap((id) => {
    const matchup = byId.get(id);
    return matchup ? [matchup] : [];
  });
  const rest = sortByPosition(matchups.filter((m) => !ids.includes(m.id)));
  return [...ordered, ...rest].map((m, position) =>
    m.position === position ? m : { ...m, position },
  );
}
