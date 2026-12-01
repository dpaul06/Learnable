import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fitLine, mse, r2, gradient, lambdaMax } from '../src/widgets/ml/linearRegressionFns';

const URL = '/ml/core-concepts/linear-regression/';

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
  const w = page.locator('.lrf-widget');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (l: Locator) => parseFloat((await l.innerText()).replace('−', '-'));
const press = async (l: Locator, key: string, times: number) => { for (let i = 0; i < times; i++) await l.press(key); };

type Case = { x: number[]; y: number[]; w: number; b: number; mse: number; r2: number };
const cases: Case[] = JSON.parse(readFileSync('tests/data/P3.A2-lstsq-cases.json', 'utf8')).cases;

test('P3.A2: the widget maths equals NumPy lstsq on 30 random point sets', () => {
  expect(cases.length).toBe(30);
  for (const c of cases) {
    const pts = c.x.map((x, i) => ({ x, y: c.y[i] }));
    const f = fitLine(pts);
    expect(f.ok).toBe(true);
    expect(f.w).toBeCloseTo(c.w, 9);
    expect(f.b).toBeCloseTo(c.b, 9);
    expect(mse(pts, f.w, f.b)).toBeCloseTo(c.mse, 9);
    expect(r2(pts, f.w, f.b)!).toBeCloseTo(c.r2, 9);
    // the gradient is zero at the least-squares weights
    const g = gradient(pts, f.w, f.b);
    expect(Math.abs(g[0]) + Math.abs(g[1])).toBeLessThan(1e-9);
  }
});

test('P3.A2: gradient (-10, -4) and Hessian eigenvalue 11.09 for the P0.2 data', () => {
  const pts = [{ x: 1, y: 2 }, { x: 2, y: 3 }, { x: 3, y: 7 }];
  const g = gradient(pts, 1, 0);
  expect(g[0]).toBeCloseTo(-10, 9);
  expect(g[1]).toBeCloseTo(-4, 9);
  expect(lambdaMax(pts)).toBeCloseTo(11.0929402, 6);
});

test('P3.A2: defaults are the P0.2 numbers: w 2.5, b -1, MSE 0.5, R² 0.893', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  expect(await num(t(w, 'lrf-w'))).toBe(2.5);
  expect(await num(t(w, 'lrf-b'))).toBe(-1);
  expect(await num(t(w, 'lrf-mse'))).toBe(0.5);
  expect(await num(t(w, 'lrf-r2'))).toBeCloseTo(0.893, 3);
  await expect(t(w, 'lrf-residual')).toHaveCount(3);
  await expect(t(w, 'lrf-status')).toContainText('2.5');
  await expect(t(w, 'lrf-square')).toHaveCount(0);
  await t(w, 'lrf-squares').check();
  await expect(t(w, 'lrf-square')).toHaveCount(3);
  expect(errors).toEqual([]);
});

test('P3.A2: keyboard moves a point and the fit equals NumPy lstsq (3,6): w 2, b -1/3, MSE 0.2222, R² 0.9231', async ({ page }) => {
  const w = await open(page);
  const p = t(w, 'lrf-point-2');
  await p.focus();
  await press(p, 'ArrowDown', 4);              // (3, 7) -> (3, 6)
  expect(await num(t(w, 'lrf-w'))).toBeCloseTo(2, 3);
  expect(await num(t(w, 'lrf-b'))).toBeCloseTo(-0.333, 3);
  expect(await num(t(w, 'lrf-mse'))).toBeCloseTo(0.222, 3);
  expect(await num(t(w, 'lrf-r2'))).toBeCloseTo(0.923, 3);
  await p.press('Shift+ArrowUp');              // Shift moves four steps (one unit): (3, 7)
  expect(await num(t(w, 'lrf-w'))).toBe(2.5);
});

test('P3.A2: outlier presets give the lesson numbers', async ({ page }) => {
  const w = await open(page);
  await t(w, 'lrf-clean').click();
  expect(await num(t(w, 'lrf-w'))).toBeCloseTo(0.9, 3);
  expect(await num(t(w, 'lrf-b'))).toBeCloseTo(0.55, 3);
  expect(await num(t(w, 'lrf-mse'))).toBeCloseTo(0.033, 3);
  expect(await num(t(w, 'lrf-r2'))).toBeCloseTo(0.986, 3);
  await t(w, 'lrf-outlier').click();
  expect(await num(t(w, 'lrf-w'))).toBeCloseTo(0.257, 3);
  expect(await num(t(w, 'lrf-b'))).toBeCloseTo(1.729, 3);
  expect(await num(t(w, 'lrf-mse'))).toBeCloseTo(1.64, 2);
  expect(await num(t(w, 'lrf-r2'))).toBeCloseTo(0.105, 3);
});

