import { type InputHTMLAttributes, useId, useState } from 'react';
import { useT } from '../../i18n/i18n.ts';
import { inputClass } from '../components/styles.ts';
import type { FieldError, FieldResult } from '../lib/trackValidation.ts';

interface InlineFieldProps<T> extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange' | 'onBlur' | 'onKeyDown' | 'aria-label'
> {
  /** Accessible name, e.g. "BPM — Alpha Drums". */
  label: string;
  value: string;
  validate: (raw: string) => FieldResult<T>;
  /** Only called with a valid value that differs from the current one. */
  onCommit: (value: T) => void;
  same?: (a: T, current: string) => boolean;
}

/**
 * Input that edits a saved value in place: the change is committed on blur or Enter,
 * Escape restores the saved value, and invalid values are explained below the field.
 */
export function InlineField<T>({
  label,
  value,
  validate,
  onCommit,
  same = (a, current) => String(a) === current,
  className = '',
  ...rest
}: InlineFieldProps<T>) {
  const t = useT();
  const errorId = useId();
  /** null while not editing: the input shows the saved value (also after a rollback). */
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<FieldError | null>(null);

  const reset = () => {
    setDraft(null);
    setError(null);
  };

  const commit = () => {
    if (draft === null) return;
    const result = validate(draft);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    reset();
    if (!same(result.value, value)) onCommit(result.value);
  };

  const message = error ? t(error.key, error.vars) : null;

  return (
    <div className="min-w-0 flex-1">
      <input
        {...rest}
        aria-label={label}
        aria-invalid={message ? true : undefined}
        aria-describedby={message ? errorId : undefined}
        value={draft ?? value}
        onChange={(e) => {
          setDraft(e.target.value);
          if (error) setError(null);
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commit();
          } else if (e.key === 'Escape' && draft !== null) {
            e.preventDefault();
            reset();
          }
        }}
        className={`${inputClass} px-2.5 py-1.5 ${className}`}
      />
      {message && (
        <p id={errorId} role="alert" className="mt-1 text-[11px] leading-snug text-led-red">
          {message}
        </p>
      )}
    </div>
  );
}
