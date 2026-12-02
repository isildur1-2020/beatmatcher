import { z } from 'zod';

export const TRACK_CATEGORIES = ['drum', 'arpeggio'] as const;
export const TrackCategorySchema = z.enum(TRACK_CATEGORIES);
export type TrackCategory = z.infer<typeof TrackCategorySchema>;

export const BPM_MIN = 40;
export const BPM_MAX = 250;

export const BpmSchema = z.number().finite().min(BPM_MIN).max(BPM_MAX);
export const TrackTitleSchema = z.string().trim().min(1).max(120);
/** Milliseconds from the start of the file to the first downbeat. */
export const BeatOffsetMsSchema = z.number().int().min(0).max(10_000);

/**
 * Result of the beat-grid analysis of the audio (see analyseLoop in packages/engine):
 *  - unchecked: not analysed yet
 *  - verified:  the audio confirms the BPM and first downbeat
 *  - corrected: BPM and/or first downbeat were fixed from the audio
 *  - doubtful:  the analysis could not confirm the grid — excluded from levels until reviewed
 */
export const GRID_STATUSES = ['unchecked', 'verified', 'corrected', 'doubtful'] as const;
export const GridStatusSchema = z.enum(GRID_STATUSES);
export type GridStatus = z.infer<typeof GridStatusSchema>;

/** Track as delivered to the game (only enabled tracks whose audio file is available). */
export const PublicTrackSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  bpm: z.number(),
  category: TrackCategorySchema,
  beatOffsetMs: z.number(),
  gridStatus: GridStatusSchema,
  url: z.string(),
});
export type PublicTrack = z.infer<typeof PublicTrackSchema>;

export const TRACK_ORIGINS = ['catalog', 'upload'] as const;
export const TrackOriginSchema = z.enum(TRACK_ORIGINS);
export type TrackOrigin = z.infer<typeof TrackOriginSchema>;

/** Track as seen in the admin panel. */
export const AdminTrackSchema = PublicTrackSchema.extend({
  enabled: z.boolean(),
  available: z.boolean(),
  origin: TrackOriginSchema,
  fileName: z.string(),
  sourceUrl: z.string().nullable(),
  sha256: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AdminTrack = z.infer<typeof AdminTrackSchema>;

/** Metadata sent together with an uploaded audio file (multipart fields). */
export const TrackCreateSchema = z.object({
  title: TrackTitleSchema,
  bpm: z.coerce.number().pipe(BpmSchema),
  category: TrackCategorySchema,
  beatOffsetMs: z.coerce.number().pipe(BeatOffsetMsSchema).default(0),
  gridStatus: GridStatusSchema.default('unchecked'),
  enabled: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => v === true || v === 'true')
    .default(true),
});
export type TrackCreate = z.infer<typeof TrackCreateSchema>;

export const TrackUpdateSchema = z
  .object({
    title: TrackTitleSchema,
    bpm: BpmSchema,
    category: TrackCategorySchema,
    beatOffsetMs: BeatOffsetMsSchema,
    gridStatus: GridStatusSchema,
    enabled: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'At least one field is required' });
export type TrackUpdate = z.infer<typeof TrackUpdateSchema>;

export const ALLOWED_AUDIO_EXTENSIONS = ['mp3', 'wav', 'ogg', 'm4a', 'flac'] as const;
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
