import { test, expect, type Page, type Locator } from '@playwright/test';
import { X, mha, layerNorm, ffn, ffnParts, blockForward, flowSteps, mean, variance } from '../src/widgets/transformers/blockFlowFns';

const URL = '/transformers/the-transformer-block/';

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
const r2 = (M: number[][]) => M.map((r) => r.map((v) => Math.round(v * 100) / 100 + 0));

async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="bf-root"]');
  await ready(w);
  return w;
}

test('P7.7: the numbers the lesson quotes', () => {
  expect(r2(mha(X))).toEqual([[1.23, 1.77, -0.68, 1.68], [1.81, 1.19, -0.18, 1.18], [1.27, 1.73, -0.72, 1.72]]);
  const S1 = X.map((r, i) => r.map((v, j) => v + mha(X)[i][j]));
  expect(r2(S1)).toEqual([[2.23, 1.77, 0.32, 1.68], [1.81, 2.19, -0.18, 2.18], [2.27, 2.73, -0.72, 1.72]]);
  expect(S1.map(mean).map((v) => Math.round(v * 100) / 100)).toEqual([1.5, 1.5, 1.5]);
  expect(S1.map(variance).map((v) => Math.round(v * 100) / 100)).toEqual([0.51, 0.96, 1.77]);
  expect(Math.sqrt(variance(S1[0]) + 1e-5)).toBeCloseTo(0.711, 3);
  const Y = layerNorm(S1);
  expect(r2(Y)[0]).toEqual([1.03, 0.38, -1.65, 0.25]);
  const { hidden, out } = ffnParts(Y);
  expect(r2([hidden[0]])[0]).toEqual([0, 1.02, 0, 0.33, 0, 1.47, 0, 0]);
  expect(hidden.map((h) => h.filter((v) => v > 0).length)).toEqual([3, 4, 4]);
  expect(r2(out)[0]).toEqual([0.16, 0.51, 0.57, 0.23]);
  const post = blockForward(X, 'post').out;
  expect(r2(post)).toEqual([[0.94, 0.59, -1.66, 0.12], [-0.21, 1.21, -1.5, 0.5], [0.2, 1.4, -1.39, -0.22]]);
  post.forEach((r) => expect(Math.hypot(...r)).toBeCloseTo(2, 3));
  const pre = blockForward(X, 'pre').out;
  expect(r2(pre)).toEqual([[0.99, 0.99, 1.93, 0.06], [1.22, 0.23, -0.33, 2.56], [2.45, 0.23, -0.66, 1.56]]);
  expect(pre.map((r) => Math.round(Math.hypot(...r) * 100) / 100)).toEqual([2.38, 2.86, 2.98]);
  expect(r2(layerNorm(pre))[0]).toEqual([0, 0, 1.41, -1.41]);
  // the FFN works on each row alone
  const perm = [2, 0, 1];
  const a = ffn(perm.map((i) => X[i]));
  const b = perm.map((i) => ffn(X)[i]);
  a.forEach((r, i) => r.forEach((v, j) => expect(v).toBeCloseTo(b[i][j], 12)));
  // widget steps agree with the block
  for (const variant of ['post', 'pre'] as const) {
    const full = blockForward(X, variant).out;
    for (let k = 0; k < 3; k++) {
      const s = flowSteps(variant, k);
      expect(s.length).toBe(variant === 'post' ? 7 : 8);
      const last = variant === 'post' ? s[s.length - 1].vec : s[s.length - 2].vec;
      last.forEach((v, j) => expect(v).toBeCloseTo(full[k][j], 9));
    }
  }
});

test('P7.7: widget steps, variants and tokens by mouse and keyboard', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(w).toHaveAttribute('data-variant', 'post');
  await expect(t(w, 'bf-post')).toHaveAttribute('aria-pressed', 'true');
  await expect(w.locator('[data-testid^="bf-step-"]')).toHaveCount(7);
  await expect(w.locator('[data-testid^="bf-card-"]')).toHaveCount(1);

  await t(w, 'bf-next').click();
  await t(w, 'bf-next').click();
  await t(w, 'bf-next').click();
  await expect(w).toHaveAttribute('data-step', '3');
  await expect(t(w, 'bf-note')).toContainText('LayerNorm: mean 1.50, variance 0.51');
  await expect(t(w, 'bf-note')).toContainText('0.71');
  await expect(t(w, 'bf-stat-3')).toContainText('mean 0, variance 1');
  await expect(w.locator('[data-testid^="bf-card-"]')).toHaveCount(4);

  // the feed-forward card shows 8 hidden numbers
  await t(w, 'bf-next').click();
  await expect(t(w, 'bf-note')).toContainText('3 of the 8 hidden numbers survive');
  await expect(t(w, 'bf-card-4').locator('.bf-cell')).toHaveCount(12);

  // pre-LN has eight steps and the final LayerNorm
  await t(w, 'bf-pre').click();
  await expect(t(w, 'bf-pre')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'bf-post')).toHaveAttribute('aria-pressed', 'false');
  await expect(w.locator('[data-testid^="bf-step-"]')).toHaveCount(8);
  await expect(w).toHaveAttribute('data-step', '0');
  await t(w, 'bf-step-7').click();
  await expect(t(w, 'bf-note')).toContainText('Final LayerNorm');
  await expect(w.locator('[data-testid^="bf-card-"]')).toHaveCount(8);

  // token choice changes the numbers
  await t(w, 'bf-tok-1').click();
  await expect(t(w, 'bf-tok-1')).toHaveAttribute('aria-pressed', 'true');
  await expect(w).toHaveAttribute('data-tok', '1');

  // keyboard on the chips: arrows move the step and keep the focus on a chip
  await t(w, 'bf-step-2').focus();
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-step', '3');
  await expect(t(w, 'bf-step-3')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(w).toHaveAttribute('data-step', '0');
  await page.keyboard.press('End');
  await expect(w).toHaveAttribute('data-step', '7');

  // Back and Next at the ends do nothing
  await t(w, 'bf-next').click({ force: true });
  await expect(w).toHaveAttribute('data-step', '7');
  expect(errors).toEqual([]);
});

