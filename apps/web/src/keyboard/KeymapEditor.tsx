import { ACTIONS, type ActionGroup, type ActionId, type Keymap } from '@beatmatcher/shared';
import { useEffect, useState } from 'react';
import { type MessageKey, useT } from '../i18n/i18n.ts';
import { CloseIcon, RefreshIcon } from '../components/ui/Icons.tsx';
import { useKeyLabel } from './keyLabels.ts';
import { keyCapture } from './useKeyboardControls.ts';

export interface KeymapEditorProps {
  keymap: Keymap;
  /** Actions whose binding differs from the layer below (shows a reset button). */
  isCustom: (action: ActionId) => boolean;
  onAssign: (action: ActionId, code: string) => void;
  onClear: (action: ActionId) => void;
  onReset: (action: ActionId) => void;
  onResetAll: () => void;
}

const GROUPS: ActionGroup[] = ['active', 'deck1', 'deck2', 'global'];
/** Keys that cannot be bound (they are needed for the browser / the editor itself). */
const RESERVED = new Set(['Tab', 'Escape']);

export function actionLabelKey(action: ActionId): MessageKey {
  const perDeck = action.startsWith('deck') || action.startsWith('active.');
  const name = perDeck ? action.slice(action.indexOf('.') + 1) : action;
  return `action.${name}` as MessageKey;
}

/** Table of every action and its key, with "press a key to bind" capture. */
export function KeymapEditor({
  keymap,
  isCustom,
  onAssign,
  onClear,
  onReset,
  onResetAll,
}: KeymapEditorProps) {
  const t = useT();
  const label = useKeyLabel();
  const [listening, setListening] = useState<ActionId | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!listening) return;
    keyCapture.active = true;
    const onKey = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.code === 'Escape') {
        setListening(null);
        return;
      }
      if (RESERVED.has(event.code) || ['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) {
        setError(t('keys.reserved'));
        return;
      }
      setError(null);
      onAssign(listening, event.code);
      setListening(null);
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => {
      keyCapture.active = false;
      window.removeEventListener('keydown', onKey, { capture: true });
    };
  }, [listening, onAssign, t]);

  return (
    <div className="space-y-6">
      {GROUPS.map((group) => (
        <section key={group}>
          <h3
            className={`mb-2 text-xs font-semibold tracking-[0.2em] uppercase ${
              group === 'deck1' ? 'text-deck1' : group === 'deck2' ? 'text-deck2' : 'text-ink-200'
            }`}
          >
            {t(`keys.group.${group}`)}
          </h3>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {ACTIONS.filter((a) => a.group === group).map(({ id }) => {
              const name = t(actionLabelKey(id));
              const codes = keymap[id] ?? [];
              const isListening = listening === id;
              return (
                <li
                  key={id}
                  className="flex min-w-0 items-center gap-2 rounded-lg bg-black/25 px-3 py-1.5 text-sm"
                >
                  <span className="min-w-0 flex-1 truncate">{name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setListening(isListening ? null : id);
                    }}
                    aria-label={t('keys.change', { action: name })}
                    aria-pressed={isListening}
                    className={`focus-ring min-w-16 cursor-pointer rounded-md border px-2 py-1 font-mono text-xs ${
                      isListening
                        ? 'animate-pulse border-deck1 text-deck1'
                        : 'border-white/15 bg-black/40 hover:border-white/40'
                    }`}
                  >
                    {isListening
                      ? t('keys.listening')
                      : codes.length
                        ? codes.map(label).join(' · ')
                        : t('keys.unassigned')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onClear(id)}
                    disabled={codes.length === 0}
                    className="focus-ring cursor-pointer rounded p-1 text-ink-300 hover:text-ink-100 disabled:invisible"
                    aria-label={`${t('keys.clear')}: ${name}`}
                    title={t('keys.clear')}
                  >
                    <CloseIcon size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onReset(id)}
                    disabled={!isCustom(id)}
                    className="focus-ring cursor-pointer rounded p-1 text-ink-300 hover:text-ink-100 disabled:invisible"
                    aria-label={`${t('keys.reset')}: ${name}`}
                    title={t('keys.reset')}
                  >
                    <RefreshIcon size={14} />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-ink-300" role="status">
          {error ?? (listening ? t('keys.listeningHint') : '')}
        </p>
        <button type="button" className="pad h-9 px-3 text-sm" onClick={onResetAll}>
          <RefreshIcon size={14} /> {t('keys.resetAll')}
        </button>
      </div>
    </div>
  );
}
