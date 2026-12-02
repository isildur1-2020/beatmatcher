import type { CSSProperties } from 'react';

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Accessible name (the switch has no visible text). */
  label: string;
  disabled?: boolean;
  className?: string;
}

/** On/off toggle with a status LED, announced as a switch. */
export function Switch({ checked, onChange, label, disabled, className = '' }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`focus-ring group relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border border-black/80 bg-ink-950 shadow-[inset_0_2px_4px_rgb(0_0_0/0.9),0_1px_0_rgb(255_255_255/0.06)] transition-colors disabled:cursor-not-allowed disabled:opacity-40 aria-checked:bg-led-green/15 ${className}`}
    >
      <span className="absolute left-0.5 flex h-[22px] w-[22px] items-center justify-center rounded-full border border-black/70 bg-linear-to-b from-[#4a515d] to-[#23272e] shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_2px_4px_rgb(0_0_0/0.7)] transition-transform duration-150 group-aria-checked:translate-x-5">
        <span
          className="led h-1.5! w-1.5!"
          data-on={checked}
          style={{ '--led-color': 'var(--color-led-green)' } as CSSProperties}
        />
      </span>
    </button>
  );
}
