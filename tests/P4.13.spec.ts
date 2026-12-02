import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { runAll, runOptimizer, noiseFor, SURFACES, ORDER, WD_DEFAULT, SEED, type SurfaceKey, type OptKey } from '../src/widgets/neural-networks/optimizerRaceFns';

const URL = '/neural-networks/optimizers/';
// NumPy trajectories (tests/data/P4.13-reference.py), same rules and the same seeded noise.
const EXPECTED: { surface: SurfaceKey; noise: boolean; steps: number; lr: Record<OptKey, number>; wd: number; seed: number; trails: Record<OptKey, number[][]> }[] =
  JSON.parse(readFileSync('tests/data/P4.13-expected.json', 'utf8'));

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
  const w = page.locator('[data-testid="or-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);

test('P4.13 race logic: every trail matches the NumPy reference', () => {
  expect(EXPECTED.length).toBe(8);
  for (const e of EXPECTED) {
    expect(e.seed).toBe(SEED);
    expect(e.wd).toBe(WD_DEFAULT);
    const S = SURFACES[e.surface];
    expect(S.steps).toBe(e.steps);
    for (const k of ORDER) expect(S.lr[k], `${e.surface} ${k} lr`).toBe(e.lr[k]);
    const trails = runAll(S, e.lr, e.noise);
    for (const k of ORDER) {
      const ref = e.trails[k];
      const got = trails[k].path;
      expect(got.length, `${e.surface} noise=${e.noise} ${k} length`).toBe(ref.length);
      for (let i = 0; i < ref.length; i++) {
        for (let c = 0; c < 2; c++) {
          const tol = 1e-8 * Math.max(1, Math.abs(ref[i][c]));
          expect(Math.abs(got[i][c] - ref[i][c]), `${e.surface} noise=${e.noise} ${k} step ${i}`).toBeLessThan(tol);
        }
      }
    }
  }
});

test('P4.13 race logic: facts the lesson states', () => {
  const R = SURFACES.ravine;
  const near = (surface: SurfaceKey, k: OptKey, noise = false) => runAll(SURFACES[surface], SURFACES[surface].lr, noise)[k].near;
  // ravine, no noise
  expect(near('ravine', 'sgd')).toBeNull();
  expect(near('ravine', 'momentum')).toBe(73);
  expect(near('ravine', 'nesterov')).toBe(22);
  expect(near('ravine', 'adagrad')).toBe(12);
  expect(near('ravine', 'rmsprop')).toBe(39);
  expect(near('ravine', 'adam')).toBe(48);
  expect(near('ravine', 'adamw')).toBe(47);
  const tr = runAll(R, R.lr, false);
  expect(tr.sgd.loss.at(-1)).toBeCloseTo(0.1227, 3);
  expect(tr.rmsprop.loss.at(-1)).toBeCloseTo(0.2258, 3);
  // Nesterov at SGD's rate leaves the map at step 19
  const nes = runOptimizer(R, 'nesterov', 0.0095, null);
  expect(nes.left).toBe(true);
  expect(nes.leftAt).toBe(19);
  // saddle: y after 10 steps
  const sd = runAll(SURFACES.saddle, SURFACES.saddle.lr, false);
  expect(sd.sgd.path[10][1]).toBeCloseTo(0.0259, 3);
  expect(sd.adam.path[10][1]).toBeCloseTo(0.4836, 3);
  // plateau
  expect(near('plateau', 'adagrad')).toBe(23);
  // banana: AdamW with decay 0 is Adam exactly; with 0.05 it ends higher
  const B = SURFACES.banana;
  const a = runOptimizer(B, 'adam', B.lr.adam, null);
  const w0 = runOptimizer(B, 'adamw', B.lr.adamw, null, 0);
  expect(w0.path.at(-1)).toEqual(a.path.at(-1));
  expect(a.loss.at(-1)!).toBeLessThan(1e-6);
  expect(runOptimizer(B, 'adamw', B.lr.adamw, null).loss.at(-1)!).toBeGreaterThan(0.005);
  // the same noise for every optimizer, reproducible
  expect(noiseFor(5, 1)).toEqual(noiseFor(5, 1));
  // noise on, ravine: SGD ends near 2.1
  expect(runAll(R, R.lr, true).sgd.loss.at(-1)).toBeCloseTo(2.106, 2);
});

test('P4.13 widget: surfaces, chips, noise, play, learning rate', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(t(w, 'or-surface-ravine')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'or-loss-sgd')).toHaveText('0.123');
  await expect(t(w, 'or-near-momentum')).toHaveText('step 73');
  await expect(t(w, 'or-near-sgd')).toHaveText('not yet');
  // hide a trail
  await t(w, 'or-chip-adam').click();
  await expect(t(w, 'or-chip-adam')).toHaveAttribute('aria-pressed', 'false');
  await expect(t(w, 'or-trail-adam')).toHaveCount(0);
  await t(w, 'or-chip-adam').click();
  await expect(t(w, 'or-trail-adam')).toHaveCount(1);
  // surfaces
  await t(w, 'or-surface-saddle').click();
  await expect(t(w, 'or-surface-saddle')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'or-near-adagrad')).toHaveText('step 12');
  await t(w, 'or-surface-ravine').click();
  // Nesterov at 0.0095 leaves the map: pick it and set the slider
  await t(w, 'or-sel-nesterov').click();
  const slider = w.getByLabel('Learning rate η of Nesterov');
  await slider.fill(String(Math.log10(0.0095)));
  await expect(t(w, 'or-status')).toContainText('Nesterov left the map');
  await expect(t(w, 'or-near-nesterov')).toHaveText('left the map');
  await t(w, 'or-rates').click();
  await expect(t(w, 'or-near-nesterov')).toHaveText('step 22');
  // noise
  await t(w, 'or-noise').check();
  await expect(t(w, 'or-loss-sgd')).toHaveText('2.106');
  await expect(t(w, 'or-status')).toContainText('Noise is on');
  await t(w, 'or-noise').uncheck();
  // back to start, step, play
  await t(w, 'or-reset').click();
  await expect(t(w, 'or-loss-sgd')).toHaveText('112.25');
  await t(w, 'or-step').click();
  await expect(t(w, 'or-loss-sgd')).not.toHaveText('112.25');
  await t(w, 'or-play').click();
  await expect(w).toHaveAttribute('data-anim', 'done', { timeout: 10000 });
  await expect(t(w, 'or-loss-sgd')).toHaveText('0.123');
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity|∞/);
  expect(errors).toEqual([]);
});

