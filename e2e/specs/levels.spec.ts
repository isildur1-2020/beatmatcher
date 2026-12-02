import { expect, test } from '../fixtures.ts';
import { ensureLevelLoops } from '../helpers/api.ts';

test.beforeEach(async ({ admin: request }) => {
  await ensureLevelLoops(request);
});

test('level 1 played with the keyboard: read the BPM displays, press W / S, check → 3 stars', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByText(/loops ready/)).toBeVisible();
  await page.keyboard.press('l');
  await page.getByRole('button', { name: /level 1: match the tempo/i }).click();
  const briefing = page.getByRole('dialog', { name: /level 1/i });
  await expect(briefing).toContainText('W / S');
  await briefing.getByRole('button', { name: /start level/i }).click();

  await expect(page.getByRole('region', { name: 'Match the tempo' })).toBeVisible();
  await expect(page.getByTestId('deck2-bpm')).not.toHaveText('---.-');
  await page.waitForTimeout(600);
  const reference = Number(await page.getByTestId('deck1-bpm').textContent());
  const mine = Number(await page.getByTestId('deck2-bpm').textContent());
  // one fine step is 0.05 % of deck 2's original tempo, which is what its display showed at 0 %
  const steps = Math.round((reference - mine) / (mine * 0.0005));
  for (let i = 0; i < Math.abs(steps); i++) await page.keyboard.press(steps > 0 ? 'w' : 's');
  await expect(page.getByTestId('deck2-bpm')).toHaveText(reference.toFixed(1));

  await page.keyboard.press('h');
  const result = page.getByTestId('level-result');
  await expect(result).toContainText('Level passed!');
  await expect(result.getByRole('img', { name: '3/3 ★' })).toBeVisible();

  // the next level explains the new skill; its pitch is locked
  await result.getByRole('button', { name: /next level/i }).click();
  const next = page.getByRole('dialog', { name: /level 2 · align the beats/i });
  await expect(next).toContainText(/hold → to push deck 2/i);
  await next.getByRole('button', { name: /start level/i }).click();
  await expect(page.getByTestId('deck2-pitch')).toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('h');
  await expect(page.getByTestId('result-hints')).toContainText(/ms (late|early)/);

  // progress survives a reload
  await page.reload();
  await expect(page.getByText(/loops ready/)).toBeVisible();
  await page.keyboard.press('l');
  await expect(page.getByTestId('total-stars')).toHaveText('3 of 24 stars');
});
