import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import {
  condProbs, bitsPerPixel, independentBits, sum, heldOut, scramble, generate, N_HELD, LABELS, indicesOf, probOf,
} from '../src/widgets/generative/madeFns';
import {
  K, layerForward, layerInverse, logDensity, stageLogDensity, atStage, gaussianDraws, densityGrid,
} from '../src/widgets/generative/flowFns';

const URL = '/generative/autoregressive-image-models-and-flows/';
const ref = JSON.parse(readFileSync('tests/data/P8.6-reference.json', 'utf8')) as {
  cases: { index: number; x: string; p: number[]; bits: number }[]; mean_test_bits: number; mean_scrambled_bits: number;
};
const fref = JSON.parse(readFileSync('tests/data/P8.6-flow-reference.json', 'utf8')) as {
  x: [number, number]; z: [number, number]; logdets: number[]; logp: number;
}[];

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

// ---------- numbers quoted by the lesson ----------
const pDark = (ctx: number[]) => (ctx.length === 0 ? 0.5 : 0.15 + 0.7 * (ctx.reduce((a, b) => a + b, 0) / ctx.length));
const imageProb = (x: number[]) => x.reduce((p, v, i) => { const q = pDark(x.slice(0, i)); return p * (v === 1 ? q : 1 - q); }, 1);

test('P8.6: the numbers the lesson quotes', () => {
  expect(imageProb([1, 1, 1, 1])).toBeCloseTo(0.3071, 4);
  expect(-Math.log2(imageProb([1, 1, 1, 1]))).toBeCloseTo(1.7034, 4);
  expect(-Math.log2(imageProb([1, 1, 1, 1])) / 4).toBeCloseTo(0.4258, 4);
  expect(imageProb([1, 0, 1, 0])).toBeCloseTo(0.0144, 4);
  expect(-Math.log2(imageProb([1, 0, 1, 0]))).toBeCloseTo(6.1203, 4);
  expect(-Math.log2(imageProb([1, 0, 1, 0])) / 4).toBeCloseTo(1.5301, 4);
  expect(imageProb([1, 1, 0, 0])).toBeCloseTo(0.0244, 4);
  expect(-Math.log2(imageProb([1, 1, 0, 0]))).toBeCloseTo(5.3548, 4);
  expect(-Math.log2(imageProb([1, 1, 0, 0])) / 4).toBeCloseTo(1.3387, 4);
  let total = 0;
  for (let b = 0; b < 16; b++) total += imageProb([b >> 3 & 1, b >> 2 & 1, b >> 1 & 1, b & 1]);
  expect(total).toBeCloseTo(1, 12);
  // quiz 1
  expect(-Math.log2(0.5 * 0.8 * 0.5 * 0.25)).toBeCloseTo(4.3219, 4);
  expect(-Math.log2(0.5) - Math.log2(0.8) - Math.log2(0.5) - Math.log2(0.25)).toBeCloseTo(4.3219, 4);
  // counts
  expect(3 * 32 * 32).toBe(3072);
  expect(3072 * 256).toBe(786432);
  expect(3072 ** 2).toBe(9437184);
  expect(3072 ** 3 / 1e10).toBeCloseTo(2.899, 3);
  expect(3072 * 0.01).toBeCloseTo(30.72, 8);
  expect(2 ** 63 / 1e18).toBeCloseTo(9.223, 3);
  expect(16 * 16 * 3).toBe(768);
  expect(768 * 256).toBe(196608);
  // 1-D change of variables
  const pz = (u: number) => Math.exp(-0.5 * u * u) / Math.sqrt(2 * Math.PI);
  expect(pz(Math.log(2))).toBeCloseTo(0.3137, 4);
  expect(pz(Math.log(2)) / 2).toBeCloseTo(0.1569, 4);
  expect(pz(0) / 2).toBeCloseTo(0.1995, 4);
  // coupling toy: x = (0.5, 1), s = 0.4a, t = 1 - a
  const xa = 0.5, xb = 1.0, s = 0.4 * xa, tt = 1 - xa;
  const yb = xb * Math.exp(s) + tt;
  expect(yb).toBeCloseTo(1.7214, 4);
  expect((yb - tt) * Math.exp(-s)).toBeCloseTo(1.0, 10);
  const dyb_dxa = xb * Math.exp(s) * 0.4 - 1;
  expect(dyb_dxa).toBeCloseTo(-0.5114, 4);
  expect(Math.exp(s)).toBeCloseTo(1.2214, 4);
  const lnN = -0.5 * (xa * xa + yb * yb) - Math.log(2 * Math.PI);
  expect(lnN).toBeCloseTo(-3.4445, 4);
  expect(lnN + s).toBeCloseTo(-3.2445, 4);
  // exercise 4: x = (1, 2)
  expect(2 * Math.exp(0.4)).toBeCloseTo(2.9836, 4);
  expect(2.9836 * Math.exp(-0.4)).toBeCloseTo(2.0, 3);
  // two moons: 256 levels, bits
  expect(Math.log2(256)).toBe(8);
});

