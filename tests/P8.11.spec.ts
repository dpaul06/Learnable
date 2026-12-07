import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { T, ABAR, N_FRAMES, frameInfo, predictNoise, sample, decode, runNoise, embed, NCLS } from '../src/widgets/generative/latentDiffusionFns';

const URL = '/generative/latent-diffusion/';
type Run = { y: number; s: number; zT: number[]; zs: number[][]; traj: number[][]; image: number[] };
const ref = JSON.parse(readFileSync('tests/data/P8.11-reference.json', 'utf8')) as {
  z: number[][]; t: number[]; y: number[]; eps: number[][]; runs: Run[]; dec_z: number[][]; dec: number[][];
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
  const w = page.locator('[data-testid="ldp-root"]');
  await ready(w);
  return w;
}

test('P8.11: the numbers the lesson quotes', () => {
  expect(512 * 512 * 3).toBe(786432);
  expect(64 * 64 * 4).toBe(16384);
  expect(786432 / 16384).toBe(48);
  expect((512 * 512) / (64 * 64)).toBe(64);
  expect((64 * 64) ** 2).toBe(16777216);
  expect((512 * 512) ** 2).toBe(68719476736);
  expect((512 * 512) ** 2 / (64 * 64) ** 2).toBe(4096);
  // Table 12 of the paper, 256 x 256 x 3 images
  const shapes: [number, number, number][] = [[1, 256, 3], [2, 128, 2], [4, 64, 3], [8, 32, 4], [16, 16, 8], [32, 8, 32]];
  expect(shapes.map(([, h, c]) => 196608 / (h * h * c))).toEqual([1, 6, 16, 48, 96, 96]);
  // passes and exercises
  expect(50 * 2).toBe(100);
  expect(30 * 2).toBe(60);
  expect(1638400).toBe(100 * 16384);
  expect(78643200).toBe(100 * 786432);
  expect(128 * 128 * 3).toBe(49152);
  expect(786432 / 49152).toBe(16);
  expect(Math.floor(0.8 * 50)).toBe(40);
  expect(40 * 2).toBe(80);
  expect(4096 * 77).toBe(315392);
  expect(512 / 8).toBe(64);
  expect(768 / 8).toBe(96);
  expect(((860 + 123) * 1e6 * 2) / 1e9).toBeCloseTo(1.97, 2);
  expect(0.32 / 0.11).toBeCloseTo(2.9, 1);
  expect(0.97 / 0.26).toBeCloseTo(3.7, 1);
  expect(0.34 / 0.07).toBeCloseTo(4.9, 1);
  // the toy: schedule of the P8.7 widget, shapes and sizes
  expect(T).toBe(100);
  expect(ABAR[100]).toBeCloseTo(2.04e-5, 7);
  expect(NCLS).toBe(10);
  expect(embed(10)).toHaveLength(8);
  expect(8 * 11 + (27 * 128 + 128) + (128 * 128 + 128) + (128 * 2 + 2)).toBe(20442);
  expect(N_FRAMES).toBe(103);
  expect(frameInfo(0)).toEqual({ t: 100, done: 0 });
  expect(frameInfo(1)).toEqual({ t: 100, done: 0 });
  expect(frameInfo(2)).toEqual({ t: 99, done: 1 });
  expect(frameInfo(101)).toEqual({ t: 0, done: 100 });
  expect(frameInfo(102)).toEqual({ t: 0, done: 100 });
});

test('P8.11: the browser network, sampler and decoder match PyTorch', () => {
  ref.z.forEach((z, i) => {
    const e = predictNoise(z, ref.t[i], ref.y[i]);
    e.forEach((v, j) => expect(Math.abs(v - ref.eps[i][j])).toBeLessThan(2e-3));
  });
  for (const run of ref.runs) {
    const tr = sample(run.zT, run.zs, run.y, run.s);
    expect(tr.passesPerStep).toBe(run.s === 1 ? 1 : 2);
    expect(tr.zs).toHaveLength(T + 1);
    for (const k of [0, 10, 50, 90, 100]) {
      tr.zs[k].forEach((v, j) => expect(Math.abs(v - run.traj[k][j])).toBeLessThan(2e-2));
    }
    decode(tr.zs[T]).forEach((v, j) => expect(Math.abs(v - run.image[j])).toBeLessThan(2e-2));
  }
  ref.dec_z.forEach((z, i) => decode(z).forEach((v, j) => expect(Math.abs(v - ref.dec[i][j])).toBeLessThan(2e-3)));
});

