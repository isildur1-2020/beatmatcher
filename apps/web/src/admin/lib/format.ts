/** "120.0", "136.991": at least one decimal, at most three (BPMs can be fractional). */
export function formatBpm(bpm: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 3,
  }).format(bpm);
}
