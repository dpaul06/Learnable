import { test, expect, type Page, type Locator } from '@playwright/test';
import {
  DK, NPAIRS, theta, wavelength, seededVectors, totalScore, pairScore, angleBetween, shiftGap,
  alibiSlopes, alibiBias, biasOnlyWeights, rot,
} from '../src/widgets/transformers/ropeFns';
import { PHONE_MS } from './phone-budget';

const URL = '/transformers/modern-positional-methods-rope-and-alibi/';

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
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const minus = (x: number) => (x < 0 ? '−' : '') + Math.abs(x).toFixed(3);

async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="rr-root"]');
  await ready(w);
  return w;
}

// the 2-D and d_k = 4 numbers of the lesson, with the same formulas as the page
function rope4(x: number[], m: number) {
  const th = [1, 0.01];
  const out = [...x];
  th.forEach((a, p) => { const [u, v] = rot(x[2 * p], x[2 * p + 1], m * a); out[2 * p] = u; out[2 * p + 1] = v; });
  return out;
}
const dotv = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0);

test('P7.14: the numbers the lesson quotes', () => {
  // 2-D, 20 degrees per position (P1.B10)
  const d20 = (20 * Math.PI) / 180;
  const sc2 = (m: number, n: number) => dotv(rot(1, 2, m * d20), rot(3, 1, n * d20));
  expect([sc2(2, 5), sc2(7, 10), sc2(0, 3)].map(r3)).toEqual([6.83, 6.83, 6.83]);
  expect(r3(sc2(2, 6))).toBe(5.792);
  const rk = rot(3, 1, 60 * Math.PI / 180);
  expect(rk.map(r3)).toEqual([0.634, 3.098]);
  // d_k = 4 worked example
  const q = [1, 2, 3, 1];
  const k = [2, 1, 1, 2];
  const S = (m: number, n: number) => dotv(rope4(q, m), rope4(k, n));
  expect([S(3, 5), S(10, 12), S(3, 6)].map(r3)).toEqual([5.962, 5.962, 1.311]);
  expect(dotv(q, k)).toBe(9);
  expect(rope4(q, 3).map(r3)).toEqual([-1.272, -1.839, 2.969, 1.09]);
  expect(rope4(k, 5).map(r3)).toEqual([1.526, -1.634, 0.899, 2.047]);
  const a = rope4(q, 3);
  const b = rope4(k, 5);
  expect([r3(a[0] * b[0] + a[1] * b[1]), r3(a[2] * b[2] + a[3] * b[3])]).toEqual([1.063, 4.899]);
  const a3 = rope4(q, 3);
  const b6 = rope4(k, 6);
  expect([r3(a3[0] * b6[0] + a3[1] * b6[1]), r3(a3[2] * b6[2] + a3[3] * b6[3])]).toEqual([-3.537, 4.848]);
  // d_k = 64, base 10000
  expect(theta(0, 64)).toBe(1);
  expect(theta(31, 64)).toBeCloseTo(1.3335e-4, 7);
  expect(wavelength(0, 64)).toBeCloseTo(6.283, 3);
  expect(wavelength(31, 64)).toBeCloseTo(47117.24, 1);
  expect(wavelength(31, 64) / wavelength(30, 64)).toBeCloseTo(1.3335, 4);
  expect(theta(16, 64)).toBeCloseTo(0.01, 12);
  expect(wavelength(16, 64)).toBeCloseTo(628.32, 2);
  const longer = (L: number) => Array.from({ length: 32 }, (_, i) => wavelength(i, 64)).filter((w) => w > L).length;
  expect(longer(2048)).toBe(11);
  expect(longer(1000)).toBe(14);
  expect(wavelength(17, 64)).toBeCloseTo(837.9, 1);
  expect(wavelength(18, 64)).toBeCloseTo(1117.3, 1);
  expect(wavelength(31, 64, 100)).toBeCloseTo(544.1, 1);
  // the widget's d_k = 16: pair 7
  expect(wavelength(7)).toBeCloseTo(19869, 0);
  // ALiBi
  expect(alibiSlopes(8)).toEqual([0.5, 0.25, 0.125, 0.0625, 0.03125, 0.015625, 0.0078125, 0.00390625]);
  expect(alibiSlopes(4)).toEqual([0.25, 0.0625, 0.015625, 0.00390625]);
  expect(alibiSlopes(8)[3]).toBe(1 / 16);
  expect(-alibiSlopes(8)[3] * 6).toBe(-0.375);
  expect(-(1 / 8) * (9 - 4)).toBe(-0.625);
  const w = biasOnlyWeights(6, 0.25);
  expect(r3(w[0])).toBe(0.082);
  expect(r3(w[5])).toBe(0.285);
  const w2 = biasOnlyWeights(6, 1 / 256);
  expect([r3(w2[0]), r3(w2[5])]).toEqual([0.165, 0.168]);
  expect(Math.exp(-0.25).toFixed(2)).toBe('0.78');
  expect(Math.exp(-1 / 16).toFixed(2)).toBe('0.94');
  expect(Math.exp(-1 / 256).toFixed(3)).toBe('0.996');
  expect(Math.log(2) / 0.25).toBeCloseTo(2.77, 2);
  expect(Math.log(2) / (1 / 256)).toBeCloseTo(177.4, 1);
  expect(Math.exp(-0.25 * 4)).toBeCloseTo(0.368, 3);
  expect(63552 - 64 * 48).toBe(60480);
  expect(48 * 144 + 144 + 48 * 48 + 48).toBe(9408);
});

