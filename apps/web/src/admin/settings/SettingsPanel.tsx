import {
  type ActionId,
  DEFAULT_SETTINGS,
  type GameSettings,
  type KeymapOverrides,
  SELECTION_MODES,
  assignKey,
  resolveKeymap,
} from '@beatmatcher/shared';
import { type CSSProperties, type FormEvent, useCallback, useMemo, useState } from 'react';
import { ChevronDownIcon, RefreshIcon } from '../../components/ui/Icons.tsx';
import { useToast } from '../../components/ui/Toast.tsx';
import { type MessageKey, useT } from '../../i18n/i18n.ts';
import { KeymapEditor, actionLabelKey } from '../../keyboard/KeymapEditor.tsx';
import { useKeyLabel } from '../../keyboard/keyLabels.ts';
import { Field } from '../components/Field.tsx';
import { cardClass, eyebrowClass, hintClass, inputClass } from '../components/styles.ts';
import {
  assignDefault,
  clearDefault,
  effectiveDefaults,
  isCustomDefault,
  resetDefault,
} from '../lib/keymapDefaults.ts';
import {
  PHYSICS_KEYS,
  PITCH_RANGE_MAX,
  PITCH_RANGE_MIN,
  type SettingsDraft,
  isDraftDirty,
  parseDraft,
  toDraft,
} from '../lib/settingsForm.ts';
import { useAdmin, useAdminActions, useFailure } from '../state/context.tsx';

const PHYSICS_TEXT: Record<(typeof PHYSICS_KEYS)[number], { label: MessageKey; hint: MessageKey }> =
  {
    recordFriction: {
      label: 'admin.settings.recordFriction',
      hint: 'admin.settings.recordFrictionHint',
    },
    platterInertia: {
      label: 'admin.settings.platterInertia',
      hint: 'admin.settings.platterInertiaHint',
    },
    platterFriction: {
      label: 'admin.settings.platterFriction',
      hint: 'admin.settings.platterFrictionHint',
    },
  };

export function SettingsPanel() {
  const settings = useAdmin((s) => s.settings);
  if (!settings) return null;
  return <SettingsForm saved={settings} />;
}

