import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/math/numerical-computing/randomness-seeds-and-reproducibility/';

/** Scroll a widget into view and wait until its JavaScript has loaded (Astro removes `ssr` from the island). */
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

async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('.seedreplay');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);

test('P1.G3: with seed 42 every run repeats the first, and the rows are tagged', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(t(w, 'sr-status')).toContainText('No runs yet');
  await t(w, 'sr-run').click();
  await expect(t(w, 'sr-nums').first()).toHaveText('0.601 0.448 0.852 0.670 0.175');
  await expect(t(w, 'sr-order').first()).toHaveText('EAFCBD');
  await t(w, 'sr-run').click();
  await t(w, 'sr-run').click();
  await expect(t(w, 'sr-row')).toHaveCount(3);
  await expect(t(w, 'sr-nums').nth(2)).toHaveText('0.601 0.448 0.852 0.670 0.175');
  await expect(t(w, 'sr-twin')).toHaveCount(2);
  await expect(t(w, 'sr-twin').first()).toHaveText('same as run 1');
  await expect(t(w, 'sr-status')).toContainText('2 of them repeat an earlier run exactly');
  expect(errors).toEqual([]);
});

test('P1.G3: seed 7 gives different numbers, and a changed seed is not tagged as a repeat', async ({ page }) => {
  const w = await open(page);
  await t(w, 'sr-run').click();
  await t(w, 'sr-seed').fill('7');
  await t(w, 'sr-run').click();
  await expect(t(w, 'sr-nums').nth(1)).toHaveText('0.012 0.062 0.977 0.699 0.521');
  await expect(t(w, 'sr-order').nth(1)).toHaveText('DEBAFC');
  await expect(t(w, 'sr-twin')).toHaveCount(0);
});

test('P1.G3: one extra draw shifts the stream by one place', async ({ page }) => {
  const w = await open(page);
  await t(w, 'sr-extra').check();
  await t(w, 'sr-run').click();
  await expect(t(w, 'sr-nums').first()).toHaveText('0.448 0.852 0.670 0.175 0.527');
  await expect(t(w, 'sr-order').first()).toHaveText('CAFEDB');
});

test('P1.G3: without a seed the runs differ', async ({ page }) => {
  const w = await open(page);
  await t(w, 'sr-unseeded').click();
  await expect(t(w, 'sr-seed')).toBeDisabled();
  for (let i = 0; i < 3; i++) await t(w, 'sr-run').click();
  await expect(t(w, 'sr-row')).toHaveCount(3);
  await expect(t(w, 'sr-twin')).toHaveCount(0);
  await expect(t(w, 'sr-row').first()).toContainText('no seed set');
});

test('P1.G3: a bad seed is refused with a message, and Clear empties the list (keyboard)', async ({ page }) => {
  const w = await open(page);
  await t(w, 'sr-seed').fill('-3');
  await expect(t(w, 'sr-warn')).toBeVisible();
  await expect(t(w, 'sr-warn')).toHaveAttribute('role', 'alert');
  await expect(t(w, 'sr-status')).toContainText('whole number from 0 to 99999');
  await t(w, 'sr-run').focus();
  await page.keyboard.press('Enter');
  await expect(t(w, 'sr-row')).toHaveCount(0);
  await t(w, 'sr-seed').fill('5');
  await t(w, 'sr-run').focus();
  await page.keyboard.press('Enter');
  await expect(t(w, 'sr-row')).toHaveCount(1);
  await t(w, 'sr-clear').click();
  await expect(t(w, 'sr-row')).toHaveCount(0);
});

test('P1.G3: only the last eight runs are kept', async ({ page }) => {
  const w = await open(page);
  for (let i = 0; i < 10; i++) await t(w, 'sr-run').click();
  await expect(t(w, 'sr-row')).toHaveCount(8);
});

test('P1.G3: the lesson page has no horizontal overflow and keeps its widget and four code cells', async ({ page }) => {
  await page.goto(URL);
  await expect(page.locator('.runner')).toHaveCount(4);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
});