test('P8.11: guidance changes the chain and the seed makes it reproducible', () => {
  const n = runNoise(1);
  const a = sample(n.zT, n.draws, 7, 3), b = sample(n.zT, n.draws, 7, 1), c = sample(runNoise(1).zT, runNoise(1).draws, 7, 3);
  expect(a.zs[T]).toEqual(c.zs[T]);
  expect(a.zs[T]).not.toEqual(b.zs[T]);
  expect(a.steps[0].epsEmpty).not.toBeNull();
  expect(b.steps[0].epsEmpty).toBeNull();
  expect(runNoise(1).zT).not.toEqual(runNoise(2).zT);
  a.zs.forEach((z) => z.forEach((v) => expect(Number.isFinite(v)).toBe(true)));
  a.steps.forEach((s) => s.z0.forEach((v) => { expect(v).toBeGreaterThanOrEqual(-3.2); expect(v).toBeLessThanOrEqual(3.2); }));
});

test('P8.11: widget stages, step counter, prompt and guidance', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  const get = async (a: string) => (await w.getAttribute(a))!;
  expect(await get('data-frame')).toBe('0');
  expect(await get('data-phase')).toBe('text');
  expect(await get('data-guided')).toBe('true');
  await expect(t(w, 'ldp-stage-1')).toHaveAttribute('data-active', 'true');
  await expect(t(w, 'ldp-stage-2')).toHaveAttribute('data-active', 'true');
  await expect(t(w, 'ldp-stage-3')).toHaveAttribute('data-active', 'false');
  await t(w, 'ldp-step').click();
  expect(await get('data-phase')).toBe('noise');
  await expect(t(w, 'ldp-stage-3')).toHaveAttribute('data-active', 'true');
  await t(w, 'ldp-step').click();
  await t(w, 'ldp-step').click();
  expect(await get('data-phase')).toBe('loop');
  expect(await get('data-done')).toBe('2');
  expect(await get('data-passes')).toBe('4');
  await expect(t(w, 'ldp-counter')).toHaveText('2 of 100');
  await expect(t(w, 'ldp-stage-4')).toHaveAttribute('data-active', 'true');
  await expect(t(w, 'ldp-stage-5')).toHaveAttribute('data-active', 'true');
  await expect(t(w, 'ldp-passes-row')).toContainText('2');
  // guidance off: one pass per step, and the chain restarts
  await t(w, 'ldp-guide').click();
  expect(await get('data-guided')).toBe('false');
  expect(await get('data-frame')).toBe('0');
  await t(w, 'ldp-step').click(); await t(w, 'ldp-step').click(); await t(w, 'ldp-step').click();
  expect(await get('data-passes')).toBe('2');
  // a new prompt restarts and changes the final latent
  const finalA = await get('data-final');
  await t(w, 'ldp-prompt-3').click();
  expect(await get('data-prompt')).toBe('3');
  expect(await get('data-frame')).toBe('0');
  expect(await get('data-final')).not.toBe(finalA);
  await expect(t(w, 'ldp-prompt-3')).toHaveAttribute('aria-pressed', 'true');
  // new noise changes the seed
  await t(w, 'ldp-newnoise').click();
  expect(await get('data-seed')).toBe('2');
  expect(errors).toEqual([]);
});

test('P8.11: slider by keyboard, last frame decodes the final latent', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  const get = async (a: string) => (await w.getAttribute(a))!;
  await t(w, 'ldp-frame').focus();
  await page.keyboard.press('End');
  expect(await get('data-frame')).toBe('102');
  expect(await get('data-phase')).toBe('decode');
  expect(await get('data-t')).toBe('0');
  await expect(t(w, 'ldp-stage-6')).toHaveAttribute('data-active', 'true');
  await expect(t(w, 'ldp-step')).toBeDisabled();
  expect(await get('data-passes')).toBe('200');
  // the widget's last picture is the decoder applied to the seed-1, prompt-7, scale-3 chain of the library code
  const n = runNoise(1);
  const fin = sample(n.zT, n.draws, 7, 3).zs[T];
  const sum = Array.from(decode(fin)).reduce((s, v) => s + v, 0).toFixed(4);
  expect(await get('data-sum')).toBe(sum);
  expect(JSON.parse(await get('data-z'))).toEqual(JSON.parse(await get('data-final')));
  await page.keyboard.press('Home');
  expect(await get('data-frame')).toBe('0');
  expect(await get('data-z')).toBe('');
  await t(w, 'ldp-back').isDisabled();
  expect(errors).toEqual([]);
});

