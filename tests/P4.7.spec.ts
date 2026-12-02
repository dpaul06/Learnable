import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { DEFAULT, backward, nudge, WEIGHTS, gradOf } from '../src/widgets/neural-networks/backpropIntuitionFns';

const URL = '/neural-networks/backpropagation-intuition/';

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
  const w = page.locator('[data-testid="bb-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = (s: string) => parseFloat(s.replace('−', '-').replace(/[^0-9.\-]/g, '') || 'NaN');
const lastNum = (s: string) => num(s.split('=').pop()!.trim());
async function click(l: Locator) {
  await l.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await l.click();
}

type Case = { p: Record<string, number>; out: Record<string, number> };
const cases = JSON.parse(readFileSync('tests/data/P4.7-expected.json', 'utf8')) as Case[];

test('P4.7: the widget functions equal the NumPy reference on seven parameter sets', () => {
  for (const c of cases) {
    const g = backward(c.p as typeof DEFAULT) as Record<string, number>;
    for (const [k, v] of Object.entries(c.out)) expect(g[k], k).toBeCloseTo(v, 9);
  }
});

test('P4.7: the nudge function approaches gradient x eps as eps shrinks', () => {
  for (const k of WEIGHTS) {
    const g = gradOf(backward(DEFAULT), k);
    let prev = Infinity;
    for (const eps of [0.1, 0.01, 0.001, 0.0001]) {
      const r = nudge(DEFAULT, k, eps);
      const err = Math.abs(r.delta - g * eps);
      expect(err, `${k} ${eps}`).toBeLessThan(prev + 1e-15);
      prev = err;
    }
    expect(prev).toBeLessThan(1e-6);
  }
});

test('P4.7: the lesson numbers', () => {
  const g = backward(DEFAULT);
  expect(g.L).toBeCloseTo(2.8149, 4);
  expect(g.gyhat).toBeCloseTo(-3.3555, 4);
  expect(g.gv2).toBeCloseTo(-2.5788, 4);
  expect(g.gw22).toBeCloseTo(1.7908, 4);
  expect(g.gx1).toBeCloseTo(0.2979, 4);
  expect(Math.abs(g.gw22)).toBeGreaterThan(Math.abs(g.gv1));
  const n = nudge(DEFAULT, 'w11', 0.01);
  expect(n.after).toBeCloseTo(2.8065, 4);
  expect(n.delta).toBeCloseTo(-0.0084, 4);
  const v = nudge(DEFAULT, 'v2', 0.1);
  expect(v.delta).toBeCloseTo(-0.252, 3);
  expect(v.predicted).toBeCloseTo(-0.2579, 4);
  const z = backward({ ...DEFAULT, v2: 0 });
  expect(Math.abs(z.gw21)).toBe(0);
  expect(z.gv2).toBeCloseTo(-0.8069, 4);
  // one gradient-descent step, eta 0.1
  const lr = 0.1;
  const q = { ...DEFAULT } as Record<string, number>;
  for (const k of WEIGHTS) q[k] = DEFAULT[k] - lr * gradOf(g, k);
  expect(backward(q as typeof DEFAULT).L).toBeCloseTo(1.376, 3);
});

test('P4.7 widget: every displayed value equals the reference, step by step', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  const ref = cases[0].out;
  await expect(t(w, 'bb-val-h1')).toHaveText('?');
  const step = t(w, 'bb-step');
  for (let k = 0; k < 4; k++) await click(step);
  expect(lastNum(await t(w, 'bb-val-h1').textContent().then((s) => s ?? ""))).toBeCloseTo(ref.h1, 2);
  expect(lastNum(await t(w, 'bb-val-h2').textContent().then((s) => s ?? ""))).toBeCloseTo(ref.h2, 2);
  expect(lastNum(await t(w, 'bb-val-yhat').textContent().then((s) => s ?? ""))).toBeCloseTo(ref.yhat, 2);
  expect(lastNum(await t(w, 'bb-val-L').textContent().then((s) => s ?? ""))).toBeCloseTo(ref.L, 2);
  await expect(t(w, 'bb-g-w11')).toHaveText('—');
  for (let k = 0; k < 5; k++) await click(step);
  for (const k of WEIGHTS) expect(num(await t(w, `bb-g-${k}`).textContent().then((s) => s ?? "")), k).toBeCloseTo(ref[`g${k}`], 3);
  expect(lastNum(await t(w, 'bb-grad-yhat').textContent().then((s) => s ?? ""))).toBeCloseTo(ref.gyhat, 2);
  expect(lastNum(await t(w, 'bb-grad-h1').textContent().then((s) => s ?? ""))).toBeCloseTo(ref.gz1, 2);
  expect(lastNum(await t(w, 'bb-grad-x1').textContent().then((s) => s ?? ""))).toBeCloseTo(ref.gx1, 2);
  // focus stays on the pressed button, also at the end
  await expect(step).toBeFocused();
  await step.click({ force: true }); // aria-disabled at the end: pressing it must do nothing and keep focus
  await expect(step).toBeFocused();
  expect(errors).toEqual([]);
});

