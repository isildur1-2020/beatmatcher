import type { MatchupCreate, MatchupUpdate } from '@beatmatcher/shared';
import { asc, eq, inArray, max } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { matchups, tracks, type MatchupRow } from '../db/schema.ts';
import { notFound, validationError } from '../errors.ts';

export function listMatchups(db: Db): Promise<MatchupRow[]> {
  return db
    .select()
    .from(matchups)
    .orderBy(asc(matchups.position), asc(matchups.createdAt), asc(matchups.id));
}

/** Throws a 400 `validation_error` naming the fields whose track does not exist. */
async function assertTracksExist(
  db: Db,
  refs: { leftTrackId: string; rightTrackId: string },
): Promise<void> {
  const found = await db
    .select({ id: tracks.id })
    .from(tracks)
    .where(inArray(tracks.id, [refs.leftTrackId, refs.rightTrackId]));
  const ids = new Set(found.map((row) => row.id));
  const issues = (['leftTrackId', 'rightTrackId'] as const)
    .filter((field) => !ids.has(refs[field]))
    .map((field) => ({ path: [field], message: `Track ${refs[field]} does not exist` }));
  if (issues.length > 0) throw validationError('Unknown track', issues);
}

const sameTrackError = () =>
  validationError('A matchup needs two different tracks', [
    { path: ['rightTrackId'], message: 'A matchup needs two different tracks' },
  ]);

/** Create a matchup at the end of the list. */
export function createMatchup(db: Db, input: MatchupCreate): Promise<MatchupRow> {
  if (input.leftTrackId === input.rightTrackId) throw sameTrackError();
  return db.transaction(async (tx) => {
    await assertTracksExist(tx, input);
    const [last] = await tx.select({ position: max(matchups.position) }).from(matchups);
    const [row] = await tx
      .insert(matchups)
      .values({
        leftTrackId: input.leftTrackId,
        rightTrackId: input.rightTrackId,
        enabled: input.enabled,
        position: (last?.position ?? -1) + 1,
      })
      .returning();
    if (!row) throw new Error('Matchup insert returned no row');
    return row;
  });
}

export function updateMatchup(db: Db, id: string, update: MatchupUpdate): Promise<MatchupRow> {
  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(matchups).where(eq(matchups.id, id));
    if (!current) throw notFound('Matchup not found');
    const merged = { ...current, ...update };
    if (merged.leftTrackId === merged.rightTrackId) throw sameTrackError();
    if (update.leftTrackId !== undefined || update.rightTrackId !== undefined) {
      await assertTracksExist(tx, merged);
    }
    const [row] = await tx
      .update(matchups)
      .set({
        leftTrackId: merged.leftTrackId,
        rightTrackId: merged.rightTrackId,
        enabled: merged.enabled,
      })
      .where(eq(matchups.id, id))
      .returning();
    if (!row) throw notFound('Matchup not found');
    return row;
  });
}

export async function deleteMatchup(db: Db, id: string): Promise<boolean> {
  const deleted = await db
    .delete(matchups)
    .where(eq(matchups.id, id))
    .returning({ id: matchups.id });
  return deleted.length > 0;
}

/** Set positions 0..n-1 following `ids`, which must list every existing matchup exactly once. */
export function reorderMatchups(db: Db, ids: string[]): Promise<MatchupRow[]> {
  return db.transaction(async (tx) => {
    const existing = await tx.select({ id: matchups.id }).from(matchups);
    const existingIds = new Set(existing.map((row) => row.id));
    const requested = new Set(ids);
    const missing = [...existingIds].filter((id) => !requested.has(id));
    const unknown = ids.filter((id) => !existingIds.has(id));
    if (missing.length > 0 || unknown.length > 0 || requested.size !== ids.length) {
      throw validationError('The order must contain every matchup id exactly once', {
        missing,
        unknown,
      });
    }
    for (const [position, id] of ids.entries()) {
      await tx.update(matchups).set({ position }).where(eq(matchups.id, id));
    }
    return listMatchups(tx);
  });
}