test('P8.11: Play runs to the end, Reset goes back, eight samples appear', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await t(w, 'ldp-play').click();
  await expect.poll(async () => Number(await w.getAttribute('data-frame')), { timeout: 30000 }).toBe(102);
  await t(w, 'ldp-reset').click();
  expect(await w.getAttribute('data-frame')).toBe('0');
  await t(w, 'ldp-gallery-btn').click();
  await expect(t(w, 'ldp-gallery').locator('svg')).toHaveCount(8);
  expect(errors).toEqual([]);
});

test('P8.11: Lite Mode hides Play and keeps Step', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const w = await open(page);
  await expect(t(w, 'ldp-play')).toHaveCount(0);
  await t(w, 'ldp-step').click();
  expect(await w.getAttribute('data-frame')).toBe('1');
});

test('P8.11: an update takes under 300 ms with the CPU slowed 4 times', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'timing is measured at phone size');
  const w = await open(page);
  const client = await page.context().newCDPSession(page);
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ms = await page.evaluate(async () => {
    const worst: number[] = [];
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const q = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
    const input = q('ldp-frame') as unknown as HTMLInputElement;
    const time = async (fn: () => void) => { const t0 = performance.now(); fn(); await frame(); worst.push(performance.now() - t0); };
    for (const v of [30, 90, 60, 102]) await time(() => { input.value = String(v); input.dispatchEvent(new Event('input', { bubbles: true })); });
    await time(() => q('ldp-newnoise').click());      // recomputes the whole chain
    await time(() => q('ldp-prompt-5').click());
    await time(() => q('ldp-guide').click());
    await time(() => q('ldp-step').click());
    await time(() => q('ldp-gallery-btn').click());    // eight chains
    return worst;
  });
  console.log('updates (ms, 4x throttle):', ms.map((v) => Math.round(v)).join(' '));
  expect(Math.max(...ms)).toBeLessThan(300);
  await expect(w).toHaveAttribute('data-prompt', '5');
});

test('P8.11: widget fits a 360 px phone and the Go-deeper box exists', async ({ page }, info) => {
  const w = await open(page);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(info.project.name === 'phone' ? 360 : 1400);
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(sw).toBeLessThanOrEqual(info.project.name === 'phone' ? 360 : 1400);
  await expect(page.locator('summary', { hasText: 'The scale of the latent, and why the code is sampled' })).toHaveCount(1);
});

test('P8.11: Python cells print the numbers the page quotes', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = watchErrors(page);
  await page.goto(URL);
  const expected: [string, string[]][] = [
    ['Step 1: how much smaller is the latent?', ['SD v1 numbers: 786432 -> 16384 (48x)', 'positions: 262144 -> 4096 (64x)', 'attention pairs N*N: 4096 x more', '32     8x8x32      2048   96x']],
    ['Step 2: count the passes', ['50 steps, guidance       100', '1000 steps, guidance    2000', 'latent space: 1638400', 'pixel space : 78643200', '100 passes x 0.1 s = 10 s']],
    ['Step 3: a tiny latent diffusion model', ['2  /32   0.0534', '8  /8    0.0247', '32  /2    0.0027', 'latent spread before scaling: 0.63', 'closest class mean of sample 0: 3']],
  ];
  for (const [title, lines] of expected) {
    const cell = page.locator('.runner', { hasText: title }).first();
    await ready(cell);
    await cell.getByRole('button', { name: /Run/ }).first().click();
    for (const l of lines) await expect(cell).toContainText(l, { timeout: 150_000 });
  }
  expect(errors).toEqual([]);
});
