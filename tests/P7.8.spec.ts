import { test, expect, type Page, type Locator } from '@playwright/test';
import { sequence, scores, allowedMatrix, maskedWeights, rowSum, blockedCount, T } from '../src/widgets/transformers/maskingFns';

const URL = '/transformers/masking/';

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
  const w = page.locator('[data-testid="ms-root"]');
  await ready(w);
  return w;
}

test('P7.8: the numbers of the widget functions and of the lesson', () => {
  const right = sequence('right');
  const U = scores(right);
  // no mask: every row adds to 1 and every weight is positive
  const none = maskedWeights(U, allowedMatrix(right, false, false));
  none.A.forEach((r) => { expect(rowSum(r)).toBeCloseTo(1, 12); r.forEach((v) => expect(v).toBeGreaterThan(0)); });
  // causal: lower triangle, rows add to 1, row 1 is (1, 0, ...), 36 allowed of 64
  const al = allowedMatrix(right, true, false);
  expect(blockedCount(al)).toBe(28);
  const c = maskedWeights(U, al);
  expect(c.A[0][0]).toBeCloseTo(1, 12);
  c.A.forEach((r, i) => { expect(rowSum(r)).toBeCloseTo(1, 12); r.forEach((v, j) => { if (j > i) expect(v).toBe(0); }); });
  // padding only: pad columns are 0, rows add to 1 over the six real tokens
  const p = maskedWeights(U, allowedMatrix(right, false, true));
  p.A.forEach((r) => { expect(rowSum(r)).toBeCloseTo(1, 12); expect(r[6]).toBe(0); expect(r[7]).toBe(0); });
  // right padding: the causal mask alone gives the same real rows as both masks
  const both = maskedWeights(U, allowedMatrix(right, true, true));
  for (let i = 0; i < 6; i++) both.A[i].forEach((v, j) => expect(v).toBeCloseTo(c.A[i][j], 12));
  expect(both.none.some(Boolean)).toBe(false);
  // left padding with both masks: the two pad rows have no allowed key
  const left = sequence('left');
  const lb = maskedWeights(scores(left), allowedMatrix(left, true, true));
  expect(lb.none).toEqual([true, true, false, false, false, false, false, false]);
  lb.A[0].forEach((v) => expect(v).toBe(0));
  // zeroing after the softmax and renormalising equals masking before
  const A0 = none.A[4];
  const z = A0.map((v, j) => (j <= 4 ? v : 0));
  const s = rowSum(z);
  z.forEach((v, j) => expect(v / s).toBeCloseTo(c.A[4][j], 12));
  expect(T).toBe(8);
});

test('P7.8: widget toggles, pad side, views and the query row, by mouse and keyboard', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(w).toHaveAttribute('data-blocked', '0');
  await expect(w.locator('[data-testid^="ms-cell-"]')).toHaveCount(64);
  // nothing blocked: the query "mat" (row 6) puts weight on later and pad tokens
  await t(w, 'ms-q-5').click();
  await expect(t(w, 'ms-status')).toContainText('can read 8 of 8 tokens');
  await t(w, 'ms-causal').click();
  await expect(t(w, 'ms-causal')).toHaveAttribute('aria-pressed', 'true');
  await expect(w).toHaveAttribute('data-blocked', '28');
  await t(w, 'ms-q-1').click();
  await expect(t(w, 'ms-status')).toContainText('can read 2 of 8 tokens');
  await expect(t(w, 'ms-status')).toContainText('Weight on later tokens: 0.00');
  await expect(t(w, 'ms-cell-0-0')).toHaveAttribute('data-w', '1.0000');
  await expect(t(w, 'ms-cell-0-3')).toHaveAttribute('data-blocked', 'true');
  await expect(t(w, 'ms-bar-4')).toContainText('blocked');
  // the padding mask alone
  await t(w, 'ms-causal').click();
  await t(w, 'ms-padding').click();
  await expect(w).toHaveAttribute('data-blocked', '16');
  await expect(t(w, 'ms-status')).toContainText('Weight on pad tokens: 0.00');
  // scores view shows minus infinity in blocked cells
  await t(w, 'ms-view-scores').click();
  await expect(w).toHaveAttribute('data-view', 'scores');
  await expect(w.locator('.ms-inf').first()).toHaveText('−∞');
  await t(w, 'ms-view-weights').click();
  // left padding with both masks: the pad rows have no allowed key
  await t(w, 'ms-causal').click();
  await t(w, 'ms-side-left').click();
  await t(w, 'ms-q-0').click();
  await expect(t(w, 'ms-status')).toContainText('has no allowed key');
  await expect(w.locator('.ms-sum', { hasText: 'none' })).toHaveCount(2);
  await t(w, 'ms-q-2').click();
  await expect(t(w, 'ms-status')).toContainText('can read 1 of 8 tokens');
  // keyboard: arrows, Home and End move the row and keep the focus on a query button
  await t(w, 'ms-q-3').focus();
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-row', '4');
  await expect(t(w, 'ms-q-4')).toBeFocused();
  await page.keyboard.press('End');
  await expect(w).toHaveAttribute('data-row', '7');
  await page.keyboard.press('Home');
  await expect(w).toHaveAttribute('data-row', '0');
  await expect(t(w, 'ms-q-0')).toBeFocused();
  expect(errors).toEqual([]);
});