test('P4.13 widget: Lite Mode shows the final trails without animation', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const w = await open(page);
  await expect(t(w, 'or-play')).toBeDisabled();
  await expect(t(w, 'or-loss-momentum')).toHaveText('3.6e−4');
  await t(w, 'or-surface-plateau').click();
  await expect(w).toHaveAttribute('data-anim', 'done');
  expect(errors).toEqual([]);
});

test('P4.13 widget at 360 px: no horizontal overflow, all four surfaces', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  for (const k of ['ravine', 'banana', 'saddle', 'plateau']) {
    await t(w, `or-surface-${k}`).click();
    const box = await w.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(360);
    const over = await w.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(over).toBeLessThanOrEqual(1);
    const svg = await t(w, 'or-map').boundingBox();
    expect(svg!.width).toBeLessThanOrEqual(360);
  }
});

test('P4.13 lesson: the training-loop cell prints the table shown on the page', () => {
  const mdx = readFileSync('src/content/lessons/neural-networks/optimizers/index.mdx', 'utf8');
  const code = /code=\{`\n([\s\S]*?)`\} \/>/.exec(mdx)![1];
  const out = execFileSync('python3', ['-I', '-c', code], { encoding: 'utf8' });
  const shown = /```text\nloss after 200 steps; columns:\n([\s\S]*?)```/.exec(mdx)![1];
  expect(out.split('\n').slice(1).join('\n').trimEnd()).toBe(shown.trimEnd());
  for (const line of out.split('\n')) expect(line.length, line).toBeLessThanOrEqual(40);
});