function SettingsForm({ saved }: { saved: GameSettings }) {
  const t = useT();
  const keyLabel = useKeyLabel();
  const { saveSettings } = useAdminActions();
  const fail = useFailure();
  const show = useToast((s) => s.show);
  const [draft, setDraft] = useState<SettingsDraft>(() => toDraft(saved));
  const [busy, setBusy] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const parsed = useMemo(() => parseDraft(draft), [draft]);
  const errors = parsed.ok ? {} : parsed.errors;
  const dirty = isDraftDirty(draft, saved);
  const physicsError = PHYSICS_KEYS.some((key) => errors[key]);

  const keymap = useMemo(() => effectiveDefaults(draft.defaultKeymap), [draft.defaultKeymap]);
  const editKeymap = useCallback(
    (edit: (current: KeymapOverrides) => KeymapOverrides) =>
      setDraft((d) => ({ ...d, defaultKeymap: edit(d.defaultKeymap) })),
    [],
  );
  const onAssign = useCallback(
    (action: ActionId, code: string) => {
      const { displaced } = assignKey(resolveKeymap(draft.defaultKeymap), action, code);
      const other = displaced[0];
      if (other) {
        show(t('keys.displaced', { key: keyLabel(code), action: t(actionLabelKey(other)) }));
      }
      editKeymap((k) => assignDefault(k, action, code));
    },
    [draft.defaultKeymap, editKeymap, show, t, keyLabel],
  );
  const onClear = useCallback(
    (action: ActionId) => editKeymap((k) => clearDefault(k, action)),
    [editKeymap],
  );
  const onReset = useCallback(
    (action: ActionId) => editKeymap((k) => resetDefault(k, action)),
    [editKeymap],
  );
  const onResetAll = useCallback(() => editKeymap(() => ({})), [editKeymap]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!parsed.ok) {
      if (physicsError) setAdvancedOpen(true);
      show(t('admin.settings.invalid'));
      return;
    }
    setBusy(true);
    try {
      const next = await saveSettings(parsed.settings);
      setDraft(toDraft(next));
      show(t('admin.settings.saved'));
    } catch (error) {
      fail(error, 'admin.settings.saveFailed');
    } finally {
      setBusy(false);
    }
  };

  const pitchValue = Number(draft.pitchRangePercent.replace(',', '.'));

  return (
    <form noValidate onSubmit={(e) => void submit(e)} className="space-y-5">
      <header>
        <h2 className="text-xl font-semibold tracking-tight">{t('admin.settings.heading')}</h2>
        <p className="mt-1 max-w-2xl text-sm text-ink-200">{t('admin.settings.description')}</p>
      </header>

      <fieldset className={`${cardClass} p-4 sm:p-5`}>
        <legend className="sr-only">{t('admin.settings.mode')}</legend>
        <p aria-hidden="true" className={eyebrowClass}>
          {t('admin.settings.mode')}
        </p>
        <p className={hintClass}>{t('admin.settings.modeHint')}</p>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {SELECTION_MODES.map((mode) => (
            <label
              key={mode}
              className="relative flex cursor-pointer flex-col gap-1.5 rounded-xl border border-white/10 bg-black/25 p-4 transition-colors hover:border-white/20 has-checked:border-deck1/60 has-checked:bg-deck1/[0.06] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-deck1"
            >
              <input
                type="radio"
                name="selectionMode"
                value={mode}
                checked={draft.selectionMode === mode}
                onChange={() => setDraft((d) => ({ ...d, selectionMode: mode }))}
                className="peer sr-only"
              />
              <span className="flex items-center gap-2 text-sm font-semibold">
                <span
                  aria-hidden="true"
                  className="led shrink-0"
                  data-on={draft.selectionMode === mode}
                  style={{ '--led-color': 'var(--color-deck1)' } as CSSProperties}
                />
                {t(`admin.settings.mode.${mode}.title`)}
                {mode === DEFAULT_SETTINGS.selectionMode && (
                  <span className="ml-auto rounded border border-white/15 px-1.5 text-[10px] font-semibold tracking-wider text-ink-300 uppercase">
                    {t('admin.settings.default')}
                  </span>
                )}
              </span>
              <span className="text-xs leading-relaxed text-ink-200">
                {t(`admin.settings.mode.${mode}.desc`)}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <section className={`${cardClass} p-4 sm:p-5`}>
        <Field
          label={t('admin.settings.pitchRange')}
          hint={t('admin.settings.pitchRangeHint', { min: PITCH_RANGE_MIN, max: PITCH_RANGE_MAX })}
          error={
            errors.pitchRangePercent
              ? t(errors.pitchRangePercent, { min: PITCH_RANGE_MIN, max: PITCH_RANGE_MAX })
              : null
          }
        >
          {(props) => (
            <div className="flex flex-wrap items-center gap-4">
              <input
                {...props}
                type="text"
                inputMode="decimal"
                value={draft.pitchRangePercent}
                onChange={(e) => setDraft((d) => ({ ...d, pitchRangePercent: e.target.value }))}
                className={`${inputClass} w-24! text-right font-mono tabular-nums`}
              />
              <input
                type="range"
                min={PITCH_RANGE_MIN}
                max={PITCH_RANGE_MAX}
                step={1}
                aria-hidden="true"
                tabIndex={-1}
                value={Number.isFinite(pitchValue) ? pitchValue : PITCH_RANGE_MIN}
                onChange={(e) => setDraft((d) => ({ ...d, pitchRangePercent: e.target.value }))}
                className="h-2 min-w-32 flex-1 cursor-pointer accent-[var(--color-deck1)]"
              />
              <span className="lcd rounded-md px-2.5 py-1 font-mono text-sm tabular-nums">
                ±{Number.isFinite(pitchValue) ? pitchValue : '--'}%
              </span>
            </div>
          )}
        </Field>
      </section>

      <details open={advancedOpen} className={`${cardClass} group p-4 sm:p-5`}>
        <summary
          onClick={(e) => {
            // Fully controlled, so a failed save can open it again.
            e.preventDefault();
            setAdvancedOpen((open) => !open);
          }}
          className="focus-ring flex cursor-pointer list-none items-center justify-between gap-3 rounded [&::-webkit-details-marker]:hidden"
        >
          <span className={eyebrowClass}>{t('admin.settings.advanced')}</span>
          <ChevronDownIcon
            size={18}
            className="shrink-0 text-ink-200 transition-transform group-open:rotate-180"
          />
        </summary>
        <p className={hintClass}>{t('admin.settings.advancedHint')}</p>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {PHYSICS_KEYS.map((key) => (
            <Field
              key={key}
              label={t(PHYSICS_TEXT[key].label)}
              hint={t(PHYSICS_TEXT[key].hint)}
              error={errors[key] ? t(errors[key]) : null}
            >
              {(props) => (
                <input
                  {...props}
                  type="text"
                  inputMode="decimal"
                  value={draft.physics[key]}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, physics: { ...d.physics, [key]: e.target.value } }))
                  }
                  className={`${inputClass} font-mono tabular-nums`}
                />
              )}
            </Field>
          ))}
        </div>
      </details>

      <section
        aria-labelledby="admin-settings-keymap"
        // KeymapEditor rows are grid items without min-w-0: keep long labels from widening them
        className={`${cardClass} p-4 sm:p-5 [&_li]:min-w-0`}
      >
        <h3 id="admin-settings-keymap" className={eyebrowClass}>
          {t('admin.settings.keymap')}
        </h3>
        <p className={`${hintClass} mb-4`}>{t('admin.settings.keymapHint')}</p>
        {errors.defaultKeymap && (
          <p role="alert" className="mb-3 text-sm text-led-red">
            {t(errors.defaultKeymap)}
          </p>
        )}
        <KeymapEditor
          keymap={keymap}
          isCustom={(action) => isCustomDefault(draft.defaultKeymap, action)}
          onAssign={onAssign}
          onClear={onClear}
          onReset={onReset}
          onResetAll={onResetAll}
        />
      </section>

      <div className="flex justify-end">
        <button
          type="button"
          className="focus-ring inline-flex cursor-pointer items-center gap-1.5 rounded px-1 text-xs text-ink-300 hover:text-ink-100"
          onClick={() => setDraft(toDraft(DEFAULT_SETTINGS))}
        >
          <RefreshIcon size={12} />
          {t('admin.settings.restoreDefaults')}
        </button>
      </div>

      <div className="chassis sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
        <p className="flex items-center gap-2 text-sm" aria-live="polite">
          <span
            aria-hidden="true"
            className="led"
            data-on="true"
            style={
              {
                '--led-color': dirty ? 'var(--color-led-amber)' : 'var(--color-led-green)',
              } as CSSProperties
            }
          />
          {dirty ? t('admin.settings.unsaved') : t('admin.settings.upToDate')}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            className="pad h-10 px-4 text-sm"
            disabled={!dirty || busy}
            onClick={() => setDraft(toDraft(saved))}
          >
            {t('admin.settings.discard')}
          </button>
          <button
            type="submit"
            className="pad h-10 px-5 text-sm font-semibold"
            data-lit={dirty || undefined}
            disabled={!dirty || busy}
            aria-busy={busy}
          >
            {busy ? t('admin.settings.saving') : t('admin.settings.save')}
          </button>
        </div>
      </div>
    </form>
  );
}
