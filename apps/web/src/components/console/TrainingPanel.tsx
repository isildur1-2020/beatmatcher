import type { MixStats } from '@beatmatcher/engine';
import { useCallback, useEffect, useRef } from 'react';
import { useFrame, useGame, useGameState } from '../../game/context.tsx';
import { type Translate, useT } from '../../i18n/i18n.ts';
import { drawBeatLadder } from './beatLadder.ts';

export function formatStats(stats: MixStats, t: Translate) {
  return {
    bpmDiff: `${stats.bpmDiff.toFixed(1)} bpm`,
    bpmError: `${stats.bpmDiffPercent.toFixed(2)} %`,
    totalMismatch: `${stats.totalMismatchPercent.toFixed(1)} %`,
    beatPeriod:
      stats.beatPeriodSeconds === null
        ? t('training.infinite')
        : t('training.seconds', { value: Math.round(stats.beatPeriodSeconds) }),
  };
}

const STAT_KEYS = ['bpmDiff', 'bpmError', 'totalMismatch', 'beatPeriod'] as const;

/** Training results: live statistics and the beat ladder (updated every frame, like the original). */
export function TrainingPanel() {
  const t = useT();
  const game = useGame();
  const screen = useGameState((s) => s.screen);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sizeRef = useRef({ width: 0, height: 0 });
  const valueRefs = useRef<Record<string, HTMLElement | null>>({});
  const sectionRef = useRef<HTMLElement>(null);
  const visible = screen === 'results' || screen === 'levelResult';

  useEffect(() => {
    if (visible) sectionRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  }, [visible]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const width = canvas.parentElement?.clientWidth ?? 600;
      const height = Math.max(90, Math.min(160, width * 0.18));
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      canvas.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0);
      sizeRef.current = { width, height };
    };
    resize();
    const observer = new ResizeObserver(resize);
    if (canvas.parentElement) observer.observe(canvas.parentElement);
    return () => observer.disconnect();
  }, [screen]);

  useFrame(
    useCallback(() => {
      if (screen !== 'results' && screen !== 'levelResult') return;
      const outcome = game.state.levelOutcome;
      // a level result is frozen at the moment it was checked
      const stats = screen === 'levelResult' && outcome ? outcome.stats : game.stats();
      if (!stats) return;
      const formatted = formatStats(stats, t);
      for (const key of STAT_KEYS) {
        const el = valueRefs.current[key];
        if (el && el.textContent !== formatted[key]) el.textContent = formatted[key];
      }
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) drawBeatLadder(ctx, stats, sizeRef.current.width, sizeRef.current.height);
    }, [game, screen, t]),
  );

  if (!visible) return null;

  const labels = {
    bpmDiff: t('training.bpmDiff'),
    bpmError: t('training.bpmError'),
    totalMismatch: t('training.totalMismatch'),
    beatPeriod: t('training.beatPeriod'),
  };

  return (
    <section
      ref={sectionRef}
      aria-label={t('training.results')}
      className="chassis animate-fade-up flex flex-col gap-4 rounded-2xl p-4"
    >
      <h2 className="text-xs font-bold tracking-[0.3em] text-ink-300 uppercase">
        {t('training.results')}
      </h2>
      <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {STAT_KEYS.map((key) => (
          <div key={key} className="lcd deck-1 rounded-xl px-3 py-2.5 text-center">
            <dt className="text-[0.65rem] tracking-wider text-ink-200 uppercase [text-shadow:none]">
              {labels[key]}
            </dt>
            <dd
              ref={(el) => {
                valueRefs.current[key] = el;
              }}
              data-testid={`stat-${key}`}
              className="mt-1 text-xl font-bold tabular-nums sm:text-2xl"
            >
              –
            </dd>
          </div>
        ))}
      </dl>
      <figure className="flex flex-col gap-2">
        <figcaption className="text-xs font-semibold tracking-wider text-ink-200 uppercase">
          {t('training.ladder')}
        </figcaption>
        <div className="w-full overflow-hidden rounded-xl bg-black/40 shadow-[inset_0_2px_8px_rgb(0_0_0/0.8)]">
          <canvas
            ref={canvasRef}
            data-testid="beat-ladder"
            aria-label={t('training.ladderHint')}
            role="img"
          />
        </div>
        <p className="text-xs text-ink-300">{t('training.ladderHint')}</p>
      </figure>
    </section>
  );
}
