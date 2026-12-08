import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/llm/pretraining/mixed-precision-training/';

async function ready(w: Locator) {
  await w.scrollIntoViewIfNeeded();
  await w.locator('xpath=ancestor-or-self::astro-island[not(@ssr)]').first().waitFor();
}
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);

async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="fr-root"]');
  await ready(w);
  return w;
}

// Expected shares come from shares.py in the lesson scratch (same rules, independent of the TypeScript).
test.describe('P10.B5 float range widget', () => {
  test('fp16 without scaling at step 100, and at 2^16', async ({ page }) => {
    const errors = watchErrors(page);
    const w = await open(page);
    await t(w, 'fr-snap-0').click();
    await t(w, 'fr-none').click();
    await expect(t(w, 'fr-lost')).toHaveText('0.07%');
    await expect(t(w, 'fr-sub')).toHaveText('22%');
    await expect(t(w, 'fr-over')).toHaveText('0%');
    await t(w, 'fr-snap-1').click();
    await expect(t(w, 'fr-sub')).toHaveText('42%');
    await t(w, 'fr-default').click();
    await expect(w).toHaveAttribute('data-k', '16');
    await expect(t(w, 'fr-over')).toHaveText('0%');
    await expect(t(w, 'fr-note')).toContainText('first overflow appears at scale 2^21');
    expect(errors).toEqual([]);
  });

  test('overflow at 2^20 for step 0 and the verdict says the step is skipped', async ({ page }) => {
    const w = await open(page);
    await t(w, 'fr-snap-0').click();
    await t(w, 'fr-k').fill('20');
    await expect(t(w, 'fr-over')).not.toHaveText('0%');
    await expect(t(w, 'fr-verdict')).toContainText('skipped');
    await t(w, 'fr-k').fill('19');
    await expect(t(w, 'fr-over')).toHaveText('0%');
    await expect(t(w, 'fr-note')).toContainText('first overflow appears at scale 2^20');
  });

  test('formats: bf16 loses nothing, E4M3 loses most without scaling, E5M2 a few percent', async ({ page }) => {
    const w = await open(page);
    await t(w, 'fr-snap-0').click();
    await t(w, 'fr-none').click();
    await t(w, 'fr-fmt-bf16').click();
    await expect(t(w, 'fr-lost')).toHaveText('0%');
    await expect(t(w, 'fr-note')).toContainText('No overflow in bf16');
    await t(w, 'fr-fmt-e4m3').click();
    await expect(t(w, 'fr-lost')).toHaveText('85%');
    await t(w, 'fr-fmt-e5m2').click();
    await expect(t(w, 'fr-lost')).toHaveText('3.4%');
  });

  test('keyboard slider, Back and Next, and Play stops at the end', async ({ page }) => {
    const w = await open(page);
    await t(w, 'fr-none').click();
    await t(w, 'fr-k').focus();
    await page.keyboard.press('ArrowRight');
    await expect(w).toHaveAttribute('data-k', '1');
    await page.keyboard.press('End');
    await expect(w).toHaveAttribute('data-k', '24');
    await t(w, 'fr-back').click();
    await expect(w).toHaveAttribute('data-k', '23');
    await t(w, 'fr-next').click();
    await expect(w).toHaveAttribute('data-k', '24');
    await t(w, 'fr-none').click();
    await t(w, 'fr-play').click();
    await expect(w).toHaveAttribute('data-k', '24', { timeout: 25000 });
  });

  test('Lite Mode: Play jumps to the end', async ({ page }) => {
    await page.goto(URL);
    await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; });
    const w = page.locator('[data-testid="fr-root"]');
    await ready(w);
    await t(w, 'fr-none').click();
    await t(w, 'fr-play').click();
    await expect(w).toHaveAttribute('data-k', '24');
  });

  test('widget fits 360 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const w = await open(page);
    const box = await w.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(360);
    const over = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(over).toBe(false);
  });
});
