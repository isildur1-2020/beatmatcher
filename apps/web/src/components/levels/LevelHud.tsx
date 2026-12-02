import { type Hint, getLevel } from '@beatmatcher/engine';
import { useCallback, useRef } from 'react';
import { useFrame, useGame, useGameState } from '../../game/context.tsx';
import { type Translate, useT } from '../../i18n/i18n.ts';
import { PITCH_COARSE_STEP, PITCH_FINE_STEP } from '../../game/deck.ts';
import { useKeys } from '../../keyboard/useKeys.ts';
import { Pad } from '../ui/Pad.tsx';
import { Stars } from './Stars.tsx';
import { goalLines, levelText } from './LevelsScreen.tsx';

const COARSE_RATIO = Math.round(PITCH_COARSE_STEP / PITCH_FINE_STEP);

/** Bar above the console while playing a level: goals, timer, explanation, check. */
export function LevelHud() {
  const t = useT();
  const game = useGame();
  const screen = useGameState((s) => s.screen);
  const levelId = useGameState((s) => s.level);
  const timerRef = useRef<HTMLSpanElement>(null);

  useFrame(
    useCallback(() => {
      const el = timerRef.current;
      if (!el) return;
      const left = game.levelTimeLeft;
      const text =
        left === null
          ? t('levels.elapsed', { seconds: Math.floor(game.levelElapsed) })
          : t('levels.timeLeft', { seconds: Math.ceil(left) });
      if (el.textContent !== text) el.textContent = text;
      el.dataset.urgent = left !== null && left < 10 ? 'true' : 'false';
    }, [game, t]),
  );

  if (screen !== 'level' || !levelId) return null;
  const level = getLevel(levelId);

  return (
    <section
      aria-label={t(levelText(level.id, 'title'))}
      className="chassis animate-fade-up flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl px-4 py-3"
    >
      <div className="min-w-0">
        <p className="font-mono text-[0.65rem] tracking-widest text-ink-300 uppercase">
          {t('levels.levelN', { n: level.number })}
        </p>
        <h2 className="truncate text-base font-bold">{t(levelText(level.id, 'title'))}</h2>
      </div>
      <p className="hidden font-mono text-[0.7rem] text-ink-200 md:block">
        {goalLines(level, t)[0]}
      </p>
      <span
        ref={timerRef}
        className="ml-auto font-mono text-sm tabular-nums data-[urgent=true]:animate-pulse data-[urgent=true]:text-led-red"
        aria-live="off"
      />
      <button
        type="button"
        className="pad h-9 px-3 text-sm"
        onClick={() => game.openBriefing(level.id)}
      >
        {t('levels.brief')}
      </button>
      <Pad
        action="training.analyse"
        lit
        onClick={() => game.checkLevel()}
        className="h-9 px-4 text-sm font-bold [--deck-accent:var(--color-led-green)]"
      >
        {t('levels.check')}
      </Pad>
    </section>
  );
}

/** Turns a diagnosis into a sentence with the right keys. */
export function useHintText(): (hint: Hint) => string {
  const t = useT();
  const up = useKeys('active.pitchUp')[0] ?? 'W';
  const down = useKeys('active.pitchDown')[0] ?? 'S';
  const upCoarse = useKeys('active.pitchUpCoarse')[0] ?? 'E';
  const downCoarse = useKeys('active.pitchDownCoarse')[0] ?? 'D';
  const forward = useKeys('active.bendForward')[0] ?? '→';
  const back = useKeys('active.bendBack')[0] ?? '←';
  return (hint) => hintText(hint, t, { up, down, upCoarse, downCoarse, forward, back });
}