// ---------- the autoregressive model ----------
test('P8.6: the browser model matches PyTorch', () => {
  ref.cases.forEach((c) => {
    const x = Array.from(c.x, Number);
    expect(heldOut(c.index)).toEqual(x);
    const p = condProbs(x);
    p.forEach((v, j) => expect(Math.abs(v - c.p[j])).toBeLessThan(2e-3));
    expect(sum(bitsPerPixel(x))).toBeCloseTo(c.bits, 1);
  });
  expect(N_HELD).toBe(360);
  expect(LABELS.length).toBe(360);
  expect(indicesOf(3).length).toBe(28);
  const real = Array.from({ length: N_HELD }, (_, i) => heldOut(i));
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  expect(mean(real.map((x) => sum(bitsPerPixel(x))))).toBeCloseTo(ref.mean_test_bits, 1);          // 25.32
  expect(mean(real.map((x) => sum(independentBits(x))))).toBeGreaterThan(36);
  expect(mean(real.map((x) => sum(independentBits(x))))).toBeLessThan(36.9);
  const scr = real.map((x, i) => sum(bitsPerPixel(scramble(x, i + 1))));
  expect(mean(scr)).toBeGreaterThan(125);
  expect(mean(scr)).toBeLessThan(146);
  expect(mean(real.map((x) => x.reduce((a, b) => a + b, 0)))).toBeGreaterThan(18);
  // the dark share of a held-out digit is unchanged by scrambling
  expect(scramble(real[0], 5).reduce((a, b) => a + b, 0)).toBe(real[0].reduce((a, b) => a + b, 0));
});

test('P8.6: output d never depends on pixels at or after d', () => {
  const x = heldOut(7);
  const p0 = condProbs(x);
  for (const d of [0, 1, 5, 20, 33, 63]) {
    const y = x.slice();
    for (let i = d; i < 64; i++) y[i] = 1 - y[i];            // change pixel d and everything after it
    const p1 = condProbs(y);
    for (let j = 0; j <= d; j++) expect(p1[j]).toBeCloseTo(p0[j], 12);
  }
  // but a change before d does change output d for most d (the model reads the past)
  const y = x.slice(); y[10] = 1 - y[10];
  const moved = condProbs(y).filter((v, j) => j > 10 && Math.abs(v - p0[j]) > 1e-6).length;
  expect(moved).toBeGreaterThan(20);
  // generation: the same seed gives the same image; copied rows are kept
  const g1 = generate(3), g2 = generate(3), g3 = generate(4);
  expect(g1.x).toEqual(g2.x);
  expect(g1.x).not.toEqual(g3.x);
  expect(g1.bits.length).toBe(64);
  const given = heldOut(2).slice(0, 16);
  const g4 = generate(3, given);
  expect(g4.x.slice(0, 16)).toEqual(given);
  expect(g4.bits.length).toBe(48);
  expect(probOf(0.3, 1)).toBeCloseTo(0.3, 12);
  expect(probOf(0.3, 0)).toBeCloseTo(0.7, 12);
});

async function open(page: Page, id: string) {
  await page.goto(URL);
  const w = page.locator(`[data-testid="${id}"]`);
  await ready(w);
  return w;
}

