/**
 * Strobe dots around the platter. On a real deck a strobe light makes one row look still
 * at a given speed; here the dot spacing is computed from the display refresh rate so the
 * same illusion appears on screen.
 */
export interface StrobeRow {
  radius: number;
  /** Speed multiplier at which this row appears stationary. */
  stationaryAt: number;
  dotSize: number;
}

export const STROBE_ROWS: readonly StrobeRow[] = [
  { radius: 46, stationaryAt: 1.064, dotSize: 0.3 },
  { radius: 47, stationaryAt: 1.033, dotSize: 0.3 },
  { radius: 48, stationaryAt: 1, dotSize: 0.5 },
  { radius: 49, stationaryAt: 0.967, dotSize: 0.3 },
];

export function getStrobeDotCount(
  refreshRate: number,
  stationaryAt: number,
  baseRpm: number,
): number {
  const revolutionsPerSecond = (baseRpm * stationaryAt) / 60;
  return Math.round(refreshRate / revolutionsPerSecond);
}

export interface StrobeDot {
  cx: number;
  cy: number;
  r: number;
}

/** Dot positions in a 100×100 view box. */
export function buildStrobeDots(refreshRate: number, baseRpm: number): StrobeDot[] {
  const center = 50;
  return STROBE_ROWS.flatMap((row) => {
    const count = getStrobeDotCount(refreshRate, row.stationaryAt, baseRpm);
    return Array.from({ length: count }, (_, i) => {
      const angle = (i * 2 * Math.PI) / count;
      return {
        cx: center + row.radius * Math.cos(angle),
        cy: center + row.radius * Math.sin(angle),
        r: row.dotSize,
      };
    });
  });
}

/** Rounds a measured frame rate to the nearest 10 Hz (60, 120, 144 → 140, ...). */
export function roundRefreshRate(frames: number, elapsedSeconds: number): number {
  if (elapsedSeconds <= 0) return 60;
  return Math.round(frames / elapsedSeconds / 10) * 10 || 60;
}
