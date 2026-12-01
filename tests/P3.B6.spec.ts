import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fitSvm, PRESETS } from '../src/widgets/ml/svmFns';

const URL = '/ml/classic-algorithms/support-vector-machines/';
const C_LIST = [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 100, 1e6];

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
  const w = page.locator('.svm-widget');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (l: Locator) => parseFloat((await l.innerText()).replace('−', '-'));
const press = async (l: Locator, key: string, times: number) => { for (let i = 0; i < times; i++) await l.press(key); };
const setC = async (w: Locator, idx: number) => {
  await w.locator('input[type="range"]').evaluate((el, v) => {
    const i = el as HTMLInputElement;
    i.value = String(v);
    i.dispatchEvent(new Event('input', { bubbles: true }));
  }, idx);
};

type Case = { name: string; ci: number; pts: [number, number, number][]; w: number[]; b: number; margin: number; nsv: number; obj: number; nviol: number; nwrong: number };
const cases: Case[] = JSON.parse(readFileSync('tests/data/P3.B6-expected.json', 'utf8')).cases;

test('P3.B6: the widget solver equals scikit-learn SVC on 63 stored cases', () => {
  expect(cases.length).toBe(63);
  for (const c of cases) {
    const pts = c.pts.map(([x, y, k]) => ({ x, y, c: k as 1 | -1 }));
    const f = fitSvm(pts, C_LIST[c.ci]);
    const tag = `${c.name} C=${C_LIST[c.ci]}`;
    expect(f.ok, tag).toBe(true);
    expect(f.w[0], tag).toBeCloseTo(c.w[0], 4);
    expect(f.w[1], tag).toBeCloseTo(c.w[1], 4);
    expect(f.b, tag).toBeCloseTo(c.b, 3);
    if (c.margin < 1e4) expect(f.margin, tag).toBeCloseTo(c.margin, 3);   // w is zero in a few small-C cases: the width is then meaningless
    expect(f.objective / Math.max(1, c.obj), tag).toBeCloseTo(c.obj / Math.max(1, c.obj), 3);
    expect(f.xi.filter((v) => v > 1e-6).length, tag).toBe(c.nviol);
  }
});

test('P3.B6: worked example numbers and multipliers', () => {
  const f = fitSvm(PRESETS.worked.pts, 1e6);
  expect(f.w[0]).toBeCloseTo(1, 6);
  expect(f.w[1]).toBeCloseTo(0, 6);
  expect(f.b).toBeCloseTo(-3, 6);
  expect(f.margin).toBeCloseTo(2, 6);
  expect(f.alpha.map((a) => Math.round(a * 1000) / 1000)).toEqual([0, 0, 0.5, 0.375, 0.125, 0]);
  const one = fitSvm(PRESETS.oned.pts, 1e6);
  expect(one.w[0]).toBeCloseTo(1, 6);
  expect(one.b).toBeCloseTo(-1, 6);
  expect(one.alpha.map((a) => Math.round(a * 1000) / 1000)).toEqual([0.5, 0.5, 0]);
});

test('P3.B6: defaults are the worked example', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  expect(await num(t(w, 'svm-w1'))).toBe(1);
  expect(await num(t(w, 'svm-w2'))).toBe(0);
  expect(await num(t(w, 'svm-b'))).toBe(-3);
  expect(await num(t(w, 'svm-margin'))).toBe(2);
  expect(await num(t(w, 'svm-nsv'))).toBe(3);
  await expect(t(w, 'svm-sv')).toHaveCount(3);
  await expect(t(w, 'svm-slack')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('P3.B6: moving a non-support point changes nothing; moving a support vector does (keyboard)', async ({ page }) => {
  const w = await open(page);
  const far = t(w, 'svm-point-5');                 // (5, 2)
  await far.focus();
  await press(far, 'ArrowRight', 4);
  await press(far, 'ArrowUp', 4);
  expect(await num(t(w, 'svm-w1'))).toBe(1);
  expect(await num(t(w, 'svm-b'))).toBe(-3);
  const sv = t(w, 'svm-point-2');                  // (2, 1) -> (1.5, 1)
  await sv.focus();
  await press(sv, 'ArrowLeft', 2);
  expect(await num(t(w, 'svm-w1'))).toBeCloseTo(0.8, 3);
  expect(await num(t(w, 'svm-b'))).toBeCloseTo(-2.2, 3);
  expect(await num(t(w, 'svm-margin'))).toBeCloseTo(2.5, 3);
});

test('P3.B6: stray point and the C slider give the lesson numbers', async ({ page }) => {
  const w = await open(page);
  await t(w, 'svm-preset-stray').click();
  expect(await num(t(w, 'svm-w1'))).toBeCloseTo(4, 3);
  expect(await num(t(w, 'svm-b'))).toBeCloseTo(-15, 3);
  expect(await num(t(w, 'svm-margin'))).toBeCloseTo(0.5, 3);
  await setC(w, 4);                                 // C = 1
  expect(await num(t(w, 'svm-margin'))).toBeCloseTo(2, 3);
  expect(await num(t(w, 'svm-nviol'))).toBe(1);
  expect(await num(t(w, 'svm-nwrong'))).toBe(1);
  expect(await num(t(w, 'svm-obj'))).toBeCloseTo(2, 3);
  await expect(t(w, 'svm-slack')).toHaveCount(1);
  await setC(w, 1);                                 // C = 0.1
  expect(await num(t(w, 'svm-margin'))).toBeCloseTo(3.921, 3);
  expect(await num(t(w, 'svm-nviol'))).toBe(4);
});

test('P3.B6: overlapping data has no hard margin; P1.F7 points; add and remove', async ({ page }) => {
  const w = await open(page);
  await t(w, 'svm-preset-overlap').click();
  await expect(t(w, 'svm-status')).toContainText('cannot be separated');
  await setC(w, 4);
  expect(await num(t(w, 'svm-margin'))).toBeCloseTo(2, 3);
  expect(await num(t(w, 'svm-nwrong'))).toBe(2);
  await t(w, 'svm-preset-oned').click();
  await setC(w, 9);
  expect(await num(t(w, 'svm-w1'))).toBeCloseTo(1, 3);
  expect(await num(t(w, 'svm-b'))).toBeCloseTo(-1, 3);
  expect(await num(t(w, 'svm-nsv'))).toBe(2);
  await t(w, 'svm-preset-worked').click();
  await t(w, 'svm-add-pos').click();
  await expect(w.locator('[data-testid^="svm-point-"]')).toHaveCount(7);
  await t(w, 'svm-remove').click();
  await t(w, 'svm-remove').click();
  await expect(w.locator('[data-testid^="svm-point-"]')).toHaveCount(5);
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity|∞/);
});

test('P3.B6: one class only shows a message, no NaN', async ({ page }) => {
  const w = await open(page);
  for (let i = 0; i < 3; i++) await t(w, 'svm-remove').click();   // the worked preset lists the three -1 points first
  await expect(t(w, 'svm-status')).toContainText('Both classes');
  expect(await t(w, 'svm-w1').innerText()).toBe('—');
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
});

test('P3.B6: solver time for 14 points over all C is small', () => {
  const pts = Array.from({ length: 14 }, (_, i) => ({ x: (i * 37 % 25) / 4, y: (i * 53 % 22) / 4, c: (i % 2 ? 1 : -1) as 1 | -1 }));
  const t0 = performance.now();
  for (const C of C_LIST) fitSvm(pts, C);
  expect(performance.now() - t0).toBeLessThan(500);
});
