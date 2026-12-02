import type { GridStatus, TrackCategory, TrackOrigin } from '@beatmatcher/shared';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const tracks = pgTable(
  'tracks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    title: text('title').notNull(),
    bpm: doublePrecision('bpm').notNull(),
    category: text('category').$type<TrackCategory>().notNull(),
    beatOffsetMs: integer('beat_offset_ms').notNull().default(0),
    /** Beat-grid analysis result: unchecked | verified | corrected | doubtful. */
    gridStatus: text('grid_status').$type<GridStatus>().notNull().default('unchecked'),
    enabled: boolean('enabled').notNull().default(true),
    /** Name of the audio file inside MEDIA_DIR (served at `/media/<fileName>`). */
    fileName: text('file_name').notNull(),
    origin: text('origin').$type<TrackOrigin>().notNull(),
    /** Where the media sync downloads the file from (catalog tracks only). */
    sourceUrl: text('source_url'),
    /** SHA-256 of the file content, known once downloaded or uploaded. */
    sha256: text('sha256'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check('tracks_origin_check', sql`${t.origin} in ('catalog', 'upload')`),
    check('tracks_category_check', sql`${t.category} in ('drum', 'arpeggio')`),
    check(
      'tracks_grid_status_check',
      sql`${t.gridStatus} in ('unchecked', 'verified', 'corrected', 'doubtful')`,
    ),
    index('tracks_file_name_idx').on(t.fileName),
  ],
);

export const matchups = pgTable(
  'matchups',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    leftTrackId: uuid('left_track_id')
      .notNull()
      .references(() => tracks.id, { onDelete: 'cascade' }),
    rightTrackId: uuid('right_track_id')
      .notNull()
      .references(() => tracks.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    enabled: boolean('enabled').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('matchups_distinct_tracks_check', sql`${t.leftTrackId} <> ${t.rightTrackId}`),
    index('matchups_position_idx').on(t.position),
    index('matchups_left_track_idx').on(t.leftTrackId),
    index('matchups_right_track_idx').on(t.rightTrackId),
  ],
);

/** Single row (id = 1) holding the admin-defined game settings. */
export const settings = pgTable(
  'settings',
  {
    id: integer('id').primaryKey().default(1),
    data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  },
  (t) => [check('settings_singleton_check', sql`${t.id} = 1`)],
);

export type TrackRow = typeof tracks.$inferSelect;
export type NewTrackRow = typeof tracks.$inferInsert;
export type MatchupRow = typeof matchups.$inferSelect;
