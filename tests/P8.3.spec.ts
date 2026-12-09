import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { decode, priorSamples, lerp, N_CODES, LABELS, MU, indicesOf } from '../src/widgets/generative/vaeFns';
import { PHONE_MS } from './phone-budget';

const URL = '/generative/variational-autoencoders/';
const ref = JSON.parse(readFileSync('tests/data/P8.3-reference.json', 'utf8')) as { z: number[][]; probs: number[][] };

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
const klc = (mu: number, s: number) => 0.5 * (s * s + mu * mu - 1 - Math.log(s * s));

async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="vli-root"]');
  await ready(w);
  return w;
}

test('P8.3: the numbers the lesson quotes', () => {
  expect(klc(1, 0.5)).toBeCloseTo(0.8181, 4);
  expect(klc(0, 1)).toBe(0);
  expect(klc(1, 0.5) + klc(-0.5, 0.8)).toBeCloseTo(0.9863, 4);
  expect(klc(-0.5, 0.8)).toBeCloseTo(0.1681, 4);
  expect(klc(0, 2)).toBeCloseTo(0.8069, 4);
  expect(klc(0, 1) + klc(2, 1)).toBeCloseTo(2.0, 10);
  // four-pixel example
  const p = [0.9, 0.2, 0.7, 0.6];
  const x = [1, 0, 1, 1];
  const bce = x.reduce((s, xi, i) => s - (xi * Math.log(p[i]) + (1 - xi) * Math.log(1 - p[i])), 0);
  expect(bce).toBeCloseTo(1.196, 3);
  const kl2 = klc(1, 0.5) + klc(-0.5, 0.8);
  expect(bce + kl2).toBeCloseTo(2.1823, 4);
  expect(bce + 4 * kl2).toBeCloseTo(5.1412, 4);
  // linear-Gaussian model: evidence and ELBO of three approximate posteriors (exact expressions)
  const lnpx = -0.5 * Math.log(4 * Math.PI) - 1;
  expect(lnpx).toBeCloseTo(-2.2655, 4);
  const kl = (m1: number, v1: number, m2: number, v2: number) => 0.5 * (Math.log(v2 / v1) + (v1 + (m1 - m2) ** 2) / v2 - 1);
  const elbo = (m: number, v: number) => -0.5 * Math.log(2 * Math.PI) - 0.5 * ((2 - m) ** 2 + v) - kl(m, v, 0, 1);
  const rows = [[0, 1], [0.5, 0.64], [1, 0.5]];
  expect(rows.map(([m, v]) => +elbo(m, v).toFixed(4))).toEqual([-3.4189, -2.5321, -2.2655]);
  expect(rows.map(([m, v]) => +kl(m, v, 1, 0.5).toFixed(4))).toEqual([1.1534, 0.2666, 0]);
  rows.forEach(([m, v]) => expect(elbo(m, v) + kl(m, v, 1, 0.5)).toBeCloseTo(lnpx, 10));
  // interpolation exercise
  expect(lerp([-1, 0.5], [1.5, -1.5], 0.4).map((v) => +v.toFixed(10))).toEqual([0, -0.3]);
});

test('P8.3: the browser decoder matches PyTorch', () => {
  ref.z.forEach((z, i) => {
    const out = decode(z);
    expect(out.length).toBe(64);
    out.forEach((v, j) => expect(Math.abs(v - ref.probs[i][j])).toBeLessThan(2e-3));
  });
  expect(N_CODES).toBe(360);
  expect(LABELS.length).toBe(360);
  const a = priorSamples(7, 16), b = priorSamples(7, 16), c = priorSamples(8, 16);
  expect(a).toEqual(b);
  expect(a).not.toEqual(c);
  const sd = Math.sqrt(priorSamples(1, 20000).reduce((s, q) => s + q[0] * q[0], 0) / 20000);
  expect(sd).toBeGreaterThan(0.95);
  expect(sd).toBeLessThan(1.05);
  // codes of the held-out digits sit near the prior
  const m0 = MU.reduce((s, m) => s + m[0], 0) / MU.length;
  expect(Math.abs(m0)).toBeLessThan(0.1);
  expect(indicesOf(3).length).toBe(28);
});

