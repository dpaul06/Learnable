import { test, expect, type Page, type Locator } from '@playwright/test';
import { POS, NEG, RATIOS, counts, metrics, auc, aucByPairs, averagePrecision, rocPoints } from '../src/widgets/ml/thresholdMetricsFns';

const URL = '/ml/core-concepts/evaluation-metrics/';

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
  const w = page.locator('.tr-widget');
  await ready(w);
  return w;
}

/**
 * Reference values from scikit-learn 1.8.0 (confusion_matrix, precision_score, recall_score, f1_score, accuracy_score,
 * roc_auc_score, average_precision_score) on the widget's scores, with the 100 negative scores repeated r times.
 */
const REF = [
  { r: 1, t: 0, tp: 100, fn: 0, fp: 100, tn: 0, precision: 0.5, recall: 1.0, f1: 0.666667, acc: 0.5 },
  { r: 1, t: 0.3, tp: 98, fn: 2, fp: 33, tn: 67, precision: 0.748092, recall: 0.98, f1: 0.848485, acc: 0.825 },
  { r: 1, t: 0.5, tp: 90, fn: 10, fp: 10, tn: 90, precision: 0.9, recall: 0.9, f1: 0.9, acc: 0.9 },
  { r: 1, t: 0.71, tp: 65, fn: 35, fp: 1, tn: 99, precision: 0.984848, recall: 0.65, f1: 0.783133, acc: 0.82 },
  { r: 1, t: 0.97, tp: 1, fn: 99, fp: 0, tn: 100, precision: 1.0, recall: 0.01, f1: 0.019802, acc: 0.505 },
  { r: 1, t: 0.98, tp: 0, fn: 100, fp: 0, tn: 100, precision: null, recall: 0.0, f1: 0.0, acc: 0.5 },
  { r: 1, t: 1, tp: 0, fn: 100, fp: 0, tn: 100, precision: null, recall: 0.0, f1: 0.0, acc: 0.5 },
  { r: 4, t: 0, tp: 100, fn: 0, fp: 400, tn: 0, precision: 0.2, recall: 1.0, f1: 0.333333, acc: 0.2 },
  { r: 4, t: 0.3, tp: 98, fn: 2, fp: 132, tn: 268, precision: 0.426087, recall: 0.98, f1: 0.593939, acc: 0.732 },
  { r: 4, t: 0.5, tp: 90, fn: 10, fp: 40, tn: 360, precision: 0.692308, recall: 0.9, f1: 0.782609, acc: 0.9 },
  { r: 4, t: 0.71, tp: 65, fn: 35, fp: 4, tn: 396, precision: 0.942029, recall: 0.65, f1: 0.769231, acc: 0.922 },
  { r: 4, t: 0.97, tp: 1, fn: 99, fp: 0, tn: 400, precision: 1.0, recall: 0.01, f1: 0.019802, acc: 0.802 },
  { r: 4, t: 0.98, tp: 0, fn: 100, fp: 0, tn: 400, precision: null, recall: 0.0, f1: 0.0, acc: 0.8 },
  { r: 4, t: 1, tp: 0, fn: 100, fp: 0, tn: 400, precision: null, recall: 0.0, f1: 0.0, acc: 0.8 },
  { r: 9, t: 0, tp: 100, fn: 0, fp: 900, tn: 0, precision: 0.1, recall: 1.0, f1: 0.181818, acc: 0.1 },
  { r: 9, t: 0.3, tp: 98, fn: 2, fp: 297, tn: 603, precision: 0.248101, recall: 0.98, f1: 0.39596, acc: 0.701 },
  { r: 9, t: 0.5, tp: 90, fn: 10, fp: 90, tn: 810, precision: 0.5, recall: 0.9, f1: 0.642857, acc: 0.9 },
  { r: 9, t: 0.71, tp: 65, fn: 35, fp: 9, tn: 891, precision: 0.878378, recall: 0.65, f1: 0.747126, acc: 0.956 },
  { r: 9, t: 0.97, tp: 1, fn: 99, fp: 0, tn: 900, precision: 1.0, recall: 0.01, f1: 0.019802, acc: 0.901 },
  { r: 9, t: 0.98, tp: 0, fn: 100, fp: 0, tn: 900, precision: null, recall: 0.0, f1: 0.0, acc: 0.9 },
  { r: 9, t: 1, tp: 0, fn: 100, fp: 0, tn: 900, precision: null, recall: 0.0, f1: 0.0, acc: 0.9 },
  { r: 99, t: 0, tp: 100, fn: 0, fp: 9900, tn: 0, precision: 0.01, recall: 1.0, f1: 0.019802, acc: 0.01 },
  { r: 99, t: 0.3, tp: 98, fn: 2, fp: 3267, tn: 6633, precision: 0.029123, recall: 0.98, f1: 0.056566, acc: 0.6731 },
  { r: 99, t: 0.5, tp: 90, fn: 10, fp: 990, tn: 8910, precision: 0.083333, recall: 0.9, f1: 0.152542, acc: 0.9 },
  { r: 99, t: 0.71, tp: 65, fn: 35, fp: 99, tn: 9801, precision: 0.396341, recall: 0.65, f1: 0.492424, acc: 0.9866 },
  { r: 99, t: 0.97, tp: 1, fn: 99, fp: 0, tn: 9900, precision: 1.0, recall: 0.01, f1: 0.019802, acc: 0.9901 },
  { r: 99, t: 0.98, tp: 0, fn: 100, fp: 0, tn: 9900, precision: null, recall: 0.0, f1: 0.0, acc: 0.99 },
  { r: 99, t: 1, tp: 0, fn: 100, fp: 0, tn: 9900, precision: null, recall: 0.0, f1: 0.0, acc: 0.99 },
];
const REF_AUC = 0.9656;
const REF_AP: Record<number, number> = { 1: 0.966773, 4: 0.9018, 9: 0.83681, 99: 0.599595 };
// numpy sums of the two score lists (rounded to 3 decimals)
const SUM_POS = 74.477;
const SUM_NEG = 25.523;

