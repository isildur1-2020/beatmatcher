import { expect, test } from '../fixtures.ts';
import { clearMatchups, createMatchup, ensureLoops, updateSettings } from '../helpers/api.ts';

test.beforeEach(async ({ admin: request }) => {
  const { slow, fast } = await ensureLoops(request);
  await clearMatchups(request);
  // Deck 1 = 126 BPM, deck 2 = 120 BPM, picked by the default "random" selection mode.
  await createMatchup(request, fast.id, slow.id);
  await updateSettings(request, { selectionMode: 'random', defaultKeymap: {} });
});

test('freestyle: curated matchup, BPM readouts, auto match and keyboard control', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByText(/\d+ loops ready/)).toBeVisible();
  await expect(page.getByText('1 curated matchups')).toBeVisible();

  await page.getByRole('button', { name: /freestyle/i }).click();
  await expect(page.getByTestId('deck1-title')).toHaveText('E2E Kick 126');
  await expect(page.getByTestId('deck2-title')).toHaveText('E2E Kick 120');

  const deck1 = page.getByRole('region', { name: 'Deck 1' });
  await expect(deck1.getByRole('button', { name: 'Start / Stop' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await page.getByRole('button', { name: /show bpms/i }).click();
  await expect(page.getByTestId('deck1-bpm')).toHaveText('126.0');
  await expect(page.getByTestId('deck2-bpm')).toHaveText('120.0');

  await page.getByRole('button', { name: /^all/i }).click();
  await expect(page.getByTestId('deck1-bpm')).toHaveText('122.7');
  await expect(page.getByTestId('deck2-bpm')).toHaveText('122.7');

  // Default key Q = deck 1 start/stop
  await page.keyboard.press('q');
  await expect(deck1.getByRole('button', { name: 'Start / Stop' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  // The active deck is deck 2: S lowers its BPM by one fine step (+2.25 % → +2.20 %)
  await expect(page.getByTestId('deck2-active')).toBeVisible();
  await page.keyboard.press('s');
  await expect(page.getByTestId('deck2-pitch')).toHaveAttribute('aria-valuenow', '2.2');
  // Space switches the active deck
  await page.keyboard.press('Space');
  await expect(page.getByTestId('deck1-active')).toBeVisible();

  // Esc = back to the menu
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: /sharpen your beatmatching/i })).toBeVisible();
});

test('training: analyse shows statistics and the beat ladder', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /training/i }).click();
  await expect(page.getByTestId('deck2-title')).toHaveText('E2E Kick 120');
  await expect(page.getByTestId('deck1-bpm')).toHaveText('---.-');
  await page.getByRole('button', { name: /analyse/i }).click();

  const results = page.getByRole('region', { name: 'Results' });
  await expect(results).toBeVisible();
  await expect(results.getByTestId('stat-bpmDiff')).toHaveText('6.0 bpm');
  await expect(results.getByTestId('stat-beatPeriod')).toHaveText('~10s');
  await expect(results.getByTestId('beat-ladder')).toBeVisible();

  await page.getByRole('button', { name: /^all/i }).click();
  await expect(results.getByTestId('stat-bpmDiff')).toHaveText('0.0 bpm');
  await page.getByRole('button', { name: /next beats/i }).click();
  await expect(results).toBeHidden();
});

test('keyboard mapping is customisable and persists across reloads', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /freestyle/i }).click();
  await expect(page.getByTestId('deck1-title')).toHaveText('E2E Kick 126');

  await page.getByRole('button', { name: 'Keyboard' }).click();
  const dialog = page.getByRole('dialog', { name: 'Keyboard controls' });
  await dialog.getByRole('button', { name: 'Change key for Power' }).first().click();
  await page.keyboard.press('m');
  await expect(dialog.getByRole('button', { name: 'Change key for Power' }).first()).toHaveText(
    'M',
  );
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();

  const power = page.getByRole('region', { name: 'Deck 1' }).getByRole('button', { name: 'Power' });
  await expect(power).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('m');
  await expect(power).toHaveAttribute('aria-pressed', 'false');

  await page.reload();
  await page.getByRole('button', { name: 'Keyboard' }).click();
  await expect(
    page
      .getByRole('dialog', { name: 'Keyboard controls' })
      .getByRole('button', { name: 'Change key for Power' })
      .first(),
  ).toHaveText('M');
});

test('the interface is available in English, Spanish and French', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Language').selectOption('es');
  await expect(page.getByRole('heading', { name: 'Afina tu beatmatching' })).toBeVisible();
  await page.getByLabel('Idioma').selectOption('fr');
  await expect(page.getByRole('heading', { name: 'Affûtez votre beatmatching' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
});
