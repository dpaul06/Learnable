import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { layout, countGroups, clusterSpreads, centreDists, relative, type TsneFixture } from '../src/widgets/ml/tsneFns';

const URL = '/ml/unsupervised-learning/t-sne-and-umap/';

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
  const w = page.locator('.tsne-widget');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (l: Locator) => parseFloat((await l.innerText()).replace('−', '-'));
const F: TsneFixture = JSON.parse(readFileSync('src/widgets/ml/tsneFixture.json', 'utf8'));
const E = JSON.parse(readFileSync('tests/data/P3.C4-expected.json', 'utf8'));
const setP = async (w: Locator, i: number) => {
  await w.locator('input[type="range"]').evaluate((el, x) => {
    const inp = el as HTMLInputElement;
    inp.value = String(x);
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  }, i);
};

test('P3.C4: widget helpers equal the NumPy-computed values on every stored layout', () => {
  for (const name of ['clusters', 'noise']) {
    F.perplexities.forEach((p, pi) => {
      [0, 1].forEach((si) => {
        const y = layout(F, name, pi, si);
        expect(y.length, `${name} ${p} ${si}`).toBe(150);
        expect(countGroups(y), `${name} ${p} ${si}`).toBe(E.groups[`${name}-${p}-${si}`]);
        if (name === 'clusters') {
          const s = relative(clusterSpreads(y, F.labels));
          const d = relative(centreDists(y, F.labels));
          s.forEach((v, k) => expect(v, `size ${p} ${si}`).toBeCloseTo(E.size[`${p}-${si}`][k], 3));
          d.forEach((v, k) => expect(v, `dist ${p} ${si}`).toBeCloseTo(E.dist[`${p}-${si}`][k], 3));
        }
      });
    });
  }
  relative(F.trueSpread).forEach((v, k) => expect(v).toBeCloseTo(E.trueSize[k], 3));
});

test('P3.C4: the widget draws the stored layout and the lesson claims hold', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  const pts = t(w, 'tsne-pt');
  expect(await pts.count()).toBe(150);
  // default: clusters, perplexity 30 (stop 3), run A; point 0 is cluster A, a circle
  const y = layout(F, 'clusters', 3, 0);
  expect(parseFloat((await pts.first().getAttribute('cx'))!)).toBeCloseTo(50 + 46 * y[0][0], 3);
  expect(parseFloat((await pts.first().getAttribute('cy'))!)).toBeCloseTo(50 - 46 * y[0][1], 3);
  expect(await num(t(w, 'tsne-groups'))).toBe(3);
  expect(await num(t(w, 'tsne-map-size-0'))).toBeCloseTo(1.2, 1);
  expect(await num(t(w, 'tsne-true-size-2'))).toBeCloseTo(1.75, 2);
  expect(await num(t(w, 'tsne-map-dist-0'))).toBeCloseTo(0.96, 2);
  // perplexity 2 shatters the clusters
  await setP(w, 0);
  expect(await num(t(w, 'tsne-groups'))).toBe(11);
  const y2 = layout(F, 'clusters', 0, 0);
  expect(parseFloat((await pts.first().getAttribute('cx'))!)).toBeCloseTo(50 + 46 * y2[0][0], 3);
  // perplexity 100, run A: four groups, one cluster has split; gaps 0.58, 1.21, 1.21
  await setP(w, 5);
  expect(await num(t(w, 'tsne-groups'))).toBe(4);
  await expect(t(w, 'tsne-status')).toContainText('4 groups: one cluster has split');
  expect(await num(t(w, 'tsne-map-dist-0'))).toBeCloseTo(0.58, 2);
  expect(await num(t(w, 'tsne-map-dist-1'))).toBeCloseTo(1.21, 2);
  await setP(w, 0);
  // run B moves the points
  await t(w, 'tsne-seed-1').click();
  const y3 = layout(F, 'clusters', 0, 1);
  expect(parseFloat((await pts.first().getAttribute('cx'))!)).toBeCloseTo(50 + 46 * y3[0][0], 3);
  // noise preset: false groups at perplexity 2, a blob from 10 up
  await t(w, 'tsne-preset-noise').click();
  expect(await num(t(w, 'tsne-groups'))).toBe(14);
  await setP(w, 3);
  expect(await num(t(w, 'tsne-groups'))).toBe(1);
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P3.C4: the slider works with the keyboard and the buttons report their state', async ({ page }) => {
  const w = await open(page);
  const r = w.locator('input[type="range"]');
  await r.focus();
  await r.press('ArrowLeft');
  await expect(w.locator('output')).toHaveText('10');
  await expect(t(w, 'tsne-preset-clusters')).toHaveAttribute('aria-pressed', 'true');
  await t(w, 'tsne-preset-noise').click();
  await expect(t(w, 'tsne-preset-noise')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'tsne-preset-clusters')).toHaveAttribute('aria-pressed', 'false');
});

test('P3.C4: no horizontal overflow at phone width, and the three marker shapes are present', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(360);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  expect(await w.locator('svg[data-testid="tsne-svg"] circle').count()).toBe(60);
  expect(await w.locator('svg[data-testid="tsne-svg"] rect.pt').count()).toBe(50);
  expect(await w.locator('svg[data-testid="tsne-svg"] polygon').count()).toBe(40);
});