test('P3.A9: the metric functions agree with scikit-learn on the widget scores', () => {
  expect(POS.length).toBe(100);
  expect(NEG.length).toBe(100);
  expect(POS.reduce((a, b) => a + b, 0)).toBeCloseTo(SUM_POS, 6);
  expect(NEG.reduce((a, b) => a + b, 0)).toBeCloseTo(SUM_NEG, 6);
  for (const row of REF) {
    const c = counts(row.t, row.r);
    expect([c.tp, c.fn, c.fp, c.tn], `counts at t=${row.t} r=${row.r}`).toEqual([row.tp, row.fn, row.fp, row.tn]);
    const m = metrics(c);
    if (row.precision === null) expect(m.precision).toBeNull();
    else expect(m.precision!).toBeCloseTo(row.precision, 5);
    expect(m.recall).toBeCloseTo(row.recall, 5);
    expect(m.f1!).toBeCloseTo(row.f1, 5);
    expect(m.accuracy).toBeCloseTo(row.acc, 5);
  }
  expect(auc()).toBeCloseTo(REF_AUC, 9);
  expect(aucByPairs()).toBeCloseTo(REF_AUC, 9);
  for (const r of RATIOS) expect(averagePrecision(r)).toBeCloseTo(REF_AP[r], 5);
  const pts = rocPoints();
  expect(pts[0]).toEqual({ fpr: 0, tpr: 0 });
  expect(pts[pts.length - 1]).toEqual({ fpr: 1, tpr: 1 });
});

test('P3.A9: the numbers the lesson quotes: threshold 0.5 gives recall 0.9, FPR 0.1 and precision 0.9, and 0.0833 at 1 percent positive', () => {
  const a = metrics(counts(0.5, 1));
  expect([a.recall, a.fpr, a.precision]).toEqual([0.9, 0.1, 0.9]);
  const b = metrics(counts(0.5, 99));
  expect(b.recall).toBe(0.9);
  expect(b.fpr).toBe(0.1);
  expect(b.precision!).toBeCloseTo(90 / 1080, 12);
  expect(b.accuracy).toBeCloseTo(0.9, 12);
  expect(b.baseline).toBeCloseTo(0.99, 12);
});

