import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  HeadphonesIcon,
  KeyboardIcon,
  LogoutIcon,
  SwapIcon,
  WarningIcon,
  WaveIcon,
} from '../components/ui/Icons.tsx';
import { LanguageSwitcher } from '../components/ui/LanguageSwitcher.tsx';
import { useToast } from '../components/ui/Toast.tsx';
import { useT } from '../i18n/i18n.ts';
import { cardClass } from './components/styles.ts';
import { MatchupsPanel } from './matchups/MatchupsPanel.tsx';
import { SettingsPanel } from './settings/SettingsPanel.tsx';
import { useAdmin, useAdminActions, useFailure } from './state/context.tsx';
import { TracksPanel } from './tracks/TracksPanel.tsx';

export const TABS = ['tracks', 'matchups', 'settings'] as const;
export type AdminTab = (typeof TABS)[number];

const TAB_ICONS: Record<AdminTab, ReactNode> = {
  tracks: <WaveIcon size={16} />,
  matchups: <SwapIcon size={16} />,
  settings: <KeyboardIcon size={16} />,
};

function tabFromHash(): AdminTab {
  const hash = window.location.hash.slice(1);
  return (TABS as readonly string[]).includes(hash) ? (hash as AdminTab) : 'tracks';
}

/** Header, tabs and the active panel, once signed in. */
export function AdminShell() {
  const t = useT();
  const status = useAdmin((s) => s.status);
  const trackCount = useAdmin((s) => s.tracks.length);
  const matchupCount = useAdmin((s) => s.matchups.length);
  const { loadAll, logout } = useAdminActions();
  const fail = useFailure();
  const show = useToast((s) => s.show);
  const [tab, setTab] = useState<AdminTab>(tabFromHash);
  const tabRefs = useRef<Partial<Record<AdminTab, HTMLButtonElement | null>>>({});

  useEffect(() => {
    loadAll().catch(fail);
  }, [loadAll, fail]);

  useEffect(() => {
    document.title = t('admin.title');
  }, [t]);

  const select = (next: AdminTab, focus = false) => {
    setTab(next);
    window.history.replaceState(null, '', `#${next}`);
    if (focus) tabRefs.current[next]?.focus();
  };

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = TABS.indexOf(tab);
    const target =
      event.key === 'ArrowRight'
        ? TABS[(index + 1) % TABS.length]
        : event.key === 'ArrowLeft'
          ? TABS[(index - 1 + TABS.length) % TABS.length]
          : event.key === 'Home'
            ? TABS[0]
            : event.key === 'End'
              ? TABS[TABS.length - 1]
              : undefined;
    if (!target) return;
    event.preventDefault();
    select(target, true);
  };

  const signOut = async () => {
    try {
      await logout();
      show(t('admin.loggedOut'));
    } catch (error) {
      fail(error);
    }
  };

  const counts: Partial<Record<AdminTab, number>> = {
    tracks: trackCount,
    matchups: matchupCount,
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-white/5 bg-ink-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5 lg:flex-none">
            <span
              aria-hidden="true"
              className="led shrink-0"
              data-on="true"
              style={{ '--led-color': 'var(--color-led-green)' } as CSSProperties}
            />
            <h1 className="truncate text-base font-semibold tracking-tight sm:text-lg">
              {t('admin.title')}
            </h1>
          </div>

          <div className="flex items-center gap-2 lg:order-last">
            <LanguageSwitcher />
            <a href="/" className="pad focus-ring h-9 px-2.5 text-sm" title={t('admin.backToGame')}>
              <HeadphonesIcon size={16} />
              <span className="sr-only sm:not-sr-only">{t('admin.backToGame')}</span>
            </a>
            <button
              type="button"
              className="pad h-9 cursor-pointer px-2.5 text-sm"
              title={t('admin.logout')}
              onClick={() => void signOut()}
            >
              <LogoutIcon size={16} />
              <span className="sr-only sm:not-sr-only">{t('admin.logout')}</span>
            </button>
          </div>

          <div
            role="tablist"
            aria-label={t('admin.tabs.label')}
            className="grid w-full grid-cols-3 gap-1 rounded-xl border border-black/60 bg-black/40 p-1 shadow-[inset_0_1px_3px_rgb(0_0_0/0.8)] lg:mx-auto lg:w-auto lg:flex-none"
          >
            {TABS.map((id) => {
              const selected = id === tab;
              const count = counts[id];
              return (
                <button
                  key={id}
                  ref={(el) => {
                    tabRefs.current[id] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`admin-tab-${id}`}
                  aria-selected={selected}
                  aria-controls={selected ? `admin-panel-${id}` : undefined}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => select(id)}
                  onKeyDown={onTabKeyDown}
                  className={`focus-ring flex min-w-0 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors lg:px-4 ${
                    selected
                      ? 'bg-linear-to-b from-ink-600 to-ink-700 text-deck1 shadow-[inset_0_1px_0_rgb(255_255_255/0.08),0_0_14px_color-mix(in_oklab,var(--color-deck1)_20%,transparent)]'
                      : 'text-ink-200 hover:text-ink-100'
                  }`}
                >
                  <span className="hidden sm:inline-flex">{TAB_ICONS[id]}</span>
                  <span className="truncate">{t(`admin.tabs.${id}`)}</span>
                  {count !== undefined && status === 'ready' && (
                    <span className="hidden rounded bg-black/40 px-1.5 font-mono text-[10px] text-ink-300 tabular-nums sm:inline">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main
        id={`admin-panel-${tab}`}
        role="tabpanel"
        aria-labelledby={`admin-tab-${tab}`}
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 outline-none sm:py-8"
      >
        {status === 'ready' ? (
          tab === 'tracks' ? (
            <TracksPanel />
          ) : tab === 'matchups' ? (
            <MatchupsPanel onOpenSettings={() => select('settings', true)} />
          ) : (
            <SettingsPanel />
          )
        ) : status === 'error' ? (
          <div className={`${cardClass} mx-auto max-w-md px-6 py-10 text-center`} role="alert">
            <WarningIcon size={28} className="mx-auto text-led-amber" />
            <p className="mt-3 text-sm">{t('admin.loadError')}</p>
            <button
              type="button"
              className="pad mt-5 h-10 px-5 text-sm"
              onClick={() => loadAll().catch(fail)}
            >
              {t('app.retry')}
            </button>
          </div>
        ) : (
          <p className="py-16 text-center text-sm text-ink-300" role="status">
            {t('app.loading')}
          </p>
        )}
      </main>
    </div>
  );
}
