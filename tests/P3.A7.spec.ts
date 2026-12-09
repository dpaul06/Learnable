import { test, expect, type Page, type Locator } from '@playwright/test';
import { PRESETS, newtonReference, stats, lineInBox, sigmoid } from '../src/widgets/ml/logisticRegressionFns';
import { PHONE_MS } from './phone-budget';

const URL = '/ml/core-concepts/logistic-regression/';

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
  const w = page.locator('.lr-widget');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (w: Locator, id: string) => parseFloat((await t(w, id).innerText()).replace('−', '-'));
const LAMBDA = (w: Locator) => w.getByRole('slider', { name: 'Penalty λ' });
const ETA = (w: Locator) => w.getByRole('slider', { name: 'Step size η' });

async function trainLong(w: Locator, times = 3) {
  for (let i = 0; i < times; i++) await t(w, 'lr-step10000').click();
}

test('P3.A7: the preset data are what the lesson says', () => {
  const ov = PRESETS.find((p) => p.key === 'ov')!.pts;
  const sep = PRESETS.find((p) => p.key === 'sep')!.pts;
  const xor = PRESETS.find((p) => p.key === 'xor')!.pts;
  expect([ov.length, sep.length, xor.length]).toEqual([24, 16, 16]);
  // reference solutions from a Newton solver (computed independently in NumPy for the lesson: 1.538, 1.103, 0.206)
  const r = newtonReference(ov, 0);
  expect(r.w1).toBeCloseTo(1.538, 3);
  expect(r.w2).toBeCloseTo(1.1032, 3);
  expect(r.b).toBeCloseTo(0.2058, 3);
  expect(stats(ov, r, 0).loss).toBeCloseTo(0.3898, 4);
  const r2 = newtonReference(ov, 0.1);
  expect([r2.w1, r2.w2, r2.b].map((v) => +v.toFixed(3))).toEqual([0.793, 0.670, 0.050]);
  // the boundary helper: x2 = -x1 / 2 passes through the box corners it should
  const seg = lineInBox({ w1: 1, w2: 2, b: 0 }, 0)!;
  expect(Math.abs(seg[0] * 1 + seg[1] * 2)).toBeLessThan(1e-9);
  expect(sigmoid(0)).toBe(0.5);
});

