import { z } from 'zod';

/** A curated pairing: which track plays on deck 1 (left) and which on deck 2 (right). */
export const MatchupSchema = z.object({
  id: z.uuid(),
  leftTrackId: z.uuid(),
  rightTrackId: z.uuid(),
  position: z.number().int(),
  enabled: z.boolean(),
});
export type Matchup = z.infer<typeof MatchupSchema>;

export const PublicMatchupSchema = MatchupSchema.pick({
  id: true,
  leftTrackId: true,
  rightTrackId: true,
});
export type PublicMatchup = z.infer<typeof PublicMatchupSchema>;

export const MatchupCreateSchema = z
  .object({
    leftTrackId: z.uuid(),
    rightTrackId: z.uuid(),
    enabled: z.boolean().default(true),
  })
  .refine((v) => v.leftTrackId !== v.rightTrackId, {
    message: 'A matchup needs two different tracks',
    path: ['rightTrackId'],
  });
export type MatchupCreate = z.infer<typeof MatchupCreateSchema>;

export const MatchupUpdateSchema = z
  .object({
    leftTrackId: z.uuid(),
    rightTrackId: z.uuid(),
    enabled: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'At least one field is required' });
export type MatchupUpdate = z.infer<typeof MatchupUpdateSchema>;

/** New order for matchups: every existing matchup id, in the desired order. */
export const MatchupOrderSchema = z.object({
  ids: z.array(z.uuid()).refine((ids) => new Set(ids).size === ids.length, {
    message: 'Duplicate ids',
  }),
});
export type MatchupOrder = z.infer<typeof MatchupOrderSchema>;
