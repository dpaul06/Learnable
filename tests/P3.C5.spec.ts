import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { mahalanobis2, knnDistance, isoScore } from '../src/widgets/ml/anomalyFns';

const URL = '/ml/unsupervised-learning/anomaly-detection/';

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
  const w = page.locator('[data-testid="ac-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const slider = (w: Locator) => w.locator('input[type="range"]');
/** Click a method button. The widget is taller than a phone screen, so centre the button first (the sticky header would cover it). */
async function pick(w: Locator, m: string) {
  const b = w.locator(`[data-testid="ac-${m}"]`);
  await b.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await b.click();
}

// Reference: NumPy (squared Mahalanobis distance, distance to the 5th nearest other point) and scikit-learn 1.8
// IsolationForest(n_estimators=50, max_samples=64, random_state=0), -score_samples, on the 200 data points.
type Ref = {
  points: Record<'maha' | 'knn' | 'iso', number[]>;
  grid: { pts: number[][]; maha: number[]; knn: number[]; iso: number[] };
  counts: Record<'maha' | 'knn' | 'iso', Record<string, { flagged: number; caught: number; normal: number }>>;
};
const REF = JSON.parse(readFileSync(`${process.cwd()}/tests/data/P3.C5-expected.json`, 'utf8')) as Ref;

test('P3.C5: widget scores of the 200 points match NumPy and scikit-learn', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  for (const m of ['maha', 'knn', 'iso'] as const) {
    await pick(w, m);
    const got = (await w.getAttribute('data-scores'))!.split(',').map(Number);
    expect(got.length).toBe(200);
    got.forEach((v, i) => expect(Math.abs(v - REF.points[m][i]), `${m} point ${i}`).toBeLessThan(1e-4));
  }
  expect(errors).toEqual([]);
});

test('P3.C5: the scoring functions match the references at 60 grid locations', () => {
  REF.grid.pts.forEach(([x, y], i) => {
    expect(Math.abs(mahalanobis2(x, y) - REF.grid.maha[i]), `maha ${i}`).toBeLessThan(1e-4);
    expect(Math.abs(knnDistance(x, y, false) - REF.grid.knn[i]), `knn ${i}`).toBeLessThan(1e-4);
    expect(Math.abs(isoScore(x, y) - REF.grid.iso[i]), `iso ${i}`).toBeLessThan(1e-4);
  });
});

test('P3.C5: flagged counts and caught anomalies match the reference at several contamination values', async ({ page }) => {
  const w = await open(page);
  for (const m of ['maha', 'knn', 'iso'] as const) {
    await pick(w, m);
    for (const [c, r] of Object.entries(REF.counts[m])) {
      await slider(w).fill(String(parseFloat(c) * 100));
      await expect(t(w, 'ac-n'), `${m} ${c}`).toHaveText(String(r.flagged));
      await expect(t(w, 'ac-caught'), `${m} ${c}`).toHaveText(String(r.caught));
      await expect(t(w, 'ac-normal'), `${m} ${c}`).toHaveText(String(r.normal));
    }
  }
});

test('P3.C5: the numbers the lesson quotes appear in the widget', async ({ page }) => {
  const w = await open(page);
  await slider(w).fill('4');
  await pick(w, 'maha');
  await expect(t(w, 'ac-caught')).toHaveText('5');
  await slider(w).fill('20');
  await expect(t(w, 'ac-caught')).toHaveText('5');
  await expect(t(w, 'ac-normal')).toHaveText('35');
  await pick(w, 'knn');
  await expect(t(w, 'ac-caught')).toHaveText('8');
  await expect(t(w, 'ac-normal')).toHaveText('32');
  await expect(t(w, 'ac-prec')).toHaveText('20%');
  await expect(t(w, 'ac-rec')).toHaveText('100%');
  await slider(w).fill('4');
  await expect(t(w, 'ac-caught')).toHaveText('6');
  await slider(w).fill('6');
  await expect(t(w, 'ac-caught')).toHaveText('7');
  await pick(w, 'iso');
  await slider(w).fill('2');
  await expect(t(w, 'ac-caught')).toHaveText('2');
  await slider(w).fill('0.5');
  await expect(t(w, 'ac-prec')).toHaveText('100%');
});

test('P3.C5: the slider works by keyboard and flagged points get a diamond', async ({ page }) => {
  const w = await open(page);
  const s = slider(w);
  await s.focus();
  await page.keyboard.press('Home');
  await expect(s).toHaveValue('0.5');
  await expect(t(w, 'ac-n')).toHaveText('1');
  await page.keyboard.press('ArrowRight');
  await expect(s).toHaveValue('1');
  await expect(t(w, 'ac-n')).toHaveText('2');
  await page.keyboard.press('End');
  await expect(s).toHaveValue('20');
  await expect(t(w, 'ac-n')).toHaveText('40');
  expect(await w.locator('svg polygon.flag').count()).toBe(40);
  await t(w, 'ac-knn').focus();
  await page.keyboard.press('Enter');
  await expect(t(w, 'ac-knn')).toHaveAttribute('aria-pressed', 'true');
});

test('P3.C5: the widget fits the screen and each update is quick', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  expect(await w.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  const ms = await page.evaluate(async () => {
    const root = document.querySelector('[data-testid="ac-root"]')!;
    const r = root.querySelector('input[type="range"]') as HTMLInputElement;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    const methods = ['ac-knn', 'ac-iso', 'ac-maha'];
    const t0 = performance.now();
    let n = 0;
    for (const m of methods) {
      (root.querySelector(`[data-testid="${m}"]`) as HTMLElement).click();
      await new Promise((res) => requestAnimationFrame(() => res(null)));
      n += 1;
      for (const c of ['1', '20', '7', '0.5']) {
        set.call(r, c);
        r.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise((res) => requestAnimationFrame(() => res(null)));
        n += 1;
      }
    }
    return (performance.now() - t0) / n;
  });
  expect(ms).toBeLessThan(300);
  expect(errors).toEqual([]);
});

test('P3.C5: the lesson page shows the key numbers', async ({ page }) => {
  await page.goto(URL);
  const main = page.locator('main');
  for (const s of ['2.21', '2.27', '12.67', '9.21', '0.75', '10.24', '96%', '93.1']) await expect(main).toContainText(s);
});

test('P3.C5 Python cells run in the browser', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  await expect(runners.nth(0).locator('.runner-out')).toContainText('z of 30: 2.21', { timeout: 90_000 });
  await ready(runners.nth(1));
  await runners.nth(1).getByRole('button', { name: /Run/ }).click();
  await expect(runners.nth(1).locator('.runner-out')).toContainText('c(7) = 3.02', { timeout: 120_000 });
  await ready(runners.nth(2));
  await runners.nth(2).getByRole('button', { name: /Run/ }).click();
  await expect(runners.nth(2).locator('.runner-out')).toContainText('scaled: A 0.31', { timeout: 90_000 });
});
