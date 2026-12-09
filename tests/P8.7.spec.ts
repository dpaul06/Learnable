import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { ABAR, T, SIGNAL, NOISE, SNR, predictNoise, sample, noised, corr, runNoise } from '../src/widgets/generative/diffusionFns';
import { PHONE_MS } from './phone-budget';

const URL = '/generative/diffusion-intuition/';
const ref = JSON.parse(readFileSync('tests/data/P8.7-reference.json', 'utf8')) as {
  xs: number[][]; ts: number[]; eps: number[][]; xT: number[][]; zs: number[][][]; traj_at: Record<string, number[]>; final: number[][];
};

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
  const w = page.locator('[data-testid="dns-root"]');
  await ready(w);
  return w;
}

test('P8.7: the numbers the lesson quotes', () => {
  // the lesson's T = 1000 linear schedule
  const beta = Array.from({ length: 1000 }, (_, i) => 1e-4 + ((0.02 - 1e-4) * i) / 999);
  const abar: number[] = [];
  beta.reduce((p, b) => { const a = p * (1 - b); abar.push(a); return a; }, 1);
  expect(abar[999]).toBeCloseTo(4.04e-5, 7);
  expect(Math.sqrt(abar[999])).toBeCloseTo(0.0064, 4);
  expect(Math.sqrt(abar[99])).toBeCloseTo(0.947, 3);
  expect(Math.sqrt(abar[499])).toBeCloseTo(0.28, 2);
  expect(abar.findIndex((a) => a < 0.25) + 1).toBe(369);
  expect(abar[368] / (1 - abar[368])).toBeCloseTo(0.33, 2);
  // exercises
  expect(0.9 * 0.8 * 0.7).toBeCloseTo(0.504, 10);
  expect(Math.sqrt(0.504)).toBeCloseTo(0.71, 2);
  expect(Math.sqrt(0.496)).toBeCloseTo(0.704, 3);
  expect(0.8 * -2 + 0.2 * 2).toBeCloseTo(-1.2, 10);
  expect(Math.sqrt(0.98)).toBeCloseTo(0.99, 3);
  // the widget's T = 100 schedule
  expect(T).toBe(100);
  expect(ABAR.length).toBe(101);
  expect(ABAR[0]).toBe(1);
  expect(ABAR[100]).toBeCloseTo(2.04e-5, 7);
  expect(SIGNAL(50)).toBeCloseTo(0.272, 3);
  expect(SIGNAL(50) ** 2 + NOISE(50) ** 2).toBeCloseTo(1, 12);
  expect(SNR(0)).toBe(Infinity);
});

test('P8.7: the browser network matches PyTorch', () => {
  ref.xs.forEach((x, i) => {
    const e = predictNoise(x, ref.ts[i]);
    e.forEach((v, j) => expect(Math.abs(v - ref.eps[i][j])).toBeLessThan(2e-3));
  });
  const xT = ref.xT[0];
  const zs = ref.zs.map((z) => z[0]);
  const tr = sample(xT, zs);
  for (const [k, want] of Object.entries(ref.traj_at)) {
    const got = tr.xs[T - Number(k)];
    got.forEach((v, j) => expect(Math.abs(v - want[j])).toBeLessThan(2e-2));
  }
  tr.xs[T].forEach((v, j) => expect(Math.abs(v - ref.final[0][j])).toBeLessThan(2e-2));
  // the guesses stay in [-1, 1]
  tr.x0s.forEach((g) => g.forEach((v) => { expect(v).toBeGreaterThanOrEqual(-1); expect(v).toBeLessThanOrEqual(1); }));
});

test('P8.7: forward noising and seeded noise behave', () => {
  const x0 = Array.from({ length: 64 }, (_, i) => (i % 2 ? 1 : -1));
  const { xT } = runNoise(1);
  expect(noised(x0, xT, 0)).toEqual(x0);
  expect(runNoise(1).xT).toEqual(runNoise(1).xT);
  expect(runNoise(1).xT).not.toEqual(runNoise(2).xT);
  const mean = xT.reduce((s, v) => s + v, 0) / 64;
  expect(Math.abs(mean)).toBeLessThan(0.6);
  expect(corr(noised(x0, xT, T), x0)).toBeLessThan(0.5);
  expect(corr(noised(x0, xT, 5), x0)).toBeGreaterThan(0.97);
});

