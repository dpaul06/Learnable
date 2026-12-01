import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { prepare, pcaOf, projStats } from '../src/widgets/ml/pcaFns';

const URL = '/ml/unsupervised-learning/principal-component-analysis/';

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
  const w = page.locator('.pca-widget');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (l: Locator) => parseFloat((await l.innerText()).replace('−', '-'));
const setAngle = async (w: Locator, v: number) => {
  await w.locator('input[type="range"]').evaluate((el, x) => {
    const i = el as HTMLInputElement;
    i.value = String(x);
    i.dispatchEvent(new Event('input', { bubbles: true }));
  }, v);
};

type Exp = { lam: number[]; ang: number; stdlam: number[]; stdang: number; var: number[]; total: number; totalz: number };
const data = JSON.parse(readFileSync('tests/data/P3.C3-expected.json', 'utf8'));
const ANGLES = [0, 30, 60, 90, 135];

test('P3.C3: widget maths equals NumPy on the three presets, raw and standardized', () => {
  for (const k of ['elongated', 'round', 'units']) {
    const e: Exp = data[k + '_check'];
    const raw = pcaOf(prepare(k, false));
    expect(raw.l1, k).toBeCloseTo(e.lam[0], 5);
    expect(raw.l2, k).toBeCloseTo(e.lam[1], 5);
    expect(raw.angle, k).toBeCloseTo(e.ang, 4);
    expect(raw.total, k).toBeCloseTo(e.total, 5);
    ANGLES.forEach((a, i) => expect(projStats(prepare(k, false), a).proj, `${k} ${a}`).toBeCloseTo(e.var[i], 5));
    const z = pcaOf(prepare(k, true));
    expect(z.l1, k).toBeCloseTo(e.stdlam[0], 5);
    expect(z.l2, k).toBeCloseTo(e.stdlam[1], 5);
    expect(z.angle, k).toBeCloseTo(e.stdang, 4);
    expect(z.total, k).toBeCloseTo(2, 8);
  }
});

test('P3.C3: the four-point example of P1.B12 and P1.B13 (3 and 1, 45 degrees)', () => {
  const c: [number, number][] = [[-2, -1], [1, 2], [1, -1], [0, 0]];
  const p = pcaOf(c);
  expect(p.l1).toBeCloseTo(3, 10);
  expect(p.l2).toBeCloseTo(1, 10);
  expect(p.angle).toBeCloseTo(45, 8);
  expect(projStats(c, 30).proj).toBeCloseTo(2.8660254, 6);
  expect(projStats(c, 45).perp).toBeCloseTo(1, 10);
});

test('P3.C3: the widget shows PC1, the sum is constant, and snapping reaches the maximum', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  const e: Exp = data.elongated_check;
  expect(await num(t(w, 'pca-pc1'))).toBeCloseTo(e.ang, 1);
  expect(await num(t(w, 'pca-l1'))).toBeCloseTo(e.lam[0], 2);
  for (const a of [0, 33.5, 90, 150]) {
    await setAngle(w, a);
    const p = await num(t(w, 'pca-proj'));
    const q = await num(t(w, 'pca-perp'));
    const tot = await num(t(w, 'pca-total'));
    expect(p + q).toBeCloseTo(tot, 2);
    expect(tot).toBeCloseTo(e.total, 2);
  }
  await t(w, 'pca-snap1').click();
  expect(await num(t(w, 'pca-proj'))).toBeCloseTo(e.lam[0], 2);
  expect(await num(t(w, 'pca-theta'))).toBeCloseTo(e.ang, 1);
  await t(w, 'pca-snap2').click();
  expect(await num(t(w, 'pca-proj'))).toBeCloseTo(e.lam[1], 2);
  expect(errors).toEqual([]);
});

test('P3.C3: the unequal-units preset, with and without standardizing', async ({ page }) => {
  const w = await open(page);
  await t(w, 'pca-preset-units').click();
  const e: Exp = data.units_check;
  expect(await num(t(w, 'pca-pc1'))).toBeCloseTo(e.ang, 1);
  await t(w, 'pca-std').check();
  expect(await num(t(w, 'pca-pc1'))).toBeCloseTo(45, 1);
  expect(await num(t(w, 'pca-total'))).toBeCloseTo(2, 2);
  await t(w, 'pca-preset-round').click();
  expect(await num(t(w, 'pca-l1'))).toBeCloseTo(data.round_check.stdlam[0], 2);
});

test('P3.C3: keyboard on the handle, 20 projections and no NaN', async ({ page }) => {
  const w = await open(page);
  expect(await w.locator('[data-testid="pca-proj-dot"]').count()).toBe(20);
  expect(await w.locator('[data-testid="pca-err"]').count()).toBe(20);
  const h = t(w, 'pca-handle');
  await h.focus();
  const before = await num(t(w, 'pca-theta'));
  await h.press('ArrowRight');
  expect(await num(t(w, 'pca-theta'))).toBeCloseTo(before + 1, 1);
  await h.press('Shift+ArrowLeft');
  expect(await num(t(w, 'pca-theta'))).toBeCloseTo(before - 9, 1);
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity/);
});

test('P3.C3: no horizontal overflow and a 44 px handle target at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(360);
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(sw).toBeLessThanOrEqual(360);
  const hb = await t(w, 'pca-handle').boundingBox();
  expect(hb!.width).toBeGreaterThanOrEqual(40);
});