test('P3.A9: the widget starts at threshold 0.5 with the Bayes numbers and moves with the slider', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(w.getByTestId('tr-tp')).toHaveText('90');
  await expect(w.getByTestId('tr-fn')).toHaveText('10');
  await expect(w.getByTestId('tr-fp')).toHaveText('10');
  await expect(w.getByTestId('tr-tn')).toHaveText('90');
  await expect(w.getByTestId('tr-precision')).toHaveText('0.9');
  await expect(w.getByTestId('tr-recall')).toHaveText('0.9');
  await expect(w.getByTestId('tr-fpr')).toHaveText('0.1');
  await expect(w.getByTestId('tr-auc')).toContainText('0.966');
  const slider = w.getByRole('slider', { name: /Threshold/ });
  await slider.fill('0.3');
  await expect(w.getByTestId('tr-tp')).toHaveText('98');
  await expect(w.getByTestId('tr-fp')).toHaveText('33');
  await expect(w.getByTestId('tr-precision')).toHaveText('0.748');
  await expect(w.getByTestId('tr-f1')).toHaveText('0.848');
  await slider.fill('0.7');
  await expect(w.getByTestId('tr-tp')).toHaveText('67');
  await expect(w.getByTestId('tr-fp')).toHaveText('2');
  await expect(w.getByTestId('tr-recall')).toHaveText('0.67');
  expect(errors).toEqual([]);
});

test('P3.A9: the ratio control changes precision and the PR curve but not the ROC marker or the AUC', async ({ page }) => {
  const w = await open(page);
  const marker = w.getByTestId('tr-roc-marker');
  const before = [await marker.getAttribute('cx'), await marker.getAttribute('cy')];
  await w.getByTestId('tr-ratio-99').check({ force: true });
  await expect(w.getByTestId('tr-tp')).toHaveText('90');
  await expect(w.getByTestId('tr-fp')).toHaveText('990');
  await expect(w.getByTestId('tr-tn')).toHaveText('8910');
  await expect(w.getByTestId('tr-precision')).toHaveText('0.083');
  await expect(w.getByTestId('tr-recall')).toHaveText('0.9');
  await expect(w.getByTestId('tr-baseline')).toHaveText('0.99');
  await expect(w.getByTestId('tr-accuracy')).toHaveText('0.9');
  expect([await marker.getAttribute('cx'), await marker.getAttribute('cy')]).toEqual(before);
  await expect(w.getByTestId('tr-auc')).toContainText('0.966');
  await w.getByTestId('tr-tab-pr').click();
  await expect(w.getByTestId('tr-ap')).toContainText('0.6');
  await expect(w.getByTestId('tr-ap')).toContainText('0.01');
  await w.getByTestId('tr-ratio-1').check({ force: true });
  await expect(w.getByTestId('tr-ap')).toContainText('0.967');
});

test('P3.A9: with nothing flagged, precision reads undefined, the PR marker is hidden, and no NaN or infinity is shown', async ({ page }) => {
  const w = await open(page);
  const slider = w.getByRole('slider', { name: /Threshold/ });
  await slider.fill('1');
  await expect(w.getByTestId('tr-precision')).toHaveText('undefined');
  await expect(w.getByTestId('tr-tp')).toHaveText('0');
  await w.getByTestId('tr-tab-pr').click();
  await expect(w.getByTestId('tr-pr-marker')).toHaveCount(0);
  await expect(w.getByTestId('tr-ap')).toContainText('precision is undefined');
  for (const tab of ['tr-tab-roc', 'tr-tab-pr']) {
    await w.getByTestId(tab).click();
    const text = await w.innerText();
    expect(text).not.toMatch(/NaN|Infinity|∞/);
  }
  await slider.fill('0');
  await expect(w.getByTestId('tr-fn')).toHaveText('0');
  await expect(w.getByTestId('tr-recall')).toHaveText('1');
});

