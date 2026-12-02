import { buildLabelDesign } from '@beatmatcher/engine';
import type { PublicTrack } from '@beatmatcher/shared';
import { memo, useMemo } from 'react';

interface RecordLabelProps {
  track: PublicTrack | null;
  loading: boolean;
  loadingText: string;
  emptyText: string;
}

/** Centre label of the record: deterministic artwork per track + the (escaped) title. */
export const RecordLabel = memo(function RecordLabel({
  track,
  loading,
  loadingText,
  emptyText,
}: RecordLabelProps) {
  const design = useMemo(() => (track ? buildLabelDesign(track.url) : null), [track]);

  if (loading || !track || !design) {
    return (
      <svg
        viewBox="0 0 100 100"
        className="h-full w-full"
        role="img"
        aria-label={loading ? loadingText : emptyText}
      >
        <circle cx="50" cy="50" r="50" fill="#0b0b0c" />
        <circle
          cx="50"
          cy="50"
          r="49"
          fill="none"
          stroke="var(--deck-accent)"
          strokeOpacity="0.4"
        />
        <text
          x="50"
          y="52"
          textAnchor="middle"
          dominantBaseline="middle"
          fontSize="9"
          fill="var(--deck-accent)"
          className={loading ? 'animate-pulse' : ''}
        >
          {loading ? loadingText : emptyText}
        </text>
        <circle cx="50" cy="50" r="2.5" fill="#000" />
      </svg>
    );
  }

  const { hue, arcs } = design;
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" role="img" aria-label={track.title}>
      <defs>
        <radialGradient id={`lbl-${track.id}`} cx="40%" cy="35%" r="75%">
          <stop offset="0" stopColor={`hsl(${hue} 90% 68%)`} />
          <stop offset="1" stopColor={`hsl(${hue} 80% 45%)`} />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="50" fill={`url(#lbl-${track.id})`} />
      {arcs.map((arc, i) => (
        <path
          key={i}
          d={arc.d}
          stroke={`hsl(${hue} 85% 30%)`}
          strokeOpacity="0.55"
          strokeWidth={arc.width}
          fill="none"
        />
      ))}
      <rect x="10" y="43" width="80" height="14" rx="3" fill="rgb(0 0 0 / 0.55)" />
      <text
        x="50"
        y="50.5"
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize="7"
        fontWeight="600"
        fill="#fff"
        textLength={Math.min(76, track.title.length * 4.2)}
        lengthAdjust="spacingAndGlyphs"
      >
        {track.title}
      </text>
      <circle cx="50" cy="50" r="2.5" fill="#111" stroke="#999" strokeWidth="0.6" />
    </svg>
  );
});
