import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PRESETS, agglomerate, dbscan, type Linkage } from '../src/widgets/ml/clusteringFns';

const URL = '/ml/unsupervised-learning/hierarchical-and-density-clustering/';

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
  const w = page.locator('.ch-widget');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (l: Locator) => parseFloat((await l.innerText()).replace('−', '-'));

type Row = { h: number; members: number[] };
const exp = JSON.parse(readFileSync('tests/data/P3.C6-expected.json', 'utf8')) as {
  hier: Record<string, Row[]>;
  db: { preset: string; eps: number; ms: number; labels: number[]; core: number[] }[];
};
const METHODS: Linkage[] = ['single', 'complete', 'average', 'ward'];

test('P3.C6: the widget merge sequence and heights equal SciPy on every preset and linkage', () => {
  for (const key of Object.keys(PRESETS)) {
    for (const m of METHODS) {
      const mine = agglomerate(PRESETS[key].pts, m);
      const ref = exp.hier[`${key}:${m}`];
      expect(mine.length, `${key} ${m}`).toBe(ref.length);
      mine.forEach((row, i) => {
        expect(row.h, `${key} ${m} merge ${i}`).toBeCloseTo(ref[i].h, 8);
        expect(row.members, `${key} ${m} merge ${i}`).toEqual(ref[i].members);
      });
    }
  }
});

test('P3.C6: the five-point example of the lesson (single 1,2,3,4; complete 1,3,4,10; average; Ward)', () => {
  const pts = [0, 2, 3, 6, 10].map((v) => [v, 0] as [number, number]);
  const h = (m: Linkage) => agglomerate(pts, m).map((r) => +r.h.toFixed(4));
  const wardDelta = agglomerate(pts, 'ward').map((r) => (r.h * r.h) / 2);
  expect(h('single')).toEqual([1, 2, 3, 4]);
  expect(h('complete')).toEqual([1, 3, 4, 10]);
  expect(h('average')).toEqual([1, 2.5, 4, 6.3333]);
  [0.5, 4.1667, 8, 48.1333].forEach((v, i) => expect(wardDelta[i]).toBeCloseTo(v, 3));
});

test('P3.C6: DBSCAN labels and core points equal scikit-learn', () => {
  for (const e of exp.db) {
    const r = dbscan(PRESETS[e.preset].pts, e.eps, e.ms);
    expect(r.labels, `${e.preset} ${e.eps} ${e.ms}`).toEqual(e.labels);
    expect(r.kind.flatMap((k, i) => (k === 'core' ? [i] : [])), `${e.preset} ${e.eps} ${e.ms}`).toEqual(e.core);
  }
});

test('P3.C6: the ten-point example (two clusters and noise, then one cluster)', () => {
  const P: [number, number][] = [[0, 0], [1, 0], [0, 1], [1, 1], [2.4, 0], [3.8, 0], [4.8, 0], [3.8, 1], [4.8, 1], [2.4, 4]];
  const a = dbscan(P, 1.5, 4);
  expect(a.labels).toEqual([0, 0, 0, 0, 0, 1, 1, 1, 1, -1]);
  expect(a.counts).toEqual([4, 5, 4, 4, 3, 5, 4, 4, 4, 1]);
  expect(a.kind[4]).toBe('border');
  const b = dbscan(P, 1.5, 3);
  expect(b.labels).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, -1]);
});

test('P3.C6: stepping, back, reset and the heights shown by the dendrogram', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  const n = PRESETS.blobs.pts.length;
  expect(await num(t(w, 'ch-k'))).toBe(n);
  expect(await t(w, 'ch-link').count()).toBe(n - 1);
  const ref = exp.hier['blobs:single'];
  const shown = JSON.parse((await w.getAttribute('data-heights')) as string) as number[];
  ref.forEach((r, i) => expect(shown[i]).toBeCloseTo(r.h, 5));
  for (let i = 1; i <= 12; i++) await t(w, 'ch-step').click();
  expect(await num(t(w, 'ch-done'))).toBe(12);
  expect(await num(t(w, 'ch-k'))).toBe(n - 12);
  expect(await num(t(w, 'ch-cuth'))).toBeCloseTo(ref[11].h, 1);
  expect(await t(w, 'ch-link').evaluateAll((els) => els.filter((e) => e.getAttribute('data-done') === 'true').length)).toBe(12);
  expect(await t(w, 'ch-merge-seg').count()).toBe(1);
  await t(w, 'ch-back').click();
  expect(await num(t(w, 'ch-done'))).toBe(11);
  await t(w, 'ch-reset').click();
  expect(await num(t(w, 'ch-done'))).toBe(0);
  expect(await t(w, 'ch-merge-seg').count()).toBe(0);
  expect(errors).toEqual([]);
});

