import type { MixStats } from '@beatmatcher/engine';

export interface LadderColors {
  left: string;
  right: string;
  mismatchFill: string;
  mismatchStroke: string;
  guide: string;
  text: string;
}

export const DEFAULT_LADDER_COLORS: LadderColors = {
  left: '#22d3ee',
  right: '#fb923c',
  mismatchFill: 'rgba(255, 59, 59, 0.35)',
  mismatchStroke: 'rgba(255, 59, 59, 0.85)',
  guide: 'rgba(255, 255, 255, 0.18)',
  text: '#9aa3b2',
};

type Ladder = Pick<MixStats, 'leftBeatTimes' | 'rightBeatTimes' | 'beatPairs' | 'maxTime'>;

/**
 * Draws the "ladder": beats of deck 1 on the top rail, deck 2 on the bottom rail, and red
 * rungs for the gap between each pair of beats. Coordinates are in CSS pixels.
 */
export function drawBeatLadder(
  ctx: CanvasRenderingContext2D,
  stats: Ladder,
  width: number,
  height: number,
  colors: LadderColors = DEFAULT_LADDER_COLORS,
): void {
  const padX = 28;
  const padY = Math.max(10, height * 0.16);
  const x = (time: number) => padX + (time / stats.maxTime) * (width - padX * 1.5);
  const topY = padY;
  const bottomY = height - padY;
  const radius = Math.max(3, Math.min(7, height * 0.05));

  ctx.clearRect(0, 0, width, height);

  // time axis
  ctx.strokeStyle = colors.guide;
  ctx.lineWidth = 1;
  ctx.beginPath();
  const midY = (topY + bottomY) / 2;
  ctx.moveTo(x(0), midY);
  ctx.lineTo(x(stats.maxTime), midY);
  for (let s = 0; s <= stats.maxTime; s++) {
    const tick = s % 5 === 0 ? 6 : 3;
    ctx.moveTo(x(s), midY - tick);
    ctx.lineTo(x(s), midY + tick);
  }
  ctx.stroke();

  // mismatch rungs
  ctx.fillStyle = colors.mismatchFill;
  ctx.strokeStyle = colors.mismatchStroke;
  for (const [a, b] of stats.beatPairs) {
    const x1 = x(Math.min(a, b));
    const w = Math.max(1, x(Math.max(a, b)) - x1);
    ctx.fillRect(x1, topY, w, bottomY - topY);
    ctx.strokeRect(x1, topY, w, bottomY - topY);
  }

  // rails + beats
  const rail = (y: number, times: number[], color: string, label: string) => {
    ctx.strokeStyle = colors.guide;
    ctx.beginPath();
    ctx.moveTo(x(0), y);
    ctx.lineTo(x(stats.maxTime), y);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    for (const time of times) {
      ctx.beginPath();
      ctx.arc(x(time), y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.fillStyle = colors.text;
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 6, y);
  };
  rail(topY, stats.leftBeatTimes, colors.left, '1');
  rail(bottomY, stats.rightBeatTimes, colors.right, '2');
}
