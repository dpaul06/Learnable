import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/ml/classic-algorithms/boosting/';
type Row = { m: number; train: number; val: number; probe: number[] };
type Case = { nu: number; depth: number; best: number; bestVal: number; rows: Row[] };
// Made by NumPy (tests/data/P3.B5-expected.json): the same data, the same greedy least-squares trees, gradient boosting from the mean.
const EXPECTED: { cases: Case[]; probe: number[] } = JSON.parse(readFileSync('tests/data/P3.B5-expected.json', 'utf8'));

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
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.boost');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const range = (w: Locator, i: number) => w.locator('input[type="range"]').nth(i);   // 0 round, 1 learning rate
const num = async (l: Locator) => parseFloat((await l.innerText()).replace('−', '-'));
const probe = async (w: Locator) => JSON.parse((await w.getAttribute('data-pred'))!) as number[];

test.describe('P3.B5 Boosting', () => {
  test('P3.B5 the lesson page loads with its sections, quiz and no sideways overflow', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL, { waitUntil: 'networkidle' });
    await expect(page.locator('h1')).toContainText('Boosting');
    for (const h of ['The idea, and how it differs from a forest', 'AdaBoost by hand', 'Gradient boosting: fit the residuals',
      'See it: each new tree fixing the residuals', 'The knobs, and overfitting', 'Boosting in practice', 'Common misunderstandings', 'Exercises']) {
      await expect(page.getByRole('heading', { name: h, exact: true })).toBeVisible();
    }
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
    expect(await page.locator('.quiz, [data-quiz]').count()).toBeGreaterThanOrEqual(1);
    expect(errors).toEqual([]);
  });

  test('P3.B5 the numbers the text quotes are on the page', async ({ page }) => {
    await page.goto(URL, { waitUntil: 'networkidle' });
    const body = (await page.locator('main').innerText()).replace(/−/g, '-');
    for (const w of ['1.0986', '0.8047', '0.6931', '0.0556', '0.1875', '9.667', '2.917', '1.229', '0.770', '0.295', '0.414', '0.0001',
      'XGBoost', 'LightGBM', 'CatBoost', 'HistGradientBoostingClassifier', 'trees used: 76', 'P3.B4', 'P1.F3', 'P3.A6', 'P3.A4']) {
      expect(body).toContain(w);
    }
  });

  test('P3.B5 widget: the ensemble, training and validation MSE match the NumPy reference', async ({ page }) => {
    const errors = watchErrors(page);
    const w = await open(page);
    for (const c of EXPECTED.cases) {
      await range(w, 1).fill(String(c.nu));
      await t(w, `bst-depth-${c.depth}`).click();
      await expect(t(w, 'bst-bestround')).toHaveText(String(c.best));
      expect(await num(t(w, 'bst-bestval'))).toBeCloseTo(c.bestVal, 3);
      for (const r of c.rows) {
        await range(w, 0).fill(String(r.m));
        await expect(t(w, 'bst-m')).toHaveText(String(r.m));
        expect(await num(t(w, 'bst-train'))).toBeCloseTo(r.train, 3);
        expect(await num(t(w, 'bst-val'))).toBeCloseTo(r.val, 3);
        const got = await probe(w);
        r.probe.forEach((v, i) => expect(Math.abs(got[i] - v)).toBeLessThan(2e-6));
      }
    }
    expect(errors).toEqual([]);
  });

  test('P3.B5 widget: the numbers of the lesson (default settings, ν table)', async ({ page }) => {
    const w = await open(page);
    expect(await num(t(w, 'bst-train'))).toBeCloseTo(0.568, 3);
    expect(await num(t(w, 'bst-val'))).toBeCloseTo(0.919, 3);
    await t(w, 'bst-best').click();
    await expect(t(w, 'bst-m')).toHaveText('11');
    expect(await num(t(w, 'bst-val'))).toBeCloseTo(0.295, 3);
    await expect(t(w, 'bst-status')).toContainText('lowest validation MSE');
    await range(w, 0).fill('100');
    await expect(t(w, 'bst-train')).toHaveText('0.0001');
    expect(await num(t(w, 'bst-val'))).toBeCloseTo(0.414, 3);
    await expect(t(w, 'bst-status')).toContainText('fitting noise');
    for (const [nu, best, bestVal, at100] of [[1, 5, 0.303, 0.420], [0.3, 11, 0.295, 0.414], [0.1, 46, 0.300, 0.347]]) {
      await range(w, 1).fill(String(nu));
      await expect(t(w, 'bst-bestround')).toHaveText(String(best));
      expect(await num(t(w, 'bst-bestval'))).toBeCloseTo(bestVal, 3);
      expect(await num(t(w, 'bst-val'))).toBeCloseTo(at100, 3);
    }
    // depth 1, nu = 0.05: the lowest validation error is at the last round (exercise 5)
    await t(w, 'bst-depth-1').click();
    await range(w, 1).fill('0.05');
    await expect(t(w, 'bst-bestround')).toHaveText('100');
    expect(await num(t(w, 'bst-bestval'))).toBeCloseTo(0.355, 3);
  });

  test('P3.B5 widget: step, reset and the round slider move the same state', async ({ page }) => {
    const w = await open(page);
    await expect(t(w, 'bst-reset')).toBeDisabled();
    await t(w, 'bst-step').click();
    await expect(t(w, 'bst-m')).toHaveText('1');
    expect(await num(t(w, 'bst-train'))).toBeCloseTo(0.3887, 3);
    await t(w, 'bst-step').click();
    await expect(t(w, 'bst-m')).toHaveText('2');
    expect(await num(t(w, 'bst-train'))).toBeCloseTo(0.2896, 3);
    await expect(range(w, 0)).toHaveValue('2');
    await t(w, 'bst-reset').click();
    await expect(t(w, 'bst-m')).toHaveText('0');
    await range(w, 0).fill('100');
    await expect(t(w, 'bst-step')).toContainText('Back to round 0');
    await t(w, 'bst-step').click();
    await expect(t(w, 'bst-m')).toHaveText('0');
  });

  test('P3.B5 widget: Play adds trees until paused', async ({ page }) => {
    const w = await open(page);
    await t(w, 'bst-play').click();
    await expect(w).toHaveAttribute('data-playing', 'true');
    await expect.poll(async () => +(await t(w, 'bst-m').innerText())).toBeGreaterThanOrEqual(2);
    await t(w, 'bst-play').click();
    await expect(w).toHaveAttribute('data-playing', 'false');
    const m1 = await t(w, 'bst-m').innerText();
    await page.waitForTimeout(1100);
    expect(await t(w, 'bst-m').innerText()).toBe(m1);
  });

  test('P3.B5 widget: no NaN or infinity, the next tree and validation points can be hidden', async ({ page }) => {
    const w = await open(page);
    for (const m of [0, 1, 40, 100]) {
      await range(w, 0).fill(String(m));
      expect(await w.innerText()).not.toMatch(/NaN|Infinity|∞/);
    }
    await range(w, 0).fill('100');
    await expect(t(w, 'bst-tree')).toHaveCount(0);
    await range(w, 0).fill('3');
    await expect(t(w, 'bst-tree')).toHaveCount(1);
    expect(await w.locator('.plot rect.val').count()).toBe(30);
    await t(w, 'bst-showval').uncheck();
    expect(await w.locator('.plot rect.val').count()).toBe(0);
  });

  test('P3.B5 widget: Lite Mode has no Play button and everything else still works', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
    const w = await open(page);
    await expect(w).toHaveAttribute('data-lite', 'true');
    await expect(t(w, 'bst-play')).toHaveCount(0);
    await expect(t(w, 'bst-lite-note')).toBeVisible();
    await t(w, 'bst-best').click();
    await expect(t(w, 'bst-m')).toHaveText('11');
    await t(w, 'bst-step').click();
    await expect(t(w, 'bst-m')).toHaveText('12');
  });

  test('P3.B5 widget: keyboard operation of the buttons and sliders', async ({ page }) => {
    const w = await open(page);
    await range(w, 0).focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(t(w, 'bst-m')).toHaveText('2');
    await t(w, 'bst-depth-3').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-tree-depth', '3');
    await t(w, 'bst-step').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'bst-m')).toHaveText('3');
  });
});
