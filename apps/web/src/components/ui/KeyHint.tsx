import type { ActionId } from '@beatmatcher/shared';
import { useKeys } from '../../keyboard/useKeys.ts';

/** Small keycap(s) showing which key triggers an action. Hidden on touch-only devices. */
export function KeyHint({ action, className = '' }: { action: ActionId; className?: string }) {
  const keys = useKeys(action);
  if (keys.length === 0) return null;
  return (
    <span className={`key-hint inline-flex gap-0.5 ${className}`} aria-hidden="true">
      {keys.map((key) => (
        <kbd key={key} className="keycap">
          {key}
        </kbd>
      ))}
    </span>
  );
}

export function Keycap({ children }: { children: string }) {
  return <kbd className="keycap">{children}</kbd>;
}
