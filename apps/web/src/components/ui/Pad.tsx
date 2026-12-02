import type { ActionId } from '@beatmatcher/shared';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { KeyHint } from './KeyHint.tsx';

interface PadProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  lit?: boolean;
  action?: ActionId;
  /** Where to place the key hint. */
  hint?: 'corner' | 'inline' | 'none';
  children?: ReactNode;
}

/** A console-style backlit button, optionally showing its keyboard shortcut. */
export function Pad({ lit, action, hint = 'corner', className = '', children, ...rest }: PadProps) {
  return (
    <button
      type="button"
      data-lit={lit ? 'true' : undefined}
      className={`pad focus-ring cursor-pointer ${className}`}
      {...rest}
    >
      {children}
      {action && hint === 'inline' && <KeyHint action={action} />}
      {action && hint === 'corner' && (
        <KeyHint
          action={action}
          className="pointer-events-none absolute -top-2 -right-2 scale-90"
        />
      )}
    </button>
  );
}
