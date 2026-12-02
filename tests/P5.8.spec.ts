import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { ITEMS, KERNELS, CLASSES, LAYERS, ACCURACY, S, upsample, gradcamFromAlpha, heatMap, shareIn, boxShare, sum } from '../src/widgets/vision/whatCnnsLearnFns';

const URL = '/vision/what-do-cnns-learn/';
// Reference numbers from PyTorch (scripts/p5-8-what-cnns-learn.py): Grad-CAM of picture ITEMS[0], and the hand example.
const EXP = JSON.parse(readFileSync('tests/data/P5.8-expected.json', 'utf8'));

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
  const w = page.locator('[data-testid="wcl-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (w: Locator, a: string) => Number(await w.getAttribute(a));

test('P5.8: the exported data agree with the PyTorch reference (pure functions)', () => {
  expect(ACCURACY).toBeCloseTo(0.998, 9);
  expect(CLASSES).toEqual(['plus', 'cross', 'ring', 'square']);
  expect(ITEMS.length).toBe(8);
  expect(ITEMS.filter((i) => i.cls !== i.pred).length).toBe(1);
  for (const it of ITEMS) {
    expect(it.img.length).toBe(256);
    LAYERS.forEach((L, li) => {
      expect(it.maps[li].length).toBe(L.channels);
      for (const m of it.maps[li]) expect(m.length).toBe(L.size * L.size);
    });
    expect(it.alpha.length).toBe(4);
    expect(it.occ.length).toBe(4);
    // the box and the blob never overlap
    const [a, b, c, d] = it.box, [e, f, g, h] = it.dis;
    expect(g <= a || e >= c || h <= b || f >= d).toBe(true);
  }
  // hand example: bilinear upsampling of [[0.5,0],[0.25,0]] to 4x4 equals F.interpolate (align_corners=False)
  const up = upsample([0.5, 0, 0.25, 0], 2, 4);
  EXP.handUp.flat().forEach((v: number, i: number) => expect(up[i]).toBeCloseTo(v, 9));
  expect(EXP.handAlpha).toEqual([0.25, -0.5, 0]);
  // Grad-CAM of picture 0 from the stored maps and weights agrees with PyTorch within the 8-bit rounding of the maps
  const it = ITEMS[0];
  const cam = gradcamFromAlpha(it, EXP.alpha);
  const mx = Math.max(...EXP.cam4.flat());
  EXP.cam4.flat().forEach((v: number, i: number) => expect(Math.abs(cam[i] - v)).toBeLessThan(0.03 * mx));
  const upc = upsample(EXP.cam4.flat(), 4, S);
  EXP.camUp.flat().forEach((v: number, i: number) => expect(upc[i]).toBeCloseTo(v, 4));
  // the stored 4x4 Grad-CAM of the predicted class matches too (scaled by its stored maximum)
  const stored = Array.from(it.cam[it.pred], (v) => (v / 255) * it.camMax[it.pred]);
  EXP.cam4.flat().forEach((v: number, i: number) => expect(Math.abs(stored[i] - v)).toBeLessThan(0.01 * mx + 1e-6));
  // the first-layer kernels have 25 weights; the sums quoted in the lesson
  expect(KERNELS.length).toBe(8);
  const sums = KERNELS.map((k) => sum(k));
  [2.81, -0.67, 3.49, -1.02, -0.65, -1.12, -0.58, -0.45].forEach((v, i) => expect(sums[i]).toBeCloseTo(v, 1));
  expect(boxShare([0, 0, 7, 7])).toBeCloseTo(49 / 256, 9);
  // heat shares: the trained Grad-CAM and saliency prefer the shape to the blob on every chosen picture
  for (const p of ITEMS) {
    expect(shareIn(heatMap(p, 'gradcam', false, p.pred), p.box)).toBeGreaterThan(shareIn(heatMap(p, 'gradcam', false, p.pred), p.dis));
  }
});

test('P5.8: feature-map view shows the right sizes, kernels and sums', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(w).toHaveAttribute('data-view', 'maps');
  for (const L of LAYERS) {
    await t(w, `wcl-layer-${L.id}`).click();
    await expect(w).toHaveAttribute('data-layer', String(L.id));
    await expect(t(w, 'wcl-layer-info')).toContainText(`${L.channels} maps`);
    await expect(t(w, 'wcl-layer-info')).toContainText(`${L.size}×${L.size}`);
    await expect(t(w, 'wcl-layer-info')).toContainText(`${L.rf}×${L.rf}`);
    expect(await w.locator('[data-testid^="wcl-tile-"]').count()).toBe(L.channels);
  }
  // layer 1: every tile shows its kernel and the sum of its weights
  await t(w, 'wcl-layer-1').click();
  for (let c = 0; c < 8; c++) {
    await t(w, `wcl-tile-${c}`).click();
    await expect(w).toHaveAttribute('data-chan', String(c));
    const shown = Number((await t(w, 'wcl-ksum').innerText()).replace('−', '-'));
    expect(Math.abs(shown - sum(KERNELS[c]))).toBeLessThan(0.006);
  }
  // the largest value shown is the stored maximum of that map
  await t(w, 'wcl-layer-3').click();
  await t(w, 'wcl-tile-6').click();
  const it = ITEMS[0];
  expect(Math.abs(Number(await t(w, 'wcl-chanmax').innerText()) - it.mapMax[2][6])).toBeLessThan(0.006);
  // a layer-3 tile can be reached by keyboard
  await t(w, 'wcl-tile-9').focus();
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-chan', '9');
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P5.8: heat-map view reports the same shares and probabilities as the data', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await t(w, 'wcl-view-heat').click();
  for (let p = 0; p < ITEMS.length; p++) {
    await t(w, `wcl-pic-${p}`).click();
    const it = ITEMS[p];
    for (const m of ['saliency', 'gradcam', 'occlusion'] as const) {
      await t(w, `wcl-m-${m}`).click();
      await expect(w).toHaveAttribute('data-method', m);
      const h = heatMap(it, m, false, it.pred);
      expect(Math.abs((await num(w, 'data-share-box')) - shareIn(h, it.box))).toBeLessThan(0.0006);
      expect(Math.abs((await num(w, 'data-share-dis')) - shareIn(h, it.dis))).toBeLessThan(0.0006);
      expect(Math.abs((await num(w, 'data-prob')) - it.probs[it.pred])).toBeLessThan(0.0006);
    }
  }
  // the mistake: the true class is cross, the network says plus; explain "cross"
  const wrong = ITEMS.findIndex((i) => i.cls !== i.pred);
  await t(w, `wcl-pic-${wrong}`).click();
  await expect(t(w, 'wcl-verdict')).toContainText('which is wrong');
  await t(w, `wcl-c-${ITEMS[wrong].cls}`).click();
  await expect(w).toHaveAttribute('data-class', String(ITEMS[wrong].cls));
  // random weights: occlusion is switched off, the probabilities are those of the random network
  await t(w, 'wcl-m-occlusion').click();
  await t(w, 'wcl-random').click();
  await expect(w).toHaveAttribute('data-model', 'random');
  await expect(t(w, 'wcl-m-occlusion')).toBeDisabled();
  await expect(w).toHaveAttribute('data-method', 'gradcam');
  expect(Math.abs((await num(w, 'data-prob')) - ITEMS[wrong].probsRandom[ITEMS[wrong].cls])).toBeLessThan(0.0006);
  await t(w, 'wcl-boxes').click();
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P5.8: the Grad-CAM view lists the layer-3 maps with the largest weights', async ({ page }) => {
  const w = await open(page);
  await t(w, 'wcl-view-heat').click();
  await t(w, 'wcl-m-gradcam').click();
  const top = t(w, 'wcl-top');
  await expect(top).toBeVisible();
  const it = ITEMS[0];
  const best = it.alpha[it.pred].map((v, k) => ({ v, k })).sort((a, b) => Math.abs(b.v) - Math.abs(a.v))[0];
  await expect(top).toContainText(`map ${best.k + 1}`);
});

