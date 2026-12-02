import { LEVELS, type LevelDefinition, type LevelId, getLevel } from '@beatmatcher/engine';
import { useGame, useGameState } from '../../game/context.tsx';
import { isUnlocked, totalStars, useProgressStore } from '../../game/progress.ts';
import { type MessageKey, type Translate, useT } from '../../i18n/i18n.ts';
import { Modal } from '../ui/Modal.tsx';
import { Stars } from './Stars.tsx';

export const levelText = (id: LevelId, part: 'title' | 'summary' | 'brief'): MessageKey =>
  `level.${id}.${part}` as MessageKey;

/** "★★ tempo error ≤ 0.25 % and beat mismatch ≤ 6 %" lines for a level. */
export function goalLines(level: LevelDefinition, t: Translate): string[] {
  return level.stars.map((th, i) => {
    const stars = '★'.repeat(i + 1);
    return th.mismatchPercent === null
      ? t('levels.starsTempo', { stars, bpm: th.bpmErrorPercent })
      : t('levels.starsBoth', { stars, bpm: th.bpmErrorPercent, phase: th.mismatchPercent });
  });
}

/** Level list (career). */
export function LevelsScreen() {
  const t = useT();
  const game = useGame();
  const screen = useGameState((s) => s.screen);
  const stars = useProgressStore((s) => s.stars);
  if (screen !== 'levels') return null;

  const total = totalStars(stars);
  const allDone = LEVELS.every((l) => (stars[l.id] ?? 0) > 0);

  return (
    <div className="fixed inset-x-0 top-14 bottom-0 z-40 overflow-y-auto bg-black/70 p-3 backdrop-blur-md sm:p-6">
      <div className="mx-auto flex max-w-5xl flex-col gap-4">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t('levels.title')}</h1>
            <p className="mt-1 max-w-2xl text-sm text-ink-200">{t('levels.subtitle')}</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm text-ink-200" data-testid="total-stars">
              {t('levels.totalStars', { count: total, total: LEVELS.length * 3 })}
            </span>
            <button
              type="button"
              className="pad h-9 px-3 text-sm"
              onClick={() => game.setGuideOpen(true)}
            >
              {t('levels.howTo')}
            </button>
          </div>
        </header>
        {allDone && <p className="text-sm text-led-green">{t('levels.allDone')}</p>}

        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {LEVELS.map((level) => {
            const unlocked = isUnlocked(level.id, stars);
            const earned = stars[level.id] ?? 0;
            return (
              <li key={level.id}>
                <button
                  type="button"
                  disabled={!unlocked}
                  onClick={() => game.openBriefing(level.id)}
                  aria-label={`${t('levels.levelN', { n: level.number })}: ${t(levelText(level.id, 'title'))}${
                    unlocked ? '' : ` (${t('levels.locked')})`
                  }`}
                  className="pad focus-ring flex h-full w-full cursor-pointer flex-col items-start gap-2 !rounded-2xl p-4 text-left disabled:cursor-not-allowed"
                >
                  <span className="flex w-full items-center justify-between">
                    <span className="font-mono text-xs tracking-widest text-ink-300 uppercase">
                      {t('levels.levelN', { n: level.number })}
                    </span>
                    {unlocked ? <Stars count={earned} /> : <span aria-hidden="true">🔒</span>}
                  </span>
                  <span className="text-base font-bold">{t(levelText(level.id, 'title'))}</span>
                  <span className="text-xs leading-snug text-ink-200">
                    {t(levelText(level.id, 'summary'))}
                  </span>
                  {level.timeLimitSeconds && (
                    <span className="mt-auto font-mono text-[0.65rem] text-led-amber">
                      {t('levels.timeLimit', { seconds: level.timeLimitSeconds })}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

/** Explanation shown before a level (and from the HUD while playing). */
export function LevelBriefing() {
  const t = useT();
  const game = useGame();
  const briefing = useGameState((s) => s.briefing);
  const screen = useGameState((s) => s.screen);
  const roundError = useGameState((s) => s.roundError);
  if (!briefing) return null;
  const level = getLevel(briefing);
  const playing = screen === 'level';

  return (
    <Modal
      open
      wide
      title={`${t('levels.levelN', { n: level.number })} · ${t(levelText(level.id, 'title'))}`}
      description={t(levelText(level.id, 'summary'))}
      onClose={() => game.openBriefing(null)}
    >
      <div className="space-y-5 text-sm leading-relaxed">
        <p>{t(levelText(level.id, 'brief'))}</p>
        <section>
          <h3 className="mb-1 text-xs font-bold tracking-widest text-ink-300 uppercase">
            {t('levels.goals')}
          </h3>
          <ul className="space-y-1 font-mono text-xs">
            {goalLines(level, t).map((line) => (
              <li key={line}>{line}</li>
            ))}
            {level.timeLimitSeconds && (
              <li className="text-led-amber">
                {t('levels.timeLimit', { seconds: level.timeLimitSeconds })}
              </li>
            )}
          </ul>
        </section>
        <section>
          <h3 className="mb-1 text-xs font-bold tracking-widest text-ink-300 uppercase">
            {t('levels.controls')}
          </h3>
          <p>{level.controls === 'deck2' ? t('levels.controlsDeck2') : t('levels.controlsBoth')}</p>
          {!level.allowPitch && <p className="mt-1 text-led-amber">{t('levels.pitchLocked')}</p>}
          <p className="mt-2 font-mono text-xs text-ink-200">{t('levels.keys')}</p>
        </section>
        {roundError === 'noLevelTracks' && (
          <p role="alert" className="text-led-amber">
            {t('levels.noTracks')}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            className="pad h-10 px-4 text-sm"
            onClick={() => game.setGuideOpen(true)}
          >
            {t('levels.howTo')}
          </button>
          <button
            type="button"
            className="pad h-10 px-5 text-sm font-bold [--deck-accent:var(--color-led-green)]"
            data-lit="true"
            onClick={() => (playing ? game.openBriefing(null) : void game.startLevel(level.id))}
          >
            {playing ? t('app.close') : t('levels.start')}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** Step-by-step beatmatching guide. */
export function GuideModal() {
  const t = useT();
  const game = useGame();
  const open = useGameState((s) => s.guideOpen);
  const steps: MessageKey[] = [
    'guide.step1',
    'guide.step2',
    'guide.step3',
    'guide.step4',
    'guide.step5',
  ];
  return (
    <Modal
      open={open}
      title={t('guide.title')}
      description={t('guide.intro')}
      onClose={() => game.setGuideOpen(false)}
    >
      <ol className="list-decimal space-y-3 pl-5 text-sm leading-relaxed">
        {steps.map((key) => (
          <li key={key}>{t(key)}</li>
        ))}
      </ol>
      <p className="mt-4 rounded-lg bg-black/30 p-3 font-mono text-xs text-ink-200">
        {t('guide.keys')}
      </p>
    </Modal>
  );
}