test('P3.A2: add and remove points, limits, and the all-same-x case', async ({ page }) => {
  const w = await open(page);
  await t(w, 'lrf-add').click();
  await expect(t(w, 'lrf-residual')).toHaveCount(4);
  await t(w, 'lrf-remove').click();
  await t(w, 'lrf-remove').click();
  await expect(t(w, 'lrf-residual')).toHaveCount(2);
  await expect(t(w, 'lrf-remove')).toBeDisabled();
  await t(w, 'lrf-reset').click();
  await expect(t(w, 'lrf-residual')).toHaveCount(3);
  // put all x equal: no unique slope, no NaN
  const p0 = t(w, 'lrf-point-0');
  await p0.focus();
  await press(p0, 'ArrowRight', 4);            // x 1 -> 2
  const p2 = t(w, 'lrf-point-2');
  await p2.focus();
  await press(p2, 'ArrowLeft', 4);             // x 3 -> 2
  await expect(t(w, 'lrf-status')).toContainText('same x');
  await expect(t(w, 'lrf-w')).toHaveText('—');
  await expect(t(w, 'lrf-r2')).toHaveText('—');
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity|∞/);
});

test('P3.A2: gradient descent follows the P0.2 trace and diverges above the stable step', async ({ page }) => {
  const w = await open(page);
  await t(w, 'lrf-gd').check();
  await expect(t(w, 'lrf-gd-steps')).toHaveText('0');
  await expect(t(w, 'lrf-grad')).toHaveText('−10, −4');
  await expect(t(w, 'lrf-limit')).toHaveText('0.18');
  await t(w, 'lrf-step1').click();
  expect(await num(t(w, 'lrf-gd-w'))).toBe(1.5);
  expect(await num(t(w, 'lrf-gd-b'))).toBe(0.2);
  expect(await num(t(w, 'lrf-gd-mse'))).toBeCloseTo(1.807, 3);
  await t(w, 'lrf-restart').click();
  await t(w, 'lrf-step10').click();
  expect(await num(t(w, 'lrf-gd-w'))).toBeCloseTo(1.958, 3);
  expect(await num(t(w, 'lrf-gd-mse'))).toBeCloseTo(0.718, 3);
  await t(w, 'lrf-restart').click();
  await t(w, 'lrf-step200').click();
  expect(await num(t(w, 'lrf-gd-w'))).toBeCloseTo(2.446, 3);
  expect(await num(t(w, 'lrf-gd-b'))).toBeCloseTo(-0.876, 3);
  expect(await num(t(w, 'lrf-gd-mse'))).toBeCloseTo(0.502, 3);
  await expect(t(w, 'lrf-gd-line')).toHaveCount(1);
  // far more steps reach the closed-form answer
  for (let i = 0; i < 4; i++) await t(w, 'lrf-step200').click();
  await t(w, 'lrf-step200').click();
  expect(await num(t(w, 'lrf-gd-w'))).toBeCloseTo(2.5, 2);
  await expect(t(w, 'lrf-gd-status')).toContainText('within 0.005');
  // an η above 2/λmax blows up, and the widget says so without showing NaN
  await t(w, 'lrf-restart').click();
  await w.getByRole('slider', { name: /Learning rate/ }).fill('0.19');
  await t(w, 'lrf-step200').click();
  await expect(t(w, 'lrf-gd-status')).toContainText('blown up');
  await expect(t(w, 'lrf-gd-w')).toHaveText('—');
  await expect(t(w, 'lrf-step1')).toBeDisabled();
  expect(await w.innerText()).not.toMatch(/NaN|Infinity|∞/);
  await t(w, 'lrf-restart').click();
  await expect(t(w, 'lrf-step1')).toBeEnabled();
});

test('P3.A2: dragging a point with the mouse moves the line', async ({ page }) => {
  const w = await open(page);
  const pt = t(w, 'lrf-point-2');
  await pt.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const box = await pt.boundingBox();
  if (!box) throw new Error('no box');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 60, { steps: 4 });
  await page.mouse.up();
  expect(await num(t(w, 'lrf-w'))).toBeLessThan(2.5);
  expect(await num(t(w, 'lrf-mse'))).toBeLessThan(0.5);
});

test('P3.A2: the widget fits a 360 px phone and shows no overflow', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const w = await open(page);
  await t(w, 'lrf-gd').check();
  await t(w, 'lrf-squares').check();
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(0);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(360);
});