test('P4.7 widget: nudge test agrees with gradient x eps, and asks for the backward pass first', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await click(t(w, 'bb-nudge'));
  await expect(t(w, 'bb-nudge-out')).toContainText('Finish the backward pass first');
  await click(t(w, 'bb-play'));
  await expect(t(w, 'bb-g-w22')).not.toHaveText('—', { timeout: 20_000 });
  await click(t(w, 'bb-row-v2'));
  await click(t(w, 'bb-eps-0.1'));
  await click(t(w, 'bb-nudge'));
  expect(num(await t(w, 'bb-delta').textContent().then((s) => s ?? ""))).toBeCloseTo(-0.252, 3);
  expect(num(await t(w, 'bb-pred').textContent().then((s) => s ?? ""))).toBeCloseTo(-0.2579, 3);
  await click(t(w, 'bb-eps-0.001'));
  await expect(t(w, 'bb-delta')).toHaveCount(0); // a changed setting clears the old result
  await click(t(w, 'bb-nudge'));
  expect(num(await t(w, 'bb-delta').textContent().then((s) => s ?? ""))).toBeCloseTo(-0.0026, 4);
  expect(errors).toEqual([]);
});

test('P4.7 widget: a slider changes the blame live, and v2 = 0 blocks the blame to hidden unit 2', async ({ page }) => {
  const w = await open(page);
  await click(t(w, 'bb-play'));
  await expect(t(w, 'bb-g-w22')).not.toHaveText('—', { timeout: 20_000 });
  const before = num(await t(w, 'bb-g-v2').textContent().then((s) => s ?? ""));
  const slider = w.getByLabel('Output weight v₂');
  await slider.evaluate((e: HTMLInputElement) => { e.value = '0'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  expect(num(await t(w, 'bb-g-v2').textContent().then((s) => s ?? ""))).not.toBeCloseTo(before, 2);
  expect(num(await t(w, 'bb-g-w21').textContent().then((s) => s ?? ""))).toBeCloseTo(0, 6);
  expect(num(await t(w, 'bb-g-w22').textContent().then((s) => s ?? ""))).toBeCloseTo(0, 6);
  await click(t(w, 'bb-reset'));
  await expect(t(w, 'bb-w-v2')).toHaveText('−1.5');
});

test('P4.7 widget: Lite Mode shows the finished result at once, without moving dashes', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const w = await open(page);
  await expect(t(w, 'bb-play')).toHaveText('Show all');
  await click(t(w, 'bb-play'));
  await expect(t(w, 'bb-g-w22')).toHaveText('1.791');
  await expect(w.locator('.flow')).toHaveCount(0);
});

test('P4.7 widget: no overlapping labels, nothing wider than the screen', async ({ page }) => {
  const w = await open(page);
  await click(t(w, 'bb-play'));
  await expect(t(w, 'bb-g-w22')).not.toHaveText('—', { timeout: 20_000 });
  const boxes = await w.locator('svg .elabel, svg .node').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
  for (let a = 0; a < boxes.length; a++) for (let b = a + 1; b < boxes.length; b++) {
    const [A, B] = [boxes[a], boxes[b]];
    const overlap = A[0] < B[2] - 1 && B[0] < A[2] - 1 && A[1] < B[3] - 1 && B[1] < A[3] - 1;
    expect(overlap, `boxes ${a} and ${b}`).toBe(false);
  }
  const box = await w.boundingBox();
  const vw = page.viewportSize()!.width;
  expect(box!.x + box!.width).toBeLessThanOrEqual(vw + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});

test('P4.7 widget: dark mode keeps the text readable', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-theme', 'dark'));
  const w = await open(page);
  await click(t(w, 'bb-play'));
  await expect(t(w, 'bb-g-w22')).not.toHaveText('—', { timeout: 20_000 });
  await expect(t(w, 'bb-explain')).toBeVisible();
});
