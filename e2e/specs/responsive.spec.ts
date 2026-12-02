import type { Page } from '@playwright/test';
import { expect, test } from '../fixtures.ts';
import { clearMatchups, createMatchup, ensureLoops } from '../helpers/api.ts';

test.beforeEach(async ({ admin: request }) => {
  const { slow, fast } = await ensureLoops(request);
  await clearMatchups(request);
  await createMatchup(request, fast.id, slow.id);
});

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

const sizes = [
  { name: 'small phone portrait', width: 360, height: 740 },
  { name: 'phone landscape', width: 844, height: 390 },
  { name: 'tablet', width: 820, height: 1180 },
  { name: 'laptop', width: 1280, height: 720 },
];

for (const size of sizes) {
  test(`console fits without horizontal scroll — ${size.name}`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto('/');
    await page.getByRole('button', { name: /freestyle/i }).click();
    await expect(page.getByTestId('deck2-title')).toHaveText('E2E Kick 120');
    for (const deck of ['Deck 1', 'Deck 2', 'Mixer']) {
      await expect(page.getByRole('region', { name: deck })).toBeVisible();
    }
    await expectNoHorizontalOverflow(page);
  });
}

test('admin login screen fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/admin');
  await expect(page.getByLabel('Master key', { exact: true })).toBeVisible();
  await expectNoHorizontalOverflow(page);
});