test('P7.14: the score depends on the offset only (every shift)', () => {
  const { q, k } = seededVectors();
  expect(q).toHaveLength(DK);
  let gap = 0;
  for (let m = 0; m < 64; m += 5) for (let n = 0; n < 64; n += 7) for (let s = 0; s < 64 - Math.max(m, n); s += 6) gap = Math.max(gap, shiftGap(q, k, m, n, s));
  expect(gap).toBeLessThan(1e-9);
  // the pair scores add up to the total, and the angle matches the arrows
  const tot = Array.from({ length: NPAIRS }, (_, i) => pairScore(q, k, i, 9, 20)).reduce((a, b) => a + b, 0);
  expect(tot).toBeCloseTo(totalScore(q, k, 9, 20), 12);
  const i = 3;
  const ang = angleBetween(q, k, i, 9, 20);
  const nq = Math.hypot(q[2 * i], q[2 * i + 1]);
  const nk = Math.hypot(k[2 * i], k[2 * i + 1]);
  expect(nq * nk * Math.cos((ang * Math.PI) / 180)).toBeCloseTo(pairScore(q, k, i, 9, 20), 10);
  // the bias table
  const B = alibiBias(6, 0.25);
  expect(B[5][1]).toBe(-1);
  expect(B[2][4]).toBeNull();
  expect(B[3][3]).toBe(-0);
});

test('P7.14: RoPE view, pairs, sliders, move both', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  const { q, k } = seededVectors();
  await expect(t(w, 'rr-speed')).toContainText('6.3');
  await expect(t(w, 'rr-offset')).toHaveText('2');
  await expect(t(w, 'rr-total')).toHaveText(minus(totalScore(q, k, 3, 5)));
  await expect(t(w, 'rr-pair-score')).toHaveText(minus(pairScore(q, k, 0, 3, 5)));
  const a0 = await t(w, 'rr-angle').innerText();
  expect(Math.abs(parseFloat(a0.replace('−', '-')) - angleBetween(q, k, 0, 3, 5))).toBeLessThan(0.06);

  // move both: the score does not change
  const before = await t(w, 'rr-total').innerText();
  await ready(w);
  await t(w, 'rr-shift-10').click();
  await expect(t(w, 'rr-m')).toHaveValue('13');
  await expect(t(w, 'rr-n')).toHaveValue('15');
  await expect(t(w, 'rr-total')).toHaveText(before);
  await expect(t(w, 'rr-offset')).toHaveText('2');
  await expect(t(w, 'rr-last')).toContainText('difference 0.000000');
  await t(w, 'rr-shift--1').click();
  await expect(t(w, 'rr-m')).toHaveValue('12');
  await expect(t(w, 'rr-last')).toContainText('both positions −1');
  await expect(t(w, 'rr-total')).toHaveText(before);
  // the arrows really turned (the numbers are on the elements)
  const x1 = await t(w, 'rr-qarrow').getAttribute('data-x');
  await t(w, 'rr-shift-10').click();
  const x2 = await t(w, 'rr-qarrow').getAttribute('data-x');
  expect(x1).not.toBe(x2);

  // limits: both at the top do nothing
  await t(w, 'rr-m').focus();
  await page.keyboard.press('End');
  await t(w, 'rr-n').focus();
  await page.keyboard.press('End');
  await t(w, 'rr-shift-1').click();
  await expect(t(w, 'rr-m')).toHaveValue('63');

  // moving one slider changes the offset and the score, and clears the last-move line
  await t(w, 'rr-n').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(t(w, 'rr-n')).toHaveValue('62');
  await expect(t(w, 'rr-offset')).toHaveText('−1');
  await expect(t(w, 'rr-total')).toHaveText(minus(totalScore(q, k, 63, 62)));
  await expect(t(w, 'rr-last')).toContainText('Press one of');

  // a slow pair: the arrows hardly move
  await t(w, 'rr-pair-7').click();
  await expect(t(w, 'rr-pair-7')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'rr-pair-0')).toHaveAttribute('aria-pressed', 'false');
  await expect(t(w, 'rr-speed')).toContainText('19,869');
  await expect(t(w, 'rr-pair-score')).toHaveText(minus(pairScore(q, k, 7, 63, 62)));
  // the plot has a curve and the circle sits on it
  await expect(t(w, 'rr-curve')).toHaveAttribute('d', /^M/);
  await expect(t(w, 'rr-now')).toBeVisible();
  expect(errors).toEqual([]);
});