test('P7.8: every row that has an allowed key adds up to 1 on the page', async ({ page }) => {
  const w = await open(page);
  for (const [c, p, side] of [[false, false, 'ms-side-right'], [true, false, 'ms-side-right'], [true, true, 'ms-side-left'], [false, true, 'ms-side-left']] as const) {
    await t(w, side).click();
    if ((await t(w, 'ms-causal').getAttribute('aria-pressed')) !== String(c)) await t(w, 'ms-causal').click();
    if ((await t(w, 'ms-padding').getAttribute('aria-pressed')) !== String(p)) await t(w, 'ms-padding').click();
    for (let i = 0; i < 8; i++) {
      const ws = await Promise.all(Array.from({ length: 8 }, (_, j) => t(w, `ms-cell-${i}-${j}`).getAttribute('data-w')));
      const sum = ws.reduce((s, v) => s + Number(v), 0);
      expect(sum === 0 || Math.abs(sum - 1) < 2e-3).toBe(true);
    }
  }
});

test('P7.8: widget fits 360 px, shows no NaN, dark mode, Lite Mode, update time', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(360);
  await t(w, 'ms-causal').click();
  await t(w, 'ms-padding').click();
  await t(w, 'ms-side-left').click();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity|undefined/);
  // numbers stay inside their cells: no number wider than a cell, no two numbers overlap
  await t(w, 'ms-padding').click();
  const nums = w.locator('.ms-num');
  const n = await nums.count();
  const cellW = (await t(w, 'ms-cell-1-1').boundingBox())!.width;
  const boxes: { x: number; y: number; width: number; height: number }[] = [];
  for (let i = 0; i < n; i++) boxes.push((await nums.nth(i).boundingBox())!);
  boxes.forEach((b) => expect(b.width).toBeLessThanOrEqual(cellW + 0.5));
  for (let i = 1; i < boxes.length; i++) {
    const a = boxes[i - 1];
    const b = boxes[i];
    if (Math.abs(a.y - b.y) < 1) expect(b.x).toBeGreaterThanOrEqual(a.x + a.width - 0.5);
  }
  // the column labels, row labels and the sum column do not overlap the grid
  const grid = (await t(w, 'ms-cell-0-0').boundingBox())!;
  const rowLabel = (await w.locator('.ms-row').first().boundingBox())!;
  expect(rowLabel.x + rowLabel.width).toBeLessThanOrEqual(grid.x + 0.5);
  // dark mode keeps the heat visible
  await t(w, 'ms-causal').click();
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  const fill = await t(w, 'ms-cell-1-1').evaluate((el) => getComputedStyle(el).fill);
  expect(fill).not.toBe('none');
  // blocked cells are hatched: the fill is a pattern, so they differ from allowed cells without colour
  await t(w, 'ms-causal').click();
  expect(await t(w, 'ms-cell-0-5').getAttribute('fill')).toBe('url(#ms-hatch)');
  // one update takes well under 300 ms
  const ms = await page.evaluate(async () => {
    const b = document.querySelector('[data-testid="ms-causal"]') as HTMLElement;
    const t0 = performance.now();
    b.click();
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    return performance.now() - t0;
  });
  expect(ms).toBeLessThan(300);
});

test('P7.8: Lite Mode keeps the widget working without transitions', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const w = await open(page);
  await t(w, 'ms-causal').click();
  await expect(w).toHaveAttribute('data-blocked', '28');
  const tr = await t(w, 'ms-q-0').evaluate((el) => getComputedStyle(el).transitionDuration);
  expect(['0s', '']).toContain(tr);
});

test('P7.8: the lesson text quotes the numbers', async ({ page }) => {
  await page.goto(URL);
  const body = await page.locator('main').innerText();
  for (const s of ['0.670', '0.995', '0.107', '0.424', '0.249', '0.123', '0.875', '0.731', '0.269', '(8,1,1,10)', '36', '28']) expect(body).toContain(s);
  expect(body).toContain('up to and including that position');
  expect(body).toContain('illegal connections');
});

test('P7.8: Python cells print the numbers of the lesson', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  const out0 = runners.nth(0).locator('.runner-out');
  await expect(out0).toContainText('masked weights are 0: True', { timeout: 90_000 });
  await expect(out0).toContainText('renormalised = masked before: True');
  await expect(out0).toContainText('0.107 0.424 1.');
  await expect(out0).toContainText('scores (2, 2, 4, 4) mask (2, 1, 1, 4)');
  await expect(out0).toContainText('plain softmax, row 1: [nan nan nan nan]');
  await expect(out0).toContainText('-1e9, row 1: [0.25 0.25 0.25 0.25]');
  await ready(runners.nth(1));
  await runners.nth(1).getByRole('button', { name: /Run/ }).click();
  const out1 = runners.nth(1).locator('.runner-out');
  await expect(out1).toContainText('copied targets: 7 of 7', { timeout: 90_000 });
  await expect(out1).toContainText('weight on the next token: 0.0');
  await expect(out1).toContainText('[1 2 3 4 5 6 7 8]');
  await expect(out1).toContainText('[6 7 8]');
});
