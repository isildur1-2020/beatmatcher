import { useGame, useGameState } from '../game/context.tsx';
import { useT } from '../i18n/i18n.ts';
import { KeyboardIcon, MenuIcon } from './ui/Icons.tsx';
import { KeyHint } from './ui/KeyHint.tsx';
import { LanguageSwitcher } from './ui/LanguageSwitcher.tsx';

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
        <circle cx="16" cy="16" r="15" fill="#0b0b0c" stroke="#22d3ee" strokeWidth="1.5" />
        <circle cx="16" cy="16" r="10" fill="none" stroke="#ffffff22" />
        <circle cx="16" cy="16" r="5" fill="#fb923c" />
        <circle cx="16" cy="16" r="1.2" fill="#000" />
      </svg>
      <span className="hidden text-sm font-black tracking-[0.3em] whitespace-nowrap uppercase min-[420px]:inline sm:text-base">
        Beat Matcher
      </span>
    </span>
  );
}

export function TopBar() {
  const t = useT();
  const game = useGame();
  const screen = useGameState((s) => s.screen);
  const playing = screen !== 'intro';
  const modeLabel =
    screen === 'freestyle'
      ? t('nav.modeFreestyle')
      : screen === 'training' || screen === 'results'
        ? t('nav.modeTraining')
        : playing
          ? t('nav.modeLevels')
          : null;

  return (
    <header className="sticky top-0 z-50 flex h-14 items-center gap-2 sm:gap-3 border-b border-white/5 bg-ink-950/80 px-3 backdrop-blur-md sm:px-5">
      <Logo />
      {modeLabel && (
        <span className="hidden rounded-full border border-white/10 px-2.5 py-0.5 text-[0.65rem] font-semibold tracking-widest text-ink-200 uppercase sm:inline">
          {modeLabel}
        </span>
      )}
      <nav className="ml-auto flex items-center gap-2">
        {playing && (
          <button
            type="button"
            className="pad h-9 cursor-pointer gap-2 px-2.5 text-sm"
            onClick={() => game.backToMenu()}
            aria-label={t('nav.menu')}
          >
            <MenuIcon size={16} />
            <span className="hidden sm:inline">{t('nav.menu')}</span>
            <KeyHint action="app.menu" className="hidden md:inline-flex" />
          </button>
        )}
        <button
          type="button"
          className="pad h-9 cursor-pointer gap-2 px-2.5 text-sm"
          onClick={() => game.setGuideOpen(true)}
          aria-label={t('nav.guide')}
          title={t('nav.guide')}
        >
          <span aria-hidden="true" className="font-bold">
            ?
          </span>
          <span className="hidden lg:inline">{t('nav.guide')}</span>
        </button>
        <button
          type="button"
          className="pad h-9 cursor-pointer gap-2 px-2.5 text-sm"
          onClick={() => game.setKeymapOpen(true)}
          aria-label={t('nav.keyboard')}
        >
          <KeyboardIcon size={16} />
          <span className="hidden sm:inline">{t('nav.keyboard')}</span>
          <KeyHint action="app.help" className="hidden md:inline-flex" />
        </button>
        <LanguageSwitcher />
      </nav>
    </header>
  );
}