test('P8.7: widget slider, readouts, modes and keyboard', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  const get = async (a: string) => (await w.getAttribute(a))!;
  expect(await get('data-mode')).toBe('add');
  await t(w, 'dns-t').focus();
  await page.keyboard.press('Home');
  expect(await get('data-t')).toBe('0');
  expect(Number(await get('data-signal'))).toBeCloseTo(1, 4);
  expect(Number(await get('data-corr'))).toBeCloseTo(1, 4);
  await expect(t(w, 'dns-readout')).toContainText('no noise');
  await page.keyboard.press('End');
  expect(await get('data-t')).toBe('100');
  expect(Number(await get('data-signal'))).toBeLessThan(0.01);
  expect(Number(await get('data-corr'))).toBeLessThan(0.5);
  await page.keyboard.press('Home');
  for (let i = 0; i < 50; i++) await page.keyboard.press('ArrowRight');
  expect(Number(await get('data-signal'))).toBeCloseTo(0.2724, 3);
  const sum50 = await get('data-sum');
  // the same noise draw returns when we go back and forth
  await page.keyboard.press('End');
  for (let i = 0; i < 50; i++) await page.keyboard.press('ArrowLeft');
  expect(await get('data-sum')).toBe(sum50);
  // a new noise draw changes the picture; a new digit changes it too
  await t(w, 'dns-newnoise').click();
  expect(await get('data-seed-a')).toBe('2');
  expect(await get('data-sum')).not.toBe(sum50);
  await t(w, 'dns-digit').selectOption('1');
  await t(w, 'dns-next').click();
  // remove mode
  await t(w, 'dns-mode-remove').click();
  expect(await get('data-mode')).toBe('remove');
  expect(await get('data-t')).toBe('100');
  await expect(t(w, 'dns-readout')).toContainText('Pure noise');
  await t(w, 'dns-step').click();
  await t(w, 'dns-step').click();
  expect(await get('data-t')).toBe('98');
  await expect(t(w, 'dns-readout')).toContainText('2 of 100');
  await t(w, 'dns-reset').click();
  expect(await get('data-t')).toBe('100');
  await t(w, 'dns-play').click();
  await expect.poll(async () => Number(await get('data-t')), { timeout: 15000 }).toBe(0);
  await expect(t(w, 'dns-readout')).toContainText('Finished');
  const final0 = await get('data-sum');
  // the finished picture is the same for the same seed, and differs for a new seed
  await t(w, 'dns-reset').click();
  await t(w, 'dns-t').focus();
  await page.keyboard.press('Home');
  expect(await get('data-sum')).toBe(final0);
  await t(w, 'dns-newnoise').click();
  expect(await get('data-seed-r')).toBe('2');
  expect(await get('data-t')).toBe('100');
  expect(errors).toEqual([]);
});

test('P8.7: eight samples', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await t(w, 'dns-mode-remove').click();
  await t(w, 'dns-gallery-btn').click();
  await expect(t(w, 'dns-gallery').locator('svg')).toHaveCount(8, { timeout: 30000 });
  expect(errors).toEqual([]);
});

test('P8.7: Lite Mode hides Play and keeps Step', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const w = await open(page);
  await t(w, 'dns-mode-remove').click();
  await expect(t(w, 'dns-play')).toHaveCount(0);
  await t(w, 'dns-step').click();
  expect(await w.getAttribute('data-t')).toBe('99');
});

test('P8.7: an update takes under 300 ms with the CPU slowed 4 times', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'timing is measured at phone size');
  const w = await open(page);
  const client = await page.context().newCDPSession(page);
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ms = await page.evaluate(async () => {
    const worst: number[] = [];
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const input = document.querySelector('[data-testid="dns-t"]') as HTMLInputElement;
    for (const v of [10, 90, 30, 70]) {
      const t0 = performance.now();
      input.value = String(v);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await frame();
      worst.push(performance.now() - t0);
    }
    const q = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
    let t1 = performance.now();
    q('dns-newnoise').click();
    await frame();
    worst.push(performance.now() - t1);
    t1 = performance.now();
    q('dns-mode-remove').click();          // runs the whole 100-step chain
    await frame();
    worst.push(performance.now() - t1);
    t1 = performance.now();
    q('dns-newnoise').click();             // and again for a new seed
    await frame();
    worst.push(performance.now() - t1);
    t1 = performance.now();
    q('dns-step').click();
    await frame();
    worst.push(performance.now() - t1);
    return worst;
  });
  console.log('updates (ms, 4x throttle):', ms.map((v) => Math.round(v)).join(' '));
  expect(Math.max(...ms)).toBeLessThan(PHONE_MS);
  await expect(w).toHaveAttribute('data-mode', 'remove');
});

test('P8.7: widget fits a 360 px phone and the Go-deeper boxes exist', async ({ page }, info) => {
  const w = await open(page);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(info.project.name === 'phone' ? 360 : 1400);
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(sw).toBeLessThanOrEqual(info.project.name === 'phone' ? 360 : 1400);
  for (const title of ['Why the picture is shrunk before noise is added', 'From a noise guess to a guess of the clean picture']) {
    await expect(page.locator('summary', { hasText: title })).toHaveCount(1);
  }
});

test('P8.7: Python cells print the numbers the page quotes', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = watchErrors(page);
  await page.goto(URL);
  const expected: [string, string[]][] = [
    ['Step 1: noise one digit', ['abar_T = 4.04e-05', '1000  0.006  1.000      0.01', '100 steps: 0.761 0.32 jump: 0.758 0.321']],
    ['Step 2: how hard is denoising at each level?', ['MSE of the mean digit: 0.289', '1000  0.289', '  10  0.002']],
    ['Step 3: one jump against 1000 small steps, in 1-D', ['one jump: min -0.088 max 0.102', 'std: data 2.02  steps 2.02  quiet 1.8']],
  ];
  for (const [title, lines] of expected) {
    const cell = page.locator('.runner', { hasText: title }).first();
    await ready(cell);
    await cell.getByRole('button', { name: /Run/ }).first().click();
    for (const l of lines) await expect(cell).toContainText(l, { timeout: 150_000 });
  }
  expect(errors).toEqual([]);
});