test('P8.6: the pixel widget steps, finishes, resets and scores', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page, 'arp-root');
  const pos = async () => Number(await w.getAttribute('data-pos'));
  expect(await pos()).toBe(0);
  await t(w, 'arp-step').click();
  expect(await pos()).toBe(1);
  await expect(t(w, 'arp-last')).toBeVisible();
  await t(w, 'arp-step').click();
  await t(w, 'arp-step').click();
  expect(await pos()).toBe(3);
  // the displayed total is the sum of the per-pixel costs
  const img = (await w.getAttribute('data-img'))!;
  const total = Number(await w.getAttribute('data-total'));
  const bits = bitsPerPixel(Array.from(img, Number)).slice(0, 3);
  expect(total).toBeCloseTo(sum(bits), 3);
  // Finish draws the same image as generate() with the same seed
  await t(w, 'arp-finish').click();
  expect(await pos()).toBe(64);
  const done = Array.from((await w.getAttribute('data-img'))!, Number);
  expect(done).toEqual(generate(1).x);
  expect(Number(await w.getAttribute('data-total'))).toBeCloseTo(sum(generate(1).bits), 3);
  await expect(t(w, 'arp-readout')).toContainText('All 64 pixels are known');
  // Reset
  await t(w, 'arp-reset').click();
  expect(await pos()).toBe(0);
  // a new seed gives another picture
  await t(w, 'arp-seed').fill('2');
  await t(w, 'arp-finish').click();
  expect(Array.from((await w.getAttribute('data-img'))!, Number)).toEqual(generate(2).x);
  // copied rows: start after the rows, keep them
  await t(w, 'arp-rows').fill('3');
  expect(await pos()).toBe(24);
  const given = heldOut(indicesOf(3)[0]).slice(0, 24);
  expect(Array.from((await w.getAttribute('data-img'))!, Number).slice(0, 24)).toEqual(given);
  await t(w, 'arp-finish').click();
  expect(Array.from((await w.getAttribute('data-img'))!, Number)).toEqual(generate(2, given).x);
  // scoring: real digit and scrambled copy of it
  const real = Array.from((await w.getAttribute('data-real'))!, Number);
  const scr = Array.from((await w.getAttribute('data-scr'))!, Number);
  expect(real).toEqual(heldOut(indicesOf(3)[0]));
  expect(scr).toEqual(scramble(real, 2 + 1000));
  expect(Number(await w.getAttribute('data-realbits'))).toBeCloseTo(sum(bitsPerPixel(real)), 3);
  expect(Number(await w.getAttribute('data-scrbits'))).toBeCloseTo(sum(bitsPerPixel(scr)), 3);
  expect(Number(await w.getAttribute('data-scrbits'))).toBeGreaterThan(Number(await w.getAttribute('data-realbits')));
  expect(Number(await w.getAttribute('data-indreal'))).toBeCloseTo(sum(independentBits(real)), 3);
  await expect(t(w, 'arp-realbits')).toContainText('bits');
  // another example and another digit
  await t(w, 'arp-next').click();
  await expect(t(w, 'arp-desc')).toContainText('example 2');
  await t(w, 'arp-digit').selectOption('7');
  await expect(t(w, 'arp-desc')).toContainText('digit 7');
  expect(await pos()).toBe(24);
  expect(errors).toEqual([]);
});