test('P7.7: Play steps to the end, and Lite Mode shows every step at once', async ({ page }) => {
  const w = await open(page);
  await t(w, 'bf-play').click();
  await expect(t(w, 'bf-play')).toContainText('Pause');
  await t(w, 'bf-play').click();
  await expect(t(w, 'bf-play')).toContainText('Play');
  const step = Number(await w.getAttribute('data-step'));
  await page.waitForTimeout(1500);
  expect(Number(await w.getAttribute('data-step'))).toBe(step);
  await t(w, 'bf-play').click();
  await expect(w).toHaveAttribute('data-step', '6', { timeout: 15_000 });
  await expect(t(w, 'bf-play')).toContainText('Play');

  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  await page.goto(URL);
  const w2 = page.locator('[data-testid="bf-root"]');
  await ready(w2);
  await expect(t(w2, 'bf-play')).toContainText('Show all steps');
  await t(w2, 'bf-play').click();
  await expect(w2).toHaveAttribute('data-step', '6');
});

test('P7.7: widget fits 360 px, shows no NaN, dark mode, update time', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'The 360 px layout is checked in the phone project.');
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(360);
  await t(w, 'bf-pre').click();
  await t(w, 'bf-step-7').click();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity|undefined/);
  // no number or label leaves its card, and cells do not overlap
  const cards = w.locator('[data-testid^="bf-card-"]');
  const n = await cards.count();
  for (let i = 0; i < n; i++) {
    const cb = (await cards.nth(i).boundingBox())!;
    const cells = cards.nth(i).locator('.bf-num');
    const m = await cells.count();
    let prev = -Infinity;
    for (let j = 0; j < m; j++) {
      const b = (await cells.nth(j).boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(cb.x - 1);
      expect(b.x + b.width).toBeLessThanOrEqual(cb.x + cb.width + 1);
      if (b.y === (await cells.nth(Math.max(0, j - 1)).boundingBox())!.y && j > 0) expect(b.x).toBeGreaterThanOrEqual(prev - 0.5);
      prev = b.x + b.width;
    }
  }
  // dark mode keeps the bars visible
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  const color = await w.locator('.bf-fill').first().evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(color).not.toBe('rgba(0, 0, 0, 0)');
  // one update (a click on Back) takes well under 300 ms of script time
  const ms = await page.evaluate(async () => {
    const b = document.querySelector('[data-testid="bf-back"]') as HTMLElement;
    const t0 = performance.now();
    b.click();
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    return performance.now() - t0;
  });
  expect(ms).toBeLessThan(300);
});

test('P7.7: the lesson text quotes the numbers', async ({ page }) => {
  await page.goto(URL);
  const body = await page.locator('main').innerText();
  for (const s of ['3,152,384', '3,147,776', '1,048,576', '2,097,152', '18,914,304', '85,054,464', '3,145,728', '3,072']) expect(body).toContain(s);
});

test('P7.7: Python cells print the numbers of the lesson', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  const out0 = runners.nth(0).locator('.runner-out');
  await expect(out0).toContainText('FFN per row: True', { timeout: 90_000 });
  await expect(out0).toContainText('block, no positions: True');
  await expect(out0).toContainText('block, with positions: False');
  await expect(out0).toContainText('0.943 0.591 -1.657 0.123');
  await expect(out0).toContainText('0.993 0.994 1.925 0.062');
  await expect(out0).toContainText('2.38 2.86 2.98');
  await ready(runners.nth(1));
  await runners.nth(1).getByRole('button', { name: /Run/ }).click();
  const out1 = runners.nth(1).locator('.runner-out');
  await expect(out1).toContainText('3,152,384', { timeout: 90_000 });
  await expect(out1).toContainText('3,147,776');
  await expect(out1).toContainText('85,054,464');
  await expect(out1).toContainText('0.667');
});
