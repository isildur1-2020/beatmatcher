import type { CSSProperties, ReactNode } from 'react';

export type BadgeTone = 'green' | 'red' | 'amber' | 'neutral' | 'deck1' | 'deck2';

const TONES: Record<BadgeTone, { text: string; led: string | null }> = {
  green: { text: 'text-led-green border-led-green/25', led: 'var(--color-led-green)' },
  red: { text: 'text-led-red border-led-red/30', led: 'var(--color-led-red)' },
  amber: { text: 'text-led-amber border-led-amber/30', led: 'var(--color-led-amber)' },
  neutral: { text: 'text-ink-200 border-white/10', led: null },
  deck1: { text: 'text-deck1 border-deck1/30', led: 'var(--color-deck1)' },
  deck2: { text: 'text-deck2 border-deck2/30', led: 'var(--color-deck2)' },
};

interface BadgeProps {
  tone: BadgeTone;
  children: ReactNode;
  title?: string;
  className?: string;
}

/** Small status chip with a glowing LED. */
export function Badge({ tone, children, title, className = '' }: BadgeProps) {
  const { text, led } = TONES[tone];
  return (
    <span
      title={title}
      className={`inline-flex max-w-full items-center gap-1.5 rounded-full border bg-black/35 px-2 py-0.5 text-[11px] leading-5 font-semibold tracking-wide whitespace-nowrap ${text} ${className}`}
    >
      {led && (
        <span
          aria-hidden="true"
          className="led h-1.5! w-1.5! shrink-0"
          data-on="true"
          style={{ '--led-color': led } as CSSProperties}
        />
      )}
      <span className="truncate">{children}</span>
    </span>
  );
}