export function hintText(
  hint: Hint,
  t: Translate,
  keys: {
    up: string;
    down: string;
    upCoarse?: string;
    downCoarse?: string;
    forward: string;
    back: string;
  },
): string {
  if (hint.kind === 'perfect') return t('hint.perfect');
  const n = hint.deck === 'deck1' ? 1 : 2;
  if (hint.kind === 'tempo') {
    const faster = hint.direction === 'down';
    const coarseKey = faster ? keys.downCoarse : keys.upCoarse;
    // one coarse step = COARSE_RATIO fine steps: suggest it for big corrections
    const coarse = coarseKey ? Math.floor(hint.steps / COARSE_RATIO) : 0;
    const vars = {
      n,
      bpm: hint.bpmDifference.toFixed(2),
      steps: coarse ? hint.steps - coarse * COARSE_RATIO : hint.steps,
      key: faster ? keys.down : keys.up,
      coarse,
      coarseKey: coarseKey ?? '',
    };
    if (coarse > 0) {
      return faster ? t('hint.tempoFasterCoarse', vars) : t('hint.tempoSlowerCoarse', vars);
    }
    return faster ? t('hint.tempoFaster', vars) : t('hint.tempoSlower', vars);
  }
  const vars = {
    n,
    ms: hint.milliseconds,
    key: hint.direction === 'forward' ? keys.forward : keys.back,
  };
  return hint.direction === 'forward' ? t('hint.phaseLate', vars) : t('hint.phaseEarly', vars);
}

/** Result of a level attempt: stars, numbers vs targets, advice, next steps. */
export function LevelResultPanel() {
  const t = useT();
  const game = useGame();
  const outcome = useGameState((s) => s.levelOutcome);
  const screen = useGameState((s) => s.screen);
  const describe = useHintText();
  if (screen !== 'levelResult' || !outcome) return null;
  const level = getLevel(outcome.levelId);
  const [pass] = level.stars;
  const title = outcome.passed
    ? t('levels.passed')
    : outcome.timedOut
      ? t('levels.timeUp')
      : t('levels.failed');

  return (
    <section
      aria-label={title}
      data-testid="level-result"
      className="chassis animate-fade-up flex flex-col gap-4 rounded-2xl p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center gap-4">
        <Stars count={outcome.stars} size="lg" />
        <div>
          <h2
            className={`text-xl font-bold ${outcome.passed ? 'text-led-green' : 'text-led-amber'}`}
          >
            {title}
          </h2>
          <p className="text-sm text-ink-200">
            {t('levels.levelN', { n: level.number })} · {t(levelText(level.id, 'title'))}
            {outcome.newBest && <span className="ml-2 text-led-amber">{t('levels.newBest')}</span>}
          </p>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-2 sm:max-w-lg">
        <Metric
          label={t('levels.tempoError')}
          value={outcome.bpmErrorPercent}
          target={pass.bpmErrorPercent}
          t={t}
          testId="result-tempo"
        />
        {pass.mismatchPercent !== null && (
          <Metric
            label={t('levels.beatMismatch')}
            value={outcome.mismatchPercent}
            target={pass.mismatchPercent}
            t={t}
            testId="result-phase"
          />
        )}
      </dl>

      <div>
        <h3 className="mb-1 text-xs font-bold tracking-widest text-ink-300 uppercase">
          {t('levels.tips')}
        </h3>
        <ul className="space-y-1 text-sm" data-testid="result-hints">
          {outcome.hints.map((hint, i) => (
            <li key={i}>• {describe(hint)}</li>
          ))}
        </ul>
      </div>

      <div className="flex flex-wrap gap-2">
        <Pad
          action="training.retry"
          onClick={() => game.retryLevel()}
          className="h-10 px-4 text-sm font-semibold"
        >
          {t('levels.retry')}
        </Pad>
        {outcome.passed && (
          <Pad
            action="training.next"
            lit
            onClick={() => game.goToNextLevel()}
            className="h-10 px-4 text-sm font-bold [--deck-accent:var(--color-led-green)]"
          >
            {t('levels.next')}
          </Pad>
        )}
        <button type="button" className="pad h-10 px-4 text-sm" onClick={() => game.backToLevels()}>
          {t('levels.all')}
        </button>
      </div>
    </section>
  );
}

function Metric({
  label,
  value,
  target,
  t,
  testId,
}: {
  label: string;
  value: number;
  target: number;
  t: Translate;
  testId: string;
}) {
  const ok = value <= target;
  return (
    <div
      className={`lcd rounded-xl px-3 py-2 ${ok ? '[--deck-accent:var(--color-led-green)]' : '[--deck-accent:var(--color-led-red)]'}`}
    >
      <dt className="text-[0.65rem] tracking-wider text-ink-200 uppercase [text-shadow:none]">
        {label}
      </dt>
      <dd className="text-xl font-bold tabular-nums" data-testid={testId}>
        {value.toFixed(2)} %
      </dd>
      <dd className="text-[0.65rem] opacity-70">{t('levels.target', { value: target })}</dd>
    </div>
  );
}