test('P3.A7: the widget loads without errors and starts at the all-zero model', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(t(w, 'lr-w1')).toHaveText('0');
  await expect(t(w, 'lr-loss')).toHaveText('0.6931');
  await expect(t(w, 'lr-acc')).toHaveText('12/24');
  await expect(t(w, 'lr-status')).toContainText('every probability is 0.5');
  await expect(t(w, 'lr-boundary')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('P3.A7: trained weights match the NumPy reference (overlapping data, no penalty, then λ = 0.1)', async ({ page }) => {
  const w = await open(page);
  await trainLong(w, 1);
  expect(await num(w, 'lr-w1')).toBeCloseTo(1.538, 2);
  expect(await num(w, 'lr-w2')).toBeCloseTo(1.103, 2);
  expect(await num(w, 'lr-b')).toBeCloseTo(0.206, 2);
  expect(await num(w, 'lr-loss')).toBeCloseTo(0.3898, 3);
  await expect(t(w, 'lr-acc')).toHaveText('20/24');
  await expect(t(w, 'lr-status')).toContainText('Converged');
  await LAMBDA(w).fill('0.1');
  await trainLong(w, 1);
  expect(await num(w, 'lr-w1')).toBeCloseTo(0.793, 2);
  expect(await num(w, 'lr-w2')).toBeCloseTo(0.67, 2);
  expect(await num(w, 'lr-b')).toBeCloseTo(0.05, 2);
  expect(await num(w, 'lr-loss')).toBeCloseTo(0.426, 3);
  await expect(t(w, 'lr-acc')).toHaveText('19/24');
});

test('P3.A7: one gradient step on the first preset equals the hand formula', async ({ page }) => {
  const w = await open(page);
  await ETA(w).fill('1');
  await t(w, 'lr-step1').click();
  // at w = 0, b = 0 every p = 0.5, so the step is eta * mean((0.5 - y) x)
  const pts = PRESETS[0].pts;
  const g1 = pts.reduce((s, q) => s + (0.5 - q.c) * q.x, 0) / pts.length;
  const g2 = pts.reduce((s, q) => s + (0.5 - q.c) * q.y, 0) / pts.length;
  const gb = pts.reduce((s, q) => s + (0.5 - q.c), 0) / pts.length;
  expect(await num(w, 'lr-w1')).toBeCloseTo(-g1, 3);
  expect(await num(w, 'lr-w2')).toBeCloseTo(-g2, 3);
  expect(await num(w, 'lr-b')).toBeCloseTo(-gb, 3);
});

test('P3.A7: on separable data the weights keep growing and the loss keeps falling; λ stops it', async ({ page }) => {
  const w = await open(page);
  await t(w, 'lr-preset-sep').click();
  await t(w, 'lr-step100').click();
  await expect(t(w, 'lr-acc')).toHaveText('16/16');
  await expect(t(w, 'lr-status')).toContainText('keep growing');
  const n1 = await num(w, 'lr-wnorm'), l1 = await num(w, 'lr-loss');
  await t(w, 'lr-step10000').click();
  const n2 = await num(w, 'lr-wnorm'), l2 = await num(w, 'lr-loss');
  await t(w, 'lr-step10000').click();
  const n3 = await num(w, 'lr-wnorm'), l3 = await num(w, 'lr-loss');
  expect(n2).toBeGreaterThan(n1 + 1);
  expect(n3).toBeGreaterThan(n2 + 0.3); // about ln 10 per tenfold in steps, so 10 000 more steps adds about ln 2
  expect(l2).toBeLessThan(l1);
  expect(l3).toBeLessThan(l2);
  expect(l3).toBeLessThan(0.0001);
  // with a penalty the weights settle at the reference solution
  await LAMBDA(w).fill('0.1');
  await t(w, 'lr-reset').click();
  await trainLong(w, 1);
  expect(await num(w, 'lr-w1')).toBeCloseTo(1.214, 2);
  expect(await num(w, 'lr-w2')).toBeCloseTo(0.873, 2);
  expect(await num(w, 'lr-b')).toBeCloseTo(0.483, 2);
  await expect(t(w, 'lr-status')).toContainText('penalty');
});

test('P3.A7: corners data cannot be separated by a line', async ({ page }) => {
  const w = await open(page);
  await t(w, 'lr-preset-xor').click();
  await trainLong(w, 1);
  await expect(t(w, 'lr-acc')).toHaveText('8/16');
  expect(await num(w, 'lr-loss')).toBeGreaterThan(0.69);
});

test('P3.A7: keyboard: move, flip, remove and choose points', async ({ page }) => {
  const w = await open(page);
  const p0 = t(w, 'lr-pt-0');
  await p0.focus();
  const before = await p0.getAttribute('aria-label');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  const after = await p0.getAttribute('aria-label');
  expect(after).not.toEqual(before);
  expect(before).toMatch(/\(1\.3, [-−]2\.9\)/);
  expect(after).toMatch(/\(1\.5, [-−]2\.9\)/);
  await page.keyboard.press('c');
  await expect(p0).toHaveAttribute('aria-label', /Class 1 point 1/);
  await page.keyboard.press('PageDown');
  await expect(t(w, 'lr-pt-1')).toBeFocused();
  await page.keyboard.press('Delete');
  await expect(w.locator('[data-pi]')).toHaveCount(23);
});

test('P3.A7: adding points by tapping, and the buttons', async ({ page }) => {
  const w = await open(page);
  await t(w, 'lr-mode-add1').click();
  const bg = t(w, 'lr-bg');
  await bg.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForTimeout(400);
  const box = (await bg.boundingBox())!;
  await bg.click({ position: { x: box.width * 0.75, y: box.height * 0.25 } });
  await expect(w.locator('[data-pi]')).toHaveCount(25);
  await t(w, 'lr-mode-drag').click();
  await t(w, 'lr-add0').click();
  await expect(w.locator('[data-pi]')).toHaveCount(26);
  await t(w, 'lr-remove').click();
  await expect(w.locator('[data-pi]')).toHaveCount(25);
});

test('P3.A7: dragging a point moves it and changes the trained answer', async ({ page }) => {
  const w = await open(page);
  await trainLong(w, 1);
  const w1 = await num(w, 'lr-w1');
  const pt = t(w, 'lr-pt-12'); // a class 1 point
  const bg = t(w, 'lr-bg');
  await bg.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForTimeout(400);
  const pb = (await pt.boundingBox())!;
  const bb = (await bg.boundingBox())!;
  await page.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2);
  await page.mouse.down();
  await page.mouse.move(bb.x + bb.width * 0.15, bb.y + bb.height * 0.2, { steps: 5 });
  await page.mouse.up();
  await trainLong(w, 1);
  expect(Math.abs((await num(w, 'lr-w1')) - w1)).toBeGreaterThan(0.05);
});

test('P3.A7: Lite Mode has no animation: one button trains to the end', async ({ page }) => {
  const w = await open(page);
  await expect(t(w, 'lr-play')).toHaveCount(1);
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
  await expect(t(w, 'lr-play')).toHaveCount(0);
  await t(w, 'lr-toend').click();
  await expect(t(w, 'lr-status')).toContainText('Converged');
  expect(await num(w, 'lr-w1')).toBeCloseTo(1.538, 2);
});

test('P3.A7: Play animates and Pause stops it', async ({ page }) => {
  const w = await open(page);
  await t(w, 'lr-play').click();
  await expect.poll(async () => num(w, 'lr-steps')).toBeGreaterThan(50);
  await t(w, 'lr-play').click();
  const s1 = await num(w, 'lr-steps');
  await page.waitForTimeout(300);
  expect(await num(w, 'lr-steps')).toBe(s1);
});

test('P3.A7: one update stays fast (4× CPU throttling)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'throttling needs Chromium');
  const w = await open(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ms = await page.evaluate(async () => {
    const btn = document.querySelector('[data-testid="lr-step100"]') as HTMLButtonElement;
    const t0 = performance.now();
    btn.click();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return performance.now() - t0;
  });
  expect(ms).toBeLessThan(PHONE_MS);
  void w;
});

test('P3.A7: the widget fits a 360 px screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  const box = (await w.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(360);
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(sw).toBeLessThanOrEqual(360);
  const wide = await w.evaluate((el) => [...el.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > 361).length);
  expect(wide).toBe(0);
});

