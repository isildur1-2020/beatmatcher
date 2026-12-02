import type { AdminTrack } from '@beatmatcher/shared';
import { type KeyboardEvent, useEffect, useId, useMemo, useState } from 'react';
import { SearchIcon } from '../../components/ui/Icons.tsx';
import { useLocale, useT } from '../../i18n/i18n.ts';
import { formatBpm } from '../lib/format.ts';
import { isTrackPlayable } from '../lib/compatibility.ts';
import { searchTracks } from '../lib/trackFilters.ts';
import { inputClass, labelClass } from './styles.ts';

/** Options rendered at once (the library has hundreds of loops). */
export const MAX_PICKER_OPTIONS = 50;

interface TrackPickerProps {
  label: string;
  deck: 1 | 2;
  /** Tracks in display order (sorted by title). */
  tracks: readonly AdminTrack[];
  value: string | null;
  onChange: (id: string | null) => void;
}

/** Searchable single-select (ARIA combobox + listbox) showing title · BPM · category. */
export function TrackPicker({ label, deck, tracks, value, onChange }: TrackPickerProps) {
  const t = useT();
  const locale = useLocale();
  const id = useId();
  const inputId = `${id}-input`;
  const listId = `${id}-list`;
  const optionId = (index: number) => `${id}-option-${index}`;

  /** Text typed by the user; null shows the selected track's title. */
  const [query, setQuery] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const selected = useMemo(() => tracks.find((t) => t.id === value) ?? null, [tracks, value]);
  const matches = useMemo(() => searchTracks(tracks, query ?? ''), [tracks, query]);
  const options = matches.slice(0, MAX_PICKER_OPTIONS);
  const hidden = matches.length - options.length;

  useEffect(() => {
    if (!open) return;
    document.getElementById(`${id}-option-${active}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [active, open, id]);

  const describe = (track: AdminTrack) => {
    const parts = [
      track.title,
      `${formatBpm(track.bpm, locale)} BPM`,
      t(`category.${track.category}`),
    ];
    if (!track.enabled) parts.push(t('admin.tracks.status.disabled'));
    if (!track.available) parts.push(t('admin.tracks.status.missing'));
    return parts.join(' · ');
  };

  const openList = () => {
    const index = selected ? options.findIndex((o) => o.id === selected.id) : -1;
    setActive(Math.max(0, index));
    setOpen(true);
  };

  const choose = (track: AdminTrack) => {
    onChange(track.id);
    setQuery(null);
    setOpen(false);
  };

  const close = () => {
    setOpen(false);
    setQuery(null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (!open) openList();
        else setActive((a) => Math.min(a + 1, options.length - 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (!open) openList();
        else setActive((a) => Math.max(a - 1, 0));
        break;
      case 'Enter': {
        const option = options[active];
        if (open && option) {
          event.preventDefault();
          choose(option);
        }
        break;
      }
      case 'Escape':
        if (open || query !== null) {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
        break;
      default:
    }
  };

  return (
    <div className={`relative min-w-0 ${deck === 1 ? 'deck-1' : 'deck-2'}`}>
      <label htmlFor={inputId} className={`${labelClass} flex items-center gap-2`}>
        <span
          aria-hidden="true"
          className={`h-2 w-2 rounded-full ${deck === 1 ? 'bg-deck1' : 'bg-deck2'} shadow-[0_0_8px_currentColor]`}
        />
        <span className={deck === 1 ? 'text-deck1' : 'text-deck2'}>{label}</span>
      </label>
      <div className="relative">
        <SearchIcon
          size={16}
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-300"
        />
        <input
          id={inputId}
          type="text"
          role="combobox"
          autoComplete="off"
          spellCheck={false}
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={open && options[active] ? optionId(active) : undefined}
          placeholder={t('admin.picker.placeholder')}
          value={query ?? selected?.title ?? ''}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
            if (e.target.value === '') onChange(null);
          }}
          onClick={() => {
            if (!open) openList();
          }}
          onKeyDown={onKeyDown}
          onBlur={close}
          className={`${inputClass} pl-9`}
        />
        {open && (
          <div
            className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-xl border border-white/10 bg-ink-850 shadow-[0_20px_40px_-10px_rgb(0_0_0/0.9)]"
            onMouseDown={(e) => e.preventDefault()}
          >
            <ul
              id={listId}
              role="listbox"
              aria-label={label}
              className="max-h-72 overflow-y-auto py-1"
            >
              {options.map((track, index) => {
                const playable = isTrackPlayable(track);
                return (
                  <li
                    key={track.id}
                    id={optionId(index)}
                    role="option"
                    aria-selected={track.id === value}
                    aria-label={describe(track)}
                    data-active={index === active}
                    onMouseMove={() => setActive(index)}
                    onClick={() => choose(track)}
                    className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm data-[active=true]:bg-white/[0.07] aria-selected:text-[var(--deck-accent)]"
                  >
                    <span
                      className={`min-w-0 flex-1 truncate ${playable ? '' : 'text-ink-300 line-through'}`}
                    >
                      {track.title}
                    </span>
                    <span className="shrink-0 font-mono text-xs text-ink-200 tabular-nums">
                      {formatBpm(track.bpm, locale)}
                    </span>
                    <span className="w-16 shrink-0 truncate text-right text-[10px] tracking-wider text-ink-300 uppercase">
                      {t(`category.${track.category}`)}
                    </span>
                  </li>
                );
              })}
            </ul>
            {(options.length === 0 || hidden > 0) && (
              <p className="border-t border-white/5 px-3 py-2 text-xs text-ink-300">
                {options.length === 0
                  ? t('admin.picker.empty')
                  : t('admin.picker.more', { count: hidden })}
              </p>
            )}
          </div>
        )}
      </div>
      <p
        className="lcd mt-2 flex items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-xs"
        aria-hidden="true"
      >
        {selected ? (
          <>
            <span className="tabular-nums">{formatBpm(selected.bpm, locale)} BPM</span>
            <span className="truncate tracking-widest uppercase">
              {t(`category.${selected.category}`)}
            </span>
          </>
        ) : (
          <span className="lcd-ghost">--- BPM</span>
        )}
      </p>
    </div>
  );
}
