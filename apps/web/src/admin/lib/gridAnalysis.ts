import {
  type AdminTrack,
  BeatOffsetMsSchema,
  BpmSchema,
  type GridStatus,
  type TrackUpdate,
} from '@beatmatcher/shared';
import type { BadgeTone } from '../components/Badge.tsx';

/** The part of `analyseAudioUrl`'s result the admin panel uses. */
export interface GridAnalysisResult {
  status: 'verified' | 'corrected' | 'doubtful';
  bpm: number;
  beatOffsetSeconds: number;
  measuredBpm: number;
  confidence: number;
}

export type AnalysedStatus = GridAnalysisResult['status'];

export interface GridPlan {
  /** Grid status after the analysis. */
  status: AnalysedStatus;
  /** Fields to PATCH (only those that differ), or null when the track is already up to date. */
  update: TrackUpdate | null;
  /** Tempo and first downbeat the track ends up with. */
  bpm: number;
  beatOffsetMs: number;
}

/** BPMs are stored with up to 3 decimals (136.991): drop float noise beyond that. */
export function roundBpm(bpm: number): number {
  return Math.round(bpm * 1000) / 1000;
}

/**
 * Turns an analysis into a track update:
 *  - verified / corrected: tempo, first downbeat (rounded to ms) and status when they differ;
 *  - doubtful (or implausible values): only the status, tempo and offset are left alone.
 */
export function planGridUpdate(
  track: Pick<AdminTrack, 'bpm' | 'beatOffsetMs' | 'gridStatus'>,
  result: GridAnalysisResult,
): GridPlan {
  const bpm = roundBpm(result.bpm);
  const beatOffsetMs = Math.round(result.beatOffsetSeconds * 1000);
  const plausible =
    BpmSchema.safeParse(bpm).success && BeatOffsetMsSchema.safeParse(beatOffsetMs).success;

  if (result.status === 'doubtful' || !plausible) {
    return {
      status: 'doubtful',
      update: track.gridStatus === 'doubtful' ? null : { gridStatus: 'doubtful' },
      bpm: track.bpm,
      beatOffsetMs: track.beatOffsetMs,
    };
  }

  const update: TrackUpdate = {};
  if (Math.abs(bpm - track.bpm) >= 0.0005) update.bpm = bpm;
  if (beatOffsetMs !== track.beatOffsetMs) update.beatOffsetMs = beatOffsetMs;
  if (result.status !== track.gridStatus) update.gridStatus = result.status;
  return {
    status: result.status,
    update: Object.keys(update).length > 0 ? update : null,
    bpm,
    beatOffsetMs,
  };
}

export const GRID_TONES: Record<GridStatus, BadgeTone> = {
  unchecked: 'neutral',
  verified: 'green',
  corrected: 'deck1',
  doubtful: 'amber',
};

/** Tracks an admin can confirm by hand: doubtful ones, or unchecked ones after a manual edit. */
export function canMarkVerified(status: GridStatus, editedByHand: boolean): boolean {
  return status === 'doubtful' || (status === 'unchecked' && editedByHand);
}

export interface GridCounts {
  unchecked: number;
  verified: number;
  corrected: number;
  doubtful: number;
}

export function countGridStatuses(tracks: readonly Pick<AdminTrack, 'gridStatus'>[]): GridCounts {
  const counts: GridCounts = { unchecked: 0, verified: 0, corrected: 0, doubtful: 0 };
  for (const track of tracks) counts[track.gridStatus] += 1;
  return counts;
}