test('P7.14: ALiBi view matches the lesson', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await ready(w);
  await t(w, 'rr-view-alibi').click();
  await expect(t(w, 'rr-view-alibi')).toHaveAttribute('aria-pressed', 'true');
  // default: slope 1/4, T = 6
  await expect(t(w, 'rr-b-5-1')).toHaveAttribute('data-v', '-1.000000');
  await expect(t(w, 'rr-b-5-0')).toHaveText('−1.250');
  await expect(t(w, 'rr-b-3-3')).toHaveText('0.000');
  await expect(t(w, 'rr-b-2-4')).toHaveCount(0);
  await expect(t(w, 'rr-w-0')).toHaveText('0.082');
  await expect(t(w, 'rr-w-5')).toHaveText('0.285');
  await expect(t(w, 'rr-alibi-status')).toContainText('0.7788');
  await expect(t(w, 'rr-alibi-status')).toContainText('2.8');
  await t(w, 'rr-head-3').click();
  await expect(t(w, 'rr-b-5-0')).toHaveText('−0.020');
  await expect(t(w, 'rr-w-0')).toHaveText('0.165');
  await expect(t(w, 'rr-alibi-status')).toContainText('177.4');
  // T by keyboard
  await t(w, 'rr-t').focus();
  await page.keyboard.press('End');
  await expect(w).toHaveAttribute('data-t', '8');
  await expect(t(w, 'rr-b-7-0')).toHaveText('−0.027');
  await page.keyboard.press('Home');
  await expect(w).toHaveAttribute('data-t', '4');
  // back to RoPE
  await t(w, 'rr-view-rope').click();
  await expect(t(w, 'rr-arrows')).toBeVisible();
  expect(errors).toEqual([]);
});

test('P7.14: widget fits at 360 px and the lesson page has no overflow', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  for (const id of ['rr-arrows', 'rr-plot']) {
    const box = await t(w, id).boundingBox();
    expect(box!.width).toBeLessThanOrEqual(326);
  }
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(0);
  // static code block fits
  await page.getByRole('tab', { name: 'Code' }).first().click();
  for (const needle of ['q = rope(q, c, s)']) {
    const pre = page.locator('pre').filter({ hasText: needle }).first();
    await pre.scrollIntoViewIfNeeded();
    const fits = await pre.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
    expect(fits, needle).toBe(true);
  }
});

test('P7.14: update time of the widget under 4x CPU throttling', async ({ page }) => {
  const w = await open(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await ready(w);
  const ms = await page.evaluate(async () => {
    const out: number[] = [];
    const root = document.querySelector('[data-testid="rr-root"]')!;
    const btn = root.querySelector('[data-testid="rr-shift-1"]') as HTMLButtonElement;
    const pair = (i: number) => root.querySelector(`[data-testid="rr-pair-${i}"]`) as HTMLButtonElement;
    for (let r = 0; r < 6; r++) {
      const t0 = performance.now();
      (r % 2 ? btn : pair(r)).click();
      await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
      out.push(performance.now() - t0);
    }
    return out;
  });
  console.log('P7.14 update times (ms, 4x throttle):', ms.map((x) => Math.round(x)).join(' '));
  expect(Math.max(...ms)).toBeLessThan(PHONE_MS);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});