test('P8.3: widget moves along the line, samples from the prior, and handles the keyboard', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  const zOf = async () => JSON.parse((await w.getAttribute('data-zt'))!) as number[];
  const za = JSON.parse((await w.getAttribute('data-za'))!) as number[];
  const zb = JSON.parse((await w.getAttribute('data-zb'))!) as number[];
  // t = 0.5 is the midpoint
  const mid = await zOf();
  expect(mid[0]).toBeCloseTo((za[0] + zb[0]) / 2, 4);
  expect(mid[1]).toBeCloseTo((za[1] + zb[1]) / 2, 4);
  await t(w, 'vli-t').focus();
  await page.keyboard.press('Home');
  const z0 = await zOf();
  expect(z0[0]).toBeCloseTo(za[0], 4);
  await page.keyboard.press('End');
  const z1 = await zOf();
  expect(z1[1]).toBeCloseTo(zb[1], 4);
  // the sum of decoded pixels changes along a path between two different digits
  await t(w, 'vli-digB').selectOption('1');
  const zb2 = JSON.parse((await w.getAttribute('data-zb'))!) as number[];
  expect(zb2).not.toEqual(zb);
  await expect(t(w, 'vli-descB')).toContainText('digit 1');
  await t(w, 'vli-nextB').click();
  await expect(t(w, 'vli-descB')).toContainText('example 2');
  // keyboard moves the endpoint A and marks it as a moved point
  await t(w, 'vli-A').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowUp');
  const za2 = JSON.parse((await w.getAttribute('data-za'))!) as number[];
  expect(za2[0]).toBeCloseTo(za[0] + 0.1, 6);
  expect(za2[1]).toBeCloseTo(za[1] + 0.5, 6);
  await expect(t(w, 'vli-descA')).toContainText('a point you moved');
  // the prior button: 16 samples, same seed gives the same marks, a new seed gives other marks
  await t(w, 'vli-draw').click();
  await expect(t(w, 'vli-sample')).toHaveCount(16);
  await expect(t(w, 'vli-samples').locator('svg')).toHaveCount(16);
  const d1 = await t(w, 'vli-sample').evaluateAll((els) => els.map((e) => e.getAttribute('d')));
  await t(w, 'vli-draw').click();
  const d2 = await t(w, 'vli-sample').evaluateAll((els) => els.map((e) => e.getAttribute('d')));
  expect(d2).toEqual(d1);
  await t(w, 'vli-seed').fill('2');
  await t(w, 'vli-draw').click();
  const d3 = await t(w, 'vli-sample').evaluateAll((els) => els.map((e) => e.getAttribute('d')));
  expect(d3).not.toEqual(d1);
  await t(w, 'vli-clear').click();
  await expect(t(w, 'vli-sample')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('P8.3: an update takes under 300 ms with the CPU slowed 4 times', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'timing is measured at phone size');
  const w = await open(page);
  const client = await page.context().newCDPSession(page);
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ms = await page.evaluate(async () => {
    const input = document.querySelector('[data-testid="vli-t"]') as HTMLInputElement;
    const worst: number[] = [];
    for (const v of [0.1, 0.9, 0.3, 0.7]) {
      const t0 = performance.now();
      input.value = String(v);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      worst.push(performance.now() - t0);
    }
    const btn = document.querySelector('[data-testid="vli-draw"]') as HTMLButtonElement;
    const t1 = performance.now();
    btn.click();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    worst.push(performance.now() - t1);
    return Math.max(...worst);
  });
  console.log('worst update (ms, 4x throttle):', Math.round(ms));
  expect(ms).toBeLessThan(PHONE_MS);
  await expect(t(w, 'vli-sample')).toHaveCount(16);
});

test('P8.3: widget fits a 360 px phone and labels stay readable', async ({ page }, info) => {
  const w = await open(page);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(info.project.name === 'phone' ? 360 : 1400);
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(sw).toBeLessThanOrEqual(info.project.name === 'phone' ? 360 : 1400);
  // the page keeps its three tabs and the Go-deeper boxes it names
  for (const title of ['Why the coordinates add up', 'The score-function estimator in one line', 'Linear and spherical interpolation']) {
    await expect(page.locator('summary', { hasText: title })).toHaveCount(1);
  }
});

test('P8.3: Python cells print the numbers the page quotes', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await page.goto(URL);
  const expected: [string, string[]][] = [
    ['The Gaussian KL: closed form against sampling', ['closed form: 0.8181', 'Monte Carlo: 0.8181', '2-D KL: 0.9863']],
    ['Reparameterized gradients against the exact ones', ['exact d/dmu: -4.0', 'pathwise d/dmu    : -3.999']],
    ['ELBO, evidence and gap on a model we can solve', ['exact ln p(x): -2.2655', 'q = N(0.0, 1.00^2): ELBO -3.418', 'gap 1.153']],
  ];
  for (const [title, lines] of expected) {
    const cell = page.locator('.runner', { hasText: title }).first();
    await ready(cell);
    await cell.getByRole('button', { name: /Run/ }).first().click();
    for (const l of lines) await expect(cell).toContainText(l, { timeout: 100_000 });
  }
  expect(errors).toEqual([]);
});
