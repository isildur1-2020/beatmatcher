export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Move `current` towards `target` by at most `maxStep`. */
export function stepToward(current: number, target: number, maxStep: number): number {
  if (current < target) return Math.min(target, current + maxStep);
  if (current > target) return Math.max(target, current - maxStep);
  return current;
}

/**
 * Pitch fader: position 0 is the top (slowest, -range%) and 1 the bottom (fastest, +range%),
 * like the classic turntable layout.
 */
export function pitchFromFraction(fraction: number, pitchRangePercent: number): number {
  const f = clamp(fraction, 0, 1);
  return 1 + ((f * 2 - 1) * pitchRangePercent) / 100;
}

export function fractionFromPitch(pitch: number, pitchRangePercent: number): number {
  return clamp(((pitch - 1) * 100) / pitchRangePercent / 2 + 0.5, 0, 1);
}

export function clampPitch(pitch: number, pitchRangePercent: number): number {
  return clamp(pitch, 1 - pitchRangePercent / 100, 1 + pitchRangePercent / 100);
}

/** Pitch as a signed percentage, e.g. 1.034 -> 3.4 */
export function pitchToPercent(pitch: number): number {
  return (pitch - 1) * 100;
}

/**
 * Volume knob dragged vertically: `dragUpPixels` > 0 when the pointer moved up.
 * Relative to the volume at the start of the drag (no jump when grabbing the knob).
 */
export function volumeFromDrag(
  startVolume: number,
  dragUpPixels: number,
  pixelsForFullRange = 180,
): number {
  return clamp(startVolume + dragUpPixels / pixelsForFullRange, 0, 1);
}

export const KNOB_SWEEP_DEGREES = 270;

/** Knob rotation for a 0..1 value: -135° (min) to +135° (max). */
export function knobRotation(value: number): number {
  return -KNOB_SWEEP_DEGREES / 2 + clamp(value, 0, 1) * KNOB_SWEEP_DEGREES;
}

/** Angle in degrees [0, 360) of point (x, y) around (cx, cy). */
export function angleAround(x: number, y: number, cx: number, cy: number): number {
  const deg = (Math.atan2(y - cy, x - cx) * 180) / Math.PI;
  return (deg + 360) % 360;
}

/** Shortest signed rotation from `previous` to `current`, in (-180, 180]. */
export function angleDelta(previous: number, current: number): number {
  let delta = (current - previous) % 360;
  if (delta > 180) delta -= 360;
  if (delta <= -180) delta += 360;
  return delta;
}

/** Rotation speed in RPM given an angle change (degrees) over `dtMs` milliseconds. */
export function rpmFromRotation(deltaDegrees: number, dtMs: number): number {
  if (dtMs <= 0) return 0;
  return ((1000 * deltaDegrees) / dtMs) * (60 / 360);
}
