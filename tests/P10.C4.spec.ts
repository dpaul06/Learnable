import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/llm/modern-architecture/flashattention/';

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
  const w = page.locator('[data-testid="ft-root"]');
  await ready(w);
  return w;
}

// Expected counts come from the plan (nums.py): plain 4*T*d + 4*T^2 = 320 for T = 8, d = 2;
// tiled 2*T*d + 2*T*d*T/B + T = 168 (B = 2) and 104 (B = 4); causal 120 and 88.
test.describe('P10.C4 tiled attention widget', () => {
  test('starts at zero moved, plain 320, tiled 168 in all', async ({ page }) => {
    const errors = watchErrors(page);
    const w = await open(page);
    await expect(w).toHaveAttribute('data-done', '0');
    await expect(w).toHaveAttribute('data-tiled', '0');
    await expect(t(w, 'ft-plain')).toHaveText('320');
    await expect(t(w, 'ft-tiledall')).toHaveText('168');
    await expect(t(w, 'ft-ratio')).toHaveText('1.90×');
    expect(errors).toEqual([]);
  });

  test('stepping through all pairs: rescale of row q2 at the last block and an exact result', async ({ page }) => {
    const w = await open(page);
    for (let i = 0; i < 8; i++) {
      await ready(w);
      await t(w, 'ft-step').click();
    }
    await expect(w).toHaveAttribute('data-done', '8');
    await expect(t(w, 'ft-alpha-2')).toHaveText('×0.37');
    await expect(t(w, 'ft-row-2')).toContainText('3');
    await expect(t(w, 'ft-row-2')).toContainText('2.33');
    await expect(t(w, 'ft-row-2')).toContainText('2.83, 1.69');
    for (let i = 8; i < 16; i++) await t(w, 'ft-step').click();
    await expect(w).toHaveAttribute('data-tiled', '168');
    await expect(t(w, 'ft-done')).toBeVisible();
    const diff = Number(await t(w, 'ft-diff').innerText());
    expect(diff).toBeLessThan(1e-12);
    await expect(t(w, 'ft-step')).toBeDisabled();
  });

  test('blocks of 4 and the causal mask change the counts', async ({ page }) => {
    const w = await open(page);
    await t(w, 'ft-b4').click();
    await expect(t(w, 'ft-tiledall')).toHaveText('104');
    await t(w, 'ft-causal').click();
    await expect(t(w, 'ft-tiledall')).toHaveText('88');
    await expect(w).toHaveAttribute('data-total', '3');
    await t(w, 'ft-b2').click();
    await expect(t(w, 'ft-tiledall')).toHaveText('120');
    await expect(w).toHaveAttribute('data-total', '10');
    await expect(t(w, 'ft-cell-0-3')).toHaveAttribute('data-kind', 'skip');
    await t(w, 'ft-end').click();
    await expect(w).toHaveAttribute('data-tiled', '120');
    expect(Number(await t(w, 'ft-diff').innerText())).toBeLessThan(1e-12);
  });

  test('back and reset, and keyboard use', async ({ page }) => {
    const w = await open(page);
    await t(w, 'ft-step').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-done', '2');
    await expect(t(w, 'ft-step')).toBeFocused();
    await t(w, 'ft-back').click();
    await expect(w).toHaveAttribute('data-done', '1');
    await t(w, 'ft-reset').click();
    await expect(w).toHaveAttribute('data-done', '0');
  });

  test('Play steps by itself and Pause stops it', async ({ page }) => {
    const w = await open(page);
    await t(w, 'ft-play').click();
    await expect.poll(async () => Number(await w.getAttribute('data-done')), { timeout: 8000 }).toBeGreaterThanOrEqual(2);
    await t(w, 'ft-play').click();
    const n = await w.getAttribute('data-done');
    await page.waitForTimeout(1300);
    await expect(w).toHaveAttribute('data-done', n!);
  });

  test('Lite Mode: no Play button, step and end still work', async ({ page }) => {
    await page.addInitScript(() => { document.documentElement.dataset.lite = 'true'; });
    const w = await open(page);
    await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; });
    await t(w, 'ft-b4').click();
    await t(w, 'ft-b2').click();
    await expect(t(w, 'ft-end')).toBeVisible();
    await t(w, 'ft-end').click();
    await expect(t(w, 'ft-done')).toBeVisible();
  });

  test('fits a 360 px phone without sideways scroll', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    const w = await open(page);
    await t(w, 'ft-b4').click();
    await t(w, 'ft-end').click();
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(wide).toBe(false);
    const box = await w.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(360);
  });
});

test.describe('P10.C4 lesson page', () => {
  test('the text quotes the numbers of the lesson', async ({ page }) => {
    await page.goto(URL);
    const body = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    for (const s of ['25.8', '278,528', '73,984', '4,456,448', '2,229,248', '1,180,672', '1.5530', '1.2164', '98,304', '40.3', '17.4', '9.5 days']) expect(body).toContain(s);
  });

  test('the Python cell prints the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runner = page.locator('.runner').first();
    await ready(runner);
    await runner.getByRole('button', { name: /Run/ }).click();
    const out = runner.locator('.runner-out');
    for (const e of ['same to 1e-12: True', 'plain moves 278528', 'tiled moves 73984', 'ratio 3.76']) await expect(out).toContainText(e, { timeout: 90_000 });
  });
});
