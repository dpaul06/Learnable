import { test, expect, type Page, type Locator } from '@playwright/test';
import { SCALES, NSHOW, NMEAS, measure, measureAll, realDiversity, realDiversityAll, samplePixels } from '../src/widgets/generative/guidanceFns';

const URL = '/generative/conditioning-and-classifier-free-guidance/';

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

test('P8.10: the shipped measurements are the numbers quoted in the lesson', () => {
  expect(SCALES).toEqual([0, 1, 2, 3, 5, 8]);
  expect(NSHOW).toBe(12);
  expect(NMEAS).toBe(200);
  const all = SCALES.map((_, i) => measureAll(i));
  expect(all[0].agree).toBeCloseTo(0.099, 3);
  expect(all[1].agree).toBeCloseTo(0.984, 3);
  expect(all[2].agree).toBeGreaterThan(0.995);
  const div = all.map((a) => a.div);
  expect(div[0]).toBeCloseTo(0.57, 2);
  expect(div[1]).toBeCloseTo(0.441, 3);
  expect(div[3]).toBeCloseTo(0.398, 3);
  expect(div[5]).toBeCloseTo(0.387, 3);
  expect(realDiversityAll).toBeCloseTo(0.563, 3);
  // digit 8 gets more diverse again at s = 8, digit 3 keeps falling
  expect(measure(8, 5).div).toBeGreaterThan(measure(8, 1).div);
  expect(measure(3, 5).div).toBeCloseTo(0.297, 3);
  expect(measure(3, 1).div).toBeCloseTo(0.425, 3);
  expect(realDiversity(3)).toBeGreaterThan(0.5);
  // pixels are bytes and every (digit, scale, sample) has 64 of them
  for (const [c, si, k] of [[0, 0, 0], [9, 5, 11], [3, 1, 5]]) {
    const p = samplePixels(c, si, k);
    expect(p).toHaveLength(64);
    expect(Math.max(...p)).toBeLessThanOrEqual(255);
    expect(Math.min(...p)).toBeGreaterThanOrEqual(0);
  }
});

test('P8.10: the guidance grid (digit buttons, slider, readouts, table)', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="gg-root"]');
  await ready(w);
  await expect(w).toHaveAttribute('data-class', '3');
  await expect(w).toHaveAttribute('data-si', '1');
  await expect(t(w, 'gg-s-out')).toHaveText('s = 1');
  await expect(t(w, 'gg-grid').locator('.cell')).toHaveCount(12);
  await expect(t(w, 'gg-agree')).toHaveText(`${Math.round(measure(3, 1).agree * 100)}%`);
  await expect(t(w, 'gg-div')).toHaveText(measure(3, 1).div.toFixed(2));

  const sum1 = await w.getAttribute('data-sum');
  const slider = t(w, 'gg-s');
  await slider.fill('5');
  await expect(t(w, 'gg-s-out')).toHaveText('s = 8');
  await expect(t(w, 'gg-div')).toHaveText(measure(3, 5).div.toFixed(2));
  expect(await w.getAttribute('data-sum')).not.toBe(sum1);
  await slider.fill('0');
  await expect(t(w, 'gg-what')).toContainText('label is ignored');
  await expect(t(w, 'gg-agree')).toHaveText(`${Math.round(measure(3, 0).agree * 100)}%`);

  // the table marks the current row
  await expect(t(w, 'gg-table').locator('tr[aria-current="true"] th')).toHaveText('0');

  // digit buttons
  await t(w, 'gg-class-8').click();
  await expect(w).toHaveAttribute('data-class', '8');
  await expect(t(w, 'gg-class-8')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'gg-class-3')).toHaveAttribute('aria-pressed', 'false');
  await expect(t(w, 'gg-readout')).toContainText('“8”');

  // keyboard on the slider
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await expect(t(w, 'gg-s-out')).toHaveText('s = 1');
  await page.keyboard.press('ArrowRight');
  await expect(t(w, 'gg-s-out')).toHaveText('s = 2');
  // the same noise gives different pictures at different scales but the same count
  await expect(t(w, 'gg-grid').locator('.cell')).toHaveCount(12);
  expect(errors).toEqual([]);
});

test('P8.10: the widget fits a phone and has no horizontal overflow', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('[data-testid="gg-root"]');
  await ready(w);
  const over = await w.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
  const labels = await t(w, 'gg-readout').evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(labels).toBeLessThanOrEqual(0);
});

test('P8.10: the two NumPy cells and the code tab are on the page', async ({ page }) => {
  await page.goto(URL);
  await expect(page.getByText('Guided sampling with exact scores')).toBeVisible();
  await expect(page.getByText('Bayes\' rule on scores, checked numerically')).toBeVisible();
  await expect(page.locator('pre', { hasText: 'right side' }).first()).toContainText('0.841');
});
