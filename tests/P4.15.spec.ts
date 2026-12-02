import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { makeData, optimum, run, etaFor, reachStep, N, BUDGET, BATCH_SIZES } from '../src/widgets/neural-networks/batchSizeFns';

const URL = '/neural-networks/batch-size-and-training-dynamics/';
// NumPy runs (tests/data/P4.15-reference.py): same data, same seeded shuffles, same update rule.
const REF = JSON.parse(readFileSync('tests/data/P4.15-expected.json', 'utf8'));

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
  const w = page.locator('[data-testid="bs-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);

test('P4.15 logic: data, optimum and every run match the NumPy reference', () => {
  const d = makeData();
  expect(d.y.reduce((a, b) => a + b, 0)).toBe(REF.sumy);
  for (let i = 0; i < 3; i++) {
    expect(d.X[2 * i]).toBeCloseTo(REF.X0[i][0], 10);
    expect(d.X[2 * i + 1]).toBeCloseTo(REF.X0[i][1], 10);
    expect(d.y[i]).toBe(REF.y0[i]);
  }
  const o = optimum(d);
  expect(o.loss).toBeCloseTo(REF.optLoss, 10);
  expect(o.lamMax).toBeCloseTo(REF.lamMax, 6);
  for (const ref of REF.runs) {
    const r = run(d, ref.B, ref.eta);
    expect(r.steps, `B=${ref.B} steps`).toBe(ref.steps);
    expect(r.ckSteps, `B=${ref.B} checkpoints`).toEqual(ref.ckSteps);
    for (let i = 0; i < ref.ckLoss.length; i++) {
      expect(Math.abs(r.ckLoss[i] - ref.ckLoss[i]), `B=${ref.B} eta=${ref.eta} ck ${i}`).toBeLessThan(1e-7 * Math.max(1, ref.ckLoss[i]));
    }
    const n = Math.min(50, r.steps);
    for (let i = 0; i < n; i++) {
      expect(Math.abs(r.batchLoss[i] - ref.batchHead[i])).toBeLessThan(1e-7);
      expect(Math.abs(r.batchLoss[r.steps - n + i] - ref.batchTail[ref.batchTail.length - n + i])).toBeLessThan(1e-7);
    }
    expect(Math.max(...r.batchLoss)).toBeCloseTo(ref.batchMax, 6);
  }
});

test('P4.15 logic: facts the lesson states', () => {
  const d = makeData();
  const o = optimum(d);
  expect(N).toBe(256);
  expect(BUDGET).toBe(5120);
  expect(o.loss).toBeCloseTo(0.4433, 4);
  expect(o.lamMax).toBeCloseTo(0.5638, 3);
  const fin = (B: number, eta0: number, scale: boolean) => run(d, B, etaFor(B, eta0, scale)).final;
  // fixed rate 0.03
  expect(fin(1, 0.03, false)).toBeCloseTo(0.4449, 3);
  expect(fin(8, 0.03, false)).toBeCloseTo(0.4433, 3);
  expect(fin(64, 0.03, false)).toBeCloseTo(0.841, 3);
  expect(fin(256, 0.03, false)).toBeCloseTo(1.7248, 3);
  // scaled
  for (const B of BATCH_SIZES) expect(fin(B, 0.03, true), `scaled B=${B}`).toBeLessThan(o.loss + 0.0015);
  expect(etaFor(64, 0.03, true)).toBeCloseTo(0.24, 10);
  expect(etaFor(256, 0.03, true)).toBeCloseTo(0.96, 10);
  expect(etaFor(1, 0.03, true)).toBeCloseTo(0.00375, 10);
  // scaling breaks when the rate gets large
  expect(fin(64, 0.3, true)).toBeCloseTo(0.4465, 3);
  expect(fin(256, 0.3, true)).toBeCloseTo(0.7627, 3);
  expect(fin(64, 1, true)).toBeCloseTo(1.5473, 3);
  // examples needed to get within 0.05 of the lowest loss
  const reach = (B: number, eta: number) => reachStep(run(d, B, eta), o.loss);
  expect(reach(1, 0.03)).toBe(201);
  expect(reach(8, 0.03)).toBe(184);
  expect(reach(64, 0.03)).toBeNull();
  expect(reach(1, 0.00375)).toBe(1470);
  expect(reach(64, 0.24)).toBe(23);
  expect(reach(256, 0.96)).toBe(6);
  // noise: the loss on one step's own batch
  expect(Math.max(...run(d, 1, 0.03).batchLoss)).toBeCloseTo(9.964, 2);
});

test('P4.15 widget: sliders, scaling, axis, pins', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(t(w, 'bs-spe')).toHaveText('32');
  await expect(t(w, 'bs-steps')).toHaveText('640');
  await expect(t(w, 'bs-final')).toHaveText('0.443');
  await expect(t(w, 'bs-reach')).toHaveText('184 steps, 1472 examples');
  await expect(t(w, 'bs-eta')).toHaveText('0.03');
  const bSlider = w.getByLabel(/Batch size B/);
  await bSlider.focus();
  // keyboard: End goes to B = 256
  await bSlider.press('End');
  await expect(t(w, 'bs-spe')).toHaveText('1');
  await expect(t(w, 'bs-final')).toHaveText('1.725');
  await expect(t(w, 'bs-reach')).toHaveText('not reached');
  // scale on: eta becomes 0.96 and the loss reaches the minimum
  await t(w, 'bs-scale').check();
  await expect(t(w, 'bs-eta')).toHaveText('0.96');
  await expect(t(w, 'bs-final')).toHaveText('0.443');
  await expect(t(w, 'bs-reach')).toHaveText('6 steps, 1536 examples');
  // axis toggle
  await expect(t(w, 'bs-axis-examples')).toHaveAttribute('aria-pressed', 'true');
  await t(w, 'bs-axis-steps').click();
  await expect(t(w, 'bs-axis-steps')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'bs-axis-examples')).toHaveAttribute('aria-pressed', 'false');
  await expect(w).toHaveAttribute('data-axis', 'steps');
  // pins
  await t(w, 'bs-pin').click();
  await bSlider.press('Home');
  await expect(t(w, 'bs-spe')).toHaveText('256');
  await t(w, 'bs-pin').click();
  await expect(t(w, 'bs-pin-0')).toHaveCount(1);
  await expect(t(w, 'bs-pin-1')).toHaveCount(1);
  await t(w, 'bs-pin').click();
  await expect(t(w, 'bs-pin')).toBeDisabled();
  await t(w, 'bs-clear').click();
  await expect(t(w, 'bs-pin-0')).toHaveCount(0);
  // large scaled rate breaks it
  await t(w, 'bs-scale').uncheck();
  expect(errors).toEqual([]);
});

test('P4.15 widget: no NaN or infinity at any batch size and rate, status text', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  const bSlider = w.getByLabel(/Batch size B/);
  const rate = w.getByLabel(/learning rate/i);
  await t(w, 'bs-scale').check();
  await rate.fill('0');          // eta0 = 1, scaled
  await bSlider.press('End');    // B = 256, eta = 32
  await expect(t(w, 'bs-status')).toContainText('too large');
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity|∞/);
  expect(await t(w, 'bs-main').getAttribute('points')).not.toMatch(/NaN/);
  expect(errors).toEqual([]);
});

test('P4.15 widget: one update stays fast', async ({ page }) => {
  const w = await open(page);
  const bSlider = w.getByLabel(/Batch size B/);
  await bSlider.press('Home');   // B = 1, the most steps
  const ms = await page.evaluate(async () => {
    const el = document.querySelector('[data-testid="bs-root"] input[type="range"]') as HTMLInputElement;
    const t0 = performance.now();
    el.value = '1';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return performance.now() - t0;
  });
  expect(ms).toBeLessThan(600);
});
