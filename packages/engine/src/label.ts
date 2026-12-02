import { cyrb53, mulberry32, toRange } from './random.ts';

export function polarToCartesian(
  centerX: number,
  centerY: number,
  radius: number,
  angleInDegrees: number,
): { x: number; y: number } {
  const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180;
  return {
    x: centerX + radius * Math.cos(angleInRadians),
    y: centerY + radius * Math.sin(angleInRadians),
  };
}

export interface LabelArc {
  d: string;
  width: number;
}

export interface LabelDesign {
  hue: number;
  arcs: LabelArc[];
}

const VIEW_BOX = 100;

function arcPath(radius: number, startAngle: number, endAngle: number): string {
  const c = VIEW_BOX / 2;
  const start = polarToCartesian(c, c, radius, endAngle);
  const end = polarToCartesian(c, c, radius, startAngle);
  const sweep = endAngle > startAngle ? endAngle - startAngle : endAngle - startAngle + 360;
  const largeArc = sweep <= 180 ? 0 : 1;
  return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArc} 0 ${end.x} ${end.y}`;
}

/**
 * Deterministic record-label artwork for a track: same seed → same label.
 * Returns data only; the UI renders it (and the title) safely.
 */
export function buildLabelDesign(seed: string): LabelDesign {
  const rnd = mulberry32(cyrb53(seed));
  const labelRadius = VIEW_BOX / 2;
  const arcCount = Math.floor(toRange(rnd(), 3, 9));
  const margin = labelRadius / 20;
  const arcWidth = (labelRadius - 2 * margin) / arcCount;
  const hue = toRange(rnd(), 0, 360);
  const arcWidthDelta = toRange(rnd(), -2, 2);

  const arcs: LabelArc[] = [];
  for (let i = 0; i < arcCount; i++) {
    const radius = margin + arcWidth * i;
    const startAngle = toRange(rnd(), 0, 360);
    const endAngle = startAngle + toRange(rnd(), 60, 300);
    arcs.push({ d: arcPath(radius, startAngle, endAngle), width: arcWidth + arcWidthDelta });
  }
  return { hue, arcs };
}
