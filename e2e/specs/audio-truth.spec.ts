/**
 * The essential promise of the game, verified on REAL audio in a real browser:
 * once two loops are matched, their kicks land together — and the game's statistics describe
 * exactly what is heard. Uses apps/web/test/audioTruthHarness.ts (rendered offline, sample exact).
 */
import { type Page, expect, test } from '@playwright/test';

type Report = {
  checkpoints: Array<{
    time: number;
    modelSinceLeft: number;
    modelSinceRight: number;
    modelLag: number;
    audioSinceLeft: number | null;
    audioSinceRight: number | null;
  }>;
  pairErrorsMs: number[];
  intervalsLeftMs: number[];
  intervalsRightMs: number[];
  targetIntervalMs: number;
};

/** Detector precision on clean kicks is ~0.3 ms; we allow 1 ms. */
const TOLERANCE_MS = 1;

async function run(page: Page, fn: string, arg?: unknown) {
  await page.goto('/');
  return page.evaluate(
    async ({ fn, arg }) => {
      const path = '/test/audioTruthHarness.ts';
      const harness = await import(/* @vite-ignore */ path);
      return (harness as Record<string, (a?: unknown) => Promise<Report>>)[fn]!(arg);
    },
    { fn, arg },
  ) as Promise<Report>;
}

const circular = (a: number, b: number, period: number) => {
  const d = Math.abs(a - b) % period;
  return Math.min(d, period - d);
};

test.describe('audio truth (OfflineAudioContext, real decoding and scheduling)', () => {
  test('auto match: kicks of both decks coincide within 1 ms for 23 s, across many loop laps', async ({
    page,
  }) => {
    const report = await run(page, 'autoMatchScenario', true);
    expect(report.pairErrorsMs.length).toBeGreaterThan(40);
    expect(Math.max(...report.pairErrorsMs)).toBeLessThan(TOLERANCE_MS);
    // the tempo heard is exactly the target tempo on both channels
    for (const list of [report.intervalsLeftMs, report.intervalsRightMs]) {
      for (const interval of list) {
        expect(Math.abs(interval - report.targetIntervalMs)).toBeLessThan(TOLERANCE_MS);
      }
    }
    // and the game's own measurement says "in phase"
    for (const c of report.checkpoints.filter((c) => c.time > 1.2)) {
      expect(Math.abs(c.modelLag) * 1000).toBeLessThan(0.01);
    }
  });

  test('control: without the exact beat grid the padded loop drifts (the test can fail)', async ({
    page,
  }) => {
    const report = await run(page, 'autoMatchScenario', false);
    expect(Math.max(...report.pairErrorsMs)).toBeGreaterThan(20);
  });

  test('manual playing (scratch back, stop, nudges, jump): the game always knows where the beat is', async ({
    page,
  }) => {
    const report = await run(page, 'manualScenario');
    const period = report.targetIntervalMs / 1000;
    const checked = report.checkpoints.filter(
      (c) => c.audioSinceLeft !== null && c.audioSinceRight !== null,
    );
    expect(checked.length).toBeGreaterThan(25);
    for (const c of checked) {
      expect(circular(c.modelSinceLeft, c.audioSinceLeft!, period) * 1000).toBeLessThan(
        TOLERANCE_MS,
      );
      expect(circular(c.modelSinceRight, c.audioSinceRight!, period) * 1000).toBeLessThan(
        TOLERANCE_MS,
      );
      // the lag the game reports is the lag that is heard
      let heardLag = (c.audioSinceLeft! - c.audioSinceRight!) % period;
      if (heardLag > period / 2) heardLag -= period;
      if (heardLag <= -period / 2) heardLag += period;
      expect(circular(c.modelLag, heardLag, period) * 1000).toBeLessThan(TOLERANCE_MS);
    }
  });
});