test('P3.C6: switching linkage changes the tree; the chain preset cut at 3 clusters differs for single and complete', async ({ page }) => {
  const w = await open(page);
  await t(w, 'ch-preset-chain').click();
  const sizes = async (m: string) => {
    await t(w, `ch-link-${m}`).click();
    await t(w, 'ch-cut').focus();
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    expect(await num(t(w, 'ch-k'))).toBe(3);
    return (await t(w, 'ch-sizes').innerText()).replace(/\s/g, '');
  };
  expect(await sizes('single')).toBe('11,7,1');
  expect(await sizes('complete')).toBe('7,7,5');
});

test('P3.C6: keyboard on the cut line, dragging it, and the aria value', async ({ page }) => {
  const w = await open(page);
  const cut = t(w, 'ch-cut');
  await cut.focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  expect(await num(t(w, 'ch-done'))).toBe(2);
  expect(await cut.getAttribute('aria-valuenow')).toBe(String(PRESETS.blobs.pts.length - 2));
  await page.keyboard.press('Home');
  expect(await num(t(w, 'ch-done'))).toBe(0);
  const box = (await cut.locator('.knob').boundingBox())!;
  const dend = (await t(w, 'ch-cut-line').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, dend.y - 120, { steps: 6 });
  const k = await num(t(w, 'ch-k'));
  expect(k).toBeLessThan(PRESETS.blobs.pts.length);
  expect(k).toBeGreaterThan(1);
  await page.mouse.up();
  expect(await num(t(w, 'ch-k'))).toBe(k);
});

test('P3.C6: every point has a marker; clusters differ by shape as well as colour; no NaN', async ({ page }) => {
  const w = await open(page);
  await t(w, 'ch-cut').focus();
  await page.keyboard.press('End');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown');
  expect(await t(w, 'ch-pt').count()).toBe(PRESETS.blobs.pts.length);
  const shapes = await t(w, 'ch-pt').evaluateAll((els) => els.map((e) => e.getAttribute('data-shape')));
  const clusters = await t(w, 'ch-pt').evaluateAll((els) => els.filter((e) => e.getAttribute('data-shape') !== 'alone').map((e) => e.getAttribute('data-cluster')));
  expect(new Set(clusters).size).toBe(3);
  expect(new Set(shapes.filter((s) => s !== 'alone')).size).toBe(3);
  expect(shapes.filter((s) => s === 'alone').length).toBe(2);
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
});

test('P3.C6: DBSCAN tab on two moons, eps and min_samples', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await t(w, 'ch-tab-db').click();
  await t(w, 'ch-preset-moons').click();
  expect(await num(t(w, 'ch-db-clusters'))).toBe(2);
  expect(await num(t(w, 'ch-db-noise'))).toBe(0);
  const eps = w.locator('input[type="range"]').first();
  await eps.evaluate((el) => { const i = el as HTMLInputElement; i.value = '1.2'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  expect(await num(t(w, 'ch-db-clusters'))).toBe(2);
  expect(await num(t(w, 'ch-db-noise'))).toBe(5);
  expect(await t(w, 'ch-pt').evaluateAll((els) => els.filter((e) => e.getAttribute('data-kind') === 'noise').length)).toBe(5);
  expect((await num(t(w, 'ch-db-core'))) + (await num(t(w, 'ch-db-border'))) + 5).toBe(22);
  await expect(t(w, 'ch-eps-circle')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('P3.C6: Lite Mode removes Play, and Step still works', async ({ page }) => {
  const w = await open(page);
  expect(await t(w, 'ch-play').count()).toBe(1);
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
  await expect(t(w, 'ch-play')).toHaveCount(0);
  await t(w, 'ch-step').click();
  expect(await num(t(w, 'ch-done'))).toBe(1);
});

test('P3.C6: Play merges one at a time and stops at the end', async ({ page }) => {
  const w = await open(page);
  await t(w, 'ch-preset-chain').click();
  await t(w, 'ch-play').click();
  await expect.poll(async () => num(t(w, 'ch-done')), { timeout: 20000 }).toBe(PRESETS.chain.pts.length - 1);
  expect(await num(t(w, 'ch-k'))).toBe(1);
});

test('P3.C6: no horizontal overflow and a large cut handle at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  for (const id of ['ch-preset-moons']) await t(w, id).click();
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(360);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  const hb = await t(w, 'ch-cut').boundingBox();
  expect(hb!.width).toBeGreaterThanOrEqual(40);
});