test('P3.A9: keyboard: the slider moves by 0.01 per arrow key, the tabs switch with arrows, the ratio radios with arrows', async ({ page }) => {
  const w = await open(page);
  const slider = w.getByRole('slider', { name: /Threshold/ });
  await slider.focus();
  await page.keyboard.press('ArrowRight');
  await expect(slider).toHaveValue('0.51');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(slider).toHaveValue('0.49');
  await page.keyboard.press('End');
  await expect(slider).toHaveValue('1');
  const roc = w.getByTestId('tr-tab-roc');
  await roc.focus();
  await page.keyboard.press('ArrowRight');
  await expect(w.getByTestId('tr-tab-pr')).toHaveAttribute('aria-selected', 'true');
  await expect(w.getByTestId('tr-tab-pr')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(roc).toHaveAttribute('aria-selected', 'true');
  await w.getByTestId('tr-ratio-1').focus();
  await page.keyboard.press('ArrowRight');
  await expect(w.getByTestId('tr-fp')).not.toHaveText('10');
});

test('P3.A9: layout: fits the width, controls are at least 44 px tall, axis labels do not overlap', async ({ page }) => {
  const w = await open(page);
  const vw = page.viewportSize()!.width;
  expect((await w.boundingBox())!.width).toBeLessThanOrEqual(vw);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vw);
  for (const id of ['tr-ratio-1', 'tr-ratio-4', 'tr-ratio-9', 'tr-ratio-99']) {
    const b = (await w.getByTestId(id).locator('xpath=following-sibling::span').boundingBox())!;
    expect(b.height, id).toBeGreaterThanOrEqual(44);
    expect(b.x + b.width, id).toBeLessThanOrEqual(vw);
  }
  for (const id of ['tr-tab-roc', 'tr-tab-pr']) expect((await w.getByTestId(id).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  // The matrix and the metric list stay inside the widget.
  const wb = (await w.boundingBox())!;
  for (const id of ['tr-cm', 'tr-metrics']) {
    const b = (await w.getByTestId(id).boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(wb.x - 1);
    expect(b.x + b.width).toBeLessThanOrEqual(wb.x + wb.width + 1);
  }
  // Tick labels of each plot never overlap each other, in both tabs and at the extreme ratio.
  await w.getByTestId('tr-ratio-99').check({ force: true });
  for (const tab of ['tr-tab-roc', 'tr-tab-pr']) {
    await w.getByTestId(tab).click();
    for (const svg of await w.locator('svg').all()) {
      const texts = await svg.locator('text').all();
      const boxes: { x: number; y: number; width: number; height: number }[] = [];
      for (const t of texts) { const b = await t.boundingBox(); if (b) boxes.push(b); }
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        const overlap = a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5;
        expect(overlap, `tick labels overlap in ${tab}`).toBe(false);
      }
    }
  }
});

test('P3.A9: the code cells print the numbers the lesson quotes', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto(URL);
  const runners = page.locator('.runner');
  expect(await runners.count()).toBe(4);
  const run = async (i: number) => {
    const r = runners.nth(i);
    await r.scrollIntoViewIfNeeded();
    await r.locator('xpath=ancestor-or-self::astro-island[not(@ssr)]').first().waitFor();
    await r.getByRole('button', { name: /Run/ }).click();
    await expect(r.getByRole('button', { name: /Run/ })).toBeEnabled({ timeout: 240_000 });
    return r.locator('.runner-out').innerText();
  };
  const o1 = await run(0);
  for (const s of ['accuracy    0.920', 'all ham     0.900', 'precision   0.583', 'recall      0.700', 'specificity 0.944', 'FPR         0.056', 'F1          0.636', 'F2          0.673', 'F0.5        0.603', 'mean 0.525, harmonic (F1) 0.095']) expect(o1).toContain(s);
  const o2 = await run(1);
  expect(o2).toContain('AUC trapezoid 0.65625, pairs 0.65625');
  expect(o2).toContain('AP 0.6083');
  expect(o2).toContain('AUC pairs 0.8536, trapezoid 0.8536');
  expect(o2).toContain('after exp(s):  0.8536');
  expect(o2).toContain('10x negatives: AUC 0.8536');
  expect(o2).toContain('AP: 0.867 (positive rate 0.500)  ->  0.570 (positive rate 0.091)');
  const o3 = await run(2);
  expect(o3).toContain('macro    F1 0.885');
  expect(o3).toContain('weighted F1 0.885');
  expect(o3).toContain('micro (= accuracy) 0.887');
  expect(o3).toContain('macro    F1 0.657');
  expect(o3).toContain('weighted F1 0.860');
  expect(o3).toContain('micro (= accuracy) 0.850');
  const o4 = await run(3);
  expect(o4).toContain('MAE 0.667  MSE 0.500  RMSE 0.707');
  expect(o4).toContain('R2 0.893');
  expect(o4).toContain('R2, predicting the mean: 0.000');
  expect(o4).toContain('R2, predicting 5: -0.214');
});
