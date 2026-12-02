import { type CSSProperties, useEffect, useId, useRef, useState } from 'react';
import { RefreshIcon, WarningIcon } from '../../components/ui/Icons.tsx';
import { useToast } from '../../components/ui/Toast.tsx';
import { useT } from '../../i18n/i18n.ts';
import { Badge } from '../components/Badge.tsx';
import { cardClass } from '../components/styles.ts';
import { useAdmin, useAdminActions, useFailure } from '../state/context.tsx';

/** "X of Y audio files available" + sync button; polls the status while a sync runs. */
export function MediaStatusBar() {
  const t = useT();
  const media = useAdmin((s) => s.media);
  const interval = useAdmin((s) => s.pollIntervalMs);
  const { startMediaSync, refreshMedia } = useAdminActions();
  const fail = useFailure();
  const show = useToast((s) => s.show);
  const [starting, setStarting] = useState(false);
  const hintId = useId();
  const syncing = media?.syncing ?? false;

  // Poll while syncing; the store reloads the track list when the sync ends.
  useEffect(() => {
    if (!syncing) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        await refreshMedia();
      } catch {
        // keep polling: a single failed status request should not stop the progress view
      }
      if (!cancelled) timer = setTimeout(tick, interval);
    };
    timer = setTimeout(tick, interval);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [syncing, interval, refreshMedia]);

  const wasSyncing = useRef(syncing);
  useEffect(() => {
    if (wasSyncing.current && !syncing) show(t('admin.media.syncDone'));
    wasSyncing.current = syncing;
  }, [syncing, show, t]);

  const sync = async () => {
    setStarting(true);
    try {
      await startMediaSync();
      show(t('admin.media.syncStarted'));
    } catch (error) {
      fail(error, 'admin.media.syncFailed');
    } finally {
      setStarting(false);
    }
  };

  const ratio = media && media.total > 0 ? media.available / media.total : 0;
  const complete = media !== null && media.missing === 0;
  // red only for a failed sync; missing files are a warning (amber)
  const ledColor = media?.lastError
    ? 'var(--color-led-red)'
    : syncing || !complete
      ? 'var(--color-led-amber)'
      : 'var(--color-led-green)';

  return (
    <section
      aria-label={t('admin.media.label')}
      aria-busy={syncing}
      className={`${cardClass} flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span
          aria-hidden="true"
          className={`led shrink-0 ${syncing ? 'animate-pulse' : ''}`}
          data-on={media !== null}
          style={{ '--led-color': ledColor } as CSSProperties}
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium" aria-live="polite">
            {media
              ? t('admin.media.summary', { available: media.available, total: media.total })
              : t('admin.media.unknown')}
          </p>
          <div
            aria-hidden="true"
            className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-black/60 shadow-[inset_0_1px_2px_rgb(0_0_0/0.8)]"
          >
            <div
              className={`h-full rounded-full transition-[width] duration-500 ${
                complete ? 'bg-led-green/70' : 'bg-led-amber/70'
              }`}
              style={{ width: `${Math.round(ratio * 100)}%` }}
            />
          </div>
          {media?.lastError && (
            <p className="mt-1.5 flex items-start gap-1.5 text-xs text-led-red">
              <WarningIcon size={14} className="mt-px shrink-0" />
              <span className="min-w-0 break-words">
                {t('admin.media.lastError', { message: media.lastError })}
              </span>
            </p>
          )}
        </div>
        {media && (
          <span className="hidden shrink-0 sm:block">
            <Badge tone={media.missing > 0 ? 'amber' : 'green'}>
              {media.missing > 0
                ? t('admin.media.missing', { count: media.missing })
                : t('admin.media.allPresent')}
            </Badge>
          </span>
        )}
      </div>
      <button
        type="button"
        className="pad h-10 shrink-0 px-4 text-sm"
        onClick={() => void sync()}
        disabled={syncing || starting}
        title={t('admin.media.syncHint')}
        aria-describedby={hintId}
      >
        <RefreshIcon size={16} className={syncing ? 'animate-spin' : ''} />
        {syncing ? t('admin.media.syncing') : t('admin.media.sync')}
      </button>
      <p id={hintId} className="sr-only">
        {t('admin.media.syncHint')}
      </p>
    </section>
  );
}
