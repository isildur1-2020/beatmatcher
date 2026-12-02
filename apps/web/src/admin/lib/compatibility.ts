import { type Compatibility, analyseCompatibility } from '@beatmatcher/engine';
import type { AdminTrack } from '@beatmatcher/shared';
import type { MessageKey } from '../../i18n/i18n.ts';

export interface PairCheck {
  compat: Compatibility;
  /** At least one track is disabled or has no audio file: the game skips this matchup. */
  inactive: boolean;
  /** Why the pair cannot be beatmatched (empty when mixable). */
  reasons: MessageKey[];
}

/** Tracks the game can actually load. */
export function isTrackPlayable(track: AdminTrack): boolean {
  return track.enabled && track.available;
}

export function compatibilityReasons(compat: Compatibility): MessageKey[] {
  const reasons: MessageKey[] = [];
  if (compat.sameTrack) reasons.push('admin.compat.reason.same');
  if (!compat.categoryCompatible) reasons.push('admin.compat.reason.category');
  if (!compat.pitchCompatible) reasons.push('admin.compat.reason.pitch');
  return reasons;
}

export function checkPair(
  left: AdminTrack,
  right: AdminTrack,
  pitchRangePercent: number,
): PairCheck {
  const compat = analyseCompatibility(left, right, pitchRangePercent);
  return {
    compat,
    inactive: !isTrackPlayable(left) || !isTrackPlayable(right),
    reasons: compatibilityReasons(compat),
  };
}

/** "+2.4" / "−1.9" / "0.0" — signed percentage with a real minus sign. */
export function formatSignedPercent(value: number, locale: string): string {
  // Nudge away from zero so 2.2499999… (float noise for 2.25) rounds like 2.25.
  const rounded = Math.round((value + Math.sign(value) * 1e-9) * 10) / 10;
  const abs = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(Math.abs(rounded));
  if (rounded > 0) return `+${abs}`;
  if (rounded < 0) return `−${abs}`;
  return abs;
}

/** "10" or "7.5": a pitch range without useless decimals. */
export function formatRange(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value);
}