test('P3.A7: the four code cells print the numbers of the lesson', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await page.goto(URL);
  const run = async (title: string) => {
    const c = page.locator('.runner').filter({ hasText: title });
    await ready(c);
    await c.getByRole('button', { name: /Run/ }).click();
    return c.locator('.runner-out');
  };
  let out = await run('fit the six students');
  await expect(out).toContainText('w, b = 1.214 -4.249  loss = 0.413', { timeout: 120_000 });
  await expect(out).toContainText('gradient at 0: -0.5833 0.0');
  await expect(out).toContainText('loss 0 -> 0.6931 -> 0.672');
  await expect(out).toContainText('boundary at x = 3.5  odds per hour = e^w = 3.367');
  await expect(out).toContainText('cross-entropy slope: -0.9933  squared-error slope: -0.0132');
  out = await run('separable data and the L2 penalty');
  await expect(out).toContainText('10000 (7.828, 0.0002)', { timeout: 120_000 });
  await expect(out).toContainText('lambda = 0.1  w after 10000 steps = 1.458');
  out = await run('the loss from the score, and the naive formula');
  await expect(out).toContainText('-1000    1    1000.0000       inf   18.4207', { timeout: 120_000 });
  out = await run("Newton's method against gradient descent");
  await expect(out).toContainText('302 steps', { timeout: 120_000 });
  await expect(out).toContainText('Newton (IRLS): 7 steps');
  expect(errors).toEqual([]);
});