test('P5.8: the optimised-picture widget (Go deeper) shows scores and a verdict', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const root = page.locator('[data-testid="wco-root"]');
  await root.locator('xpath=ancestor::details').evaluate((d: HTMLDetailsElement) => { d.open = true; });
  await ready(root);
  for (let c = 0; c < 4; c++) {
    await t(root, `wco-c-${c}`).click();
    await expect(root).toHaveAttribute('data-class', String(c));
    await expect(t(root, 'wco-scores')).toContainText(CLASSES[c]);
  }
  await t(root, 'wco-c-3').click();
  await expect(t(root, 'wco-note')).toContainText('far outside');
  await t(root, 'wco-c-0').click();
  await expect(t(root, 'wco-note')).toContainText('within that range');
  expect(errors).toEqual([]);
});

test('P5.8: the colour scale is shown, and an all-zero random-weights Grad-CAM says so', async ({ page }) => {
  const w = await open(page);
  await t(w, 'wcl-view-heat').click();
  for (const [m, text] of [['saliency', 'largest value'], ['gradcam', 'largest value'], ['occlusion', 'probability falls by 1']] as const) {
    await t(w, `wcl-m-${m}`).click();
    await expect(t(w, 'wcl-legend')).toContainText(text);
  }
  // find a picture and class for which the random network's Grad-CAM is all zero
  let found: [number, number] | null = null;
  ITEMS.forEach((it, p) => it.camR.forEach((c, k) => { if (!found && c.every((v) => v === 0)) found = [p, k]; }));
  expect(found).not.toBeNull();
  const [p, k] = found!;
  await t(w, `wcl-pic-${p}`).click();
  await t(w, 'wcl-m-gradcam').click();
  await t(w, 'wcl-random').click();
  await t(w, `wcl-c-${k}`).click();
  await expect(t(w, 'wcl-allblack')).toBeVisible();
  await expect(w).toContainText('Occlusion is switched off for random weights');
  await t(w, 'wcl-trained').click();
  await expect(w.locator('[data-testid="wcl-allblack"]')).toHaveCount(0);
});
