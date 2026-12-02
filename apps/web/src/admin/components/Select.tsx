import type { SelectHTMLAttributes } from 'react';
import { ChevronDownIcon } from '../../components/ui/Icons.tsx';
import { inputClass } from './styles.ts';

export interface SelectOption<V extends string> {
  value: V;
  label: string;
}

interface SelectProps<V extends string> extends Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  'value' | 'onChange'
> {
  value: V;
  options: readonly SelectOption<V>[];
  onValueChange: (value: V) => void;
}

/** Native select with the console styling (keeps the platform picker on phones). */
export function Select<V extends string>({
  value,
  options,
  onValueChange,
  className = '',
  ...rest
}: SelectProps<V>) {
  return (
    <div className={`relative min-w-0 ${className}`}>
      <select
        {...rest}
        value={value}
        onChange={(e) => {
          const next = options.find((o) => o.value === e.target.value);
          if (next) onValueChange(next.value);
        }}
        className={`${inputClass} cursor-pointer appearance-none pr-8`}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} className="bg-ink-800">
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDownIcon
        size={14}
        className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-ink-300"
      />
    </div>
  );
}