test('P8.6: Play runs by itself, pauses, and is hidden in Lite Mode', async ({ page }) => {
  const w = await open(page, 'arp-root');
  const pos = async () => Number(await w.getAttribute('data-pos'));
  await t(w, 'arp-play').click();
  await expect(t(w, 'arp-play')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(pos, { timeout: 5000 }).toBeGreaterThan(3);
  await t(w, 'arp-play').click();
  const p1 = await pos();
  await page.waitForTimeout(400);
  expect(await pos()).toBe(p1);
  // focus stays on a usable control
  await expect(t(w, 'arp-play')).toBeFocused();
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
  await expect(t(w, 'arp-play')).toHaveCount(0);
  await t(w, 'arp-step').click();
  expect(await pos()).toBe(p1 + 1);
});

test('P8.6: the pixel widget works by keyboard and the bars add up to 1', async ({ page }) => {
  const w = await open(page, 'arp-root');
  await t(w, 'arp-step').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  expect(Number(await w.getAttribute('data-pos'))).toBe(2);
  const p = Number(await w.getAttribute('data-p'));
  expect(p).toBeGreaterThan(0);
  expect(p).toBeLessThan(1);
  const bars = await t(w, 'arp-bars').getAttribute('aria-label');
  expect(bars).toMatch(/dark 0\.\d\d, light 0\.\d\d/);
  await t(w, 'arp-rows').focus();
  await page.keyboard.press('ArrowRight');
  expect(Number(await w.getAttribute('data-pos'))).toBe(8);
});

// ---------- the flow ----------
test('P8.6: the flow matches PyTorch, inverts, and has the right log-determinant', () => {
  expect(K).toBe(6);
  fref.forEach((r) => {
    const d = logDensity(r.x);
    expect(Math.abs(d.logp - r.logp)).toBeLessThan(2e-3 * Math.max(1, Math.abs(r.logp) / 10));
    d.logdets.forEach((v, k) => expect(Math.abs(v - r.logdets[k])).toBeLessThan(2e-3));
    d.z.forEach((v, k) => expect(Math.abs(v - r.z[k])).toBeLessThan(5e-3));
  });
  // round trip through every layer, and the log-det of each layer against a numerical Jacobian
  const p: [number, number] = [0.3, -0.8];
  for (let k = 0; k < K; k++) {
    const f = layerForward(k, p);
    const back = layerInverse(k, f.y);
    expect(back[0]).toBeCloseTo(p[0], 9);
    expect(back[1]).toBeCloseTo(p[1], 9);
    const e = 1e-6;
    const col = (i: number) => {
      const a: [number, number] = [p[0], p[1]], b: [number, number] = [p[0], p[1]];
      a[i] += e; b[i] -= e;
      const fa = layerForward(k, a).y, fb = layerForward(k, b).y;
      return [(fa[0] - fb[0]) / (2 * e), (fa[1] - fb[1]) / (2 * e)];
    };
    const c0 = col(0), c1 = col(1);
    expect(Math.log(Math.abs(c0[0] * c1[1] - c1[0] * c0[1]))).toBeCloseTo(f.logdet, 5);
  }
  // stage 0 is the Gaussian itself; stage K is the full model; stages agree with atStage
  const z: [number, number] = [0.4, -1.1];
  expect(stageLogDensity(z, 0).logp).toBeCloseTo(-0.5 * (0.16 + 1.21) - Math.log(2 * Math.PI), 10);
  const x = atStage(z, K);
  const lp = logDensity(x);
  expect(lp.z[0]).toBeCloseTo(z[0], 6);
  expect(lp.z[1]).toBeCloseTo(z[1], 6);
  expect(stageLogDensity(x, K).logp).toBeCloseTo(lp.logp, 10);
  // the density at every stage integrates to about 1 over the box
  for (const [stage, low] of [[0, 0.98], [1, 0.9], [2, 0.8], [3, 0.8], [4, 0.8], [5, 0.9], [6, 0.97]]) {
    const n = 56, lim = 3;
    const g = densityGrid(stage, n, lim);
    const cell = (2 * lim / n) ** 2;
    const mass = g.reduce((a, b) => a + b, 0) * cell;
    expect(mass, `stage ${stage}`).toBeGreaterThan(low);
    expect(mass, `stage ${stage}`).toBeLessThan(1.02);
  }
  expect(gaussianDraws(1, 5)).toEqual(gaussianDraws(1, 5));
  expect(gaussianDraws(1, 5)).not.toEqual(gaussianDraws(2, 5));
});

test('P8.6: the flow widget changes stage, moves the probe and adds up the terms', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page, 'fcs-root');
  await expect(t(w, 'fcs-pt')).toHaveCount(250);
  const stage = async () => Number(await w.getAttribute('data-stage'));
  const probe = async () => JSON.parse((await w.getAttribute('data-probe'))!) as [number, number];
  expect(await stage()).toBe(0);
  const p0 = await probe();
  expect(Number(await w.getAttribute('data-logp'))).toBeCloseTo(stageLogDensity(p0, 0).logp, 4);
  const before = await t(w, 'fcs-pt').first().evaluate((e) => e.outerHTML);
  await t(w, 'fcs-stage').focus();
  await page.keyboard.press('End');
  expect(await stage()).toBe(6);
  const after = await t(w, 'fcs-pt').first().evaluate((e) => e.outerHTML);
  expect(after).not.toBe(before);
  const info = stageLogDensity(p0, 6);
  expect(Number(await w.getAttribute('data-logp'))).toBeCloseTo(info.logp, 4);
  expect(Number(await w.getAttribute('data-sumld'))).toBeCloseTo(info.logdets.reduce((a, b) => a + b, 0), 4);
  await expect(t(w, 'fcs-readout')).toContainText('ln p =');
  // the readout says base term + log-scales = log-density
  expect(info.logpz + info.logdets.reduce((a, b) => a + b, 0)).toBeCloseTo(info.logp, 10);
  // keyboard moves the probe
  await t(w, 'fcs-probe').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+ArrowUp');
  const p1 = await probe();
  expect(p1[0]).toBeCloseTo(p0[0] + 0.1, 6);
  expect(p1[1]).toBeCloseTo(p0[1] + 0.5, 6);
  expect(Number(await w.getAttribute('data-logp'))).toBeCloseTo(stageLogDensity(p1, 6).logp, 4);
  // training points can be hidden, noise can be redrawn
  await t(w, 'fcs-showdata').uncheck();
  await t(w, 'fcs-redraw').click();
  await expect(t(w, 'fcs-pt')).toHaveCount(250);
  expect(Number(await w.getAttribute('data-url'))).toBe(1);
  expect(errors).toEqual([]);
});
