import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/ml/unsupervised-learning/k-means-clustering/';
// Lloyd's algorithm step by step in NumPy, from the starts stored with the widget's presets.
const EXPECTED = JSON.parse(readFileSync('tests/data/P3.C1-expected.json', 'utf8'));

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
  const w = page.locator('[data-testid="km-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const SLIDER = (w: Locator) => w.getByRole('slider', { name: /k \(number of clusters\)/ });

async function configure(w: Locator, c: { preset: string; k: number; seeding: string; start: number }) {
  await t(w, `km-preset-${c.preset}`).click();
  await t(w, c.seeding === 'pp' ? 'km-seed-pp' : 'km-seed-random').click();
  await SLIDER(w).fill(String(c.k));
  // click "New start" until the start number matches
  const label = async () => await t(w, 'km-newstart').innerText();
  for (let i = 0; i < 12 && !(await label()).includes(`(${c.start + 1} of 12)`); i++) await t(w, 'km-newstart').click();
}

const J = (w: Locator, attr: string) => w.getAttribute(attr).then((s) => JSON.parse(s!));
function close(a: number[][], b: number[][]) {
  expect(a.length).toBe(b.length);
  a.forEach((p, i) => p.forEach((v, j) => expect(Math.abs(v - b[i][j])).toBeLessThan(1e-9)));
}

test('P3.C1: starts, every Assign and Update step, assignments and WCSS match a NumPy reference (10 runs)', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  for (const run of EXPECTED) {
    await configure(w, run);
    close(await J(w, 'data-init'), run.init);
    expect(await w.getAttribute('data-assign')).toBe('');
    let hist: number[] = [];
    let prevCentroids: number[][] = run.init;
    for (const [i, step] of run.steps.entries()) {
      await t(w, step.step === 'A' ? 'km-assign' : 'km-update').click();
      hist = await J(w, 'data-hist');
      expect(hist.length).toBe(i + 1);
      expect(Math.abs(hist[i] - step.wcss) / step.wcss).toBeLessThan(1e-9);
      expect(await w.getAttribute('data-assign')).toBe(step.assign);
      // the reference lists the centres in force when the step ran; an Update then moves them to the next entry
      const cen = await J(w, 'data-centroids');
      if (step.step === 'A') close(cen, step.centroids);
      else prevCentroids = cen;
    }
    expect(prevCentroids.length).toBe(run.k);
    for (let i = 1; i < hist.length; i++) expect(hist[i]).toBeLessThanOrEqual(hist[i - 1] + 1e-9);
    expect(await w.getAttribute('data-converged')).toBe('true');
    expect(await w.getAttribute('data-iter')).toBe(String(run.iters));
    await expect(t(w, 'km-assign')).toBeDisabled();
    await expect(t(w, 'km-update')).toBeDisabled();
  }
  expect(errors).toEqual([]);
});

test('P3.C1: the numbers quoted in the lesson', async ({ page }) => {
  const w = await open(page);
  await configure(w, { preset: 'blobs', k: 3, seeding: 'random', start: 0 });
  await t(w, 'km-end').click();
  await expect(t(w, 'km-iter')).toHaveText('4');
  await expect(t(w, 'km-wcss')).toHaveText('82.24');
  await configure(w, { preset: 'blobs', k: 3, seeding: 'random', start: 5 });
  await t(w, 'km-end').click();
  await expect(t(w, 'km-iter')).toHaveText('4');
  await expect(t(w, 'km-wcss')).toHaveText('362.10');
  const sizes = (await w.locator('.legend li').allInnerTexts()).map((s) => +s.match(/(\d+) points/)![1]).sort((a, b) => a - b);
  expect(sizes).toEqual([10, 15, 50]);
  await t(w, 'km-seed-pp').click();
  await t(w, 'km-end').click();
  await expect(t(w, 'km-iter')).toHaveText('2');
  await expect(t(w, 'km-wcss')).toHaveText('82.24');
  await configure(w, { preset: 'moons', k: 2, seeding: 'random', start: 3 });
  await t(w, 'km-end').click();
  await expect(t(w, 'km-wcss')).toHaveText('198.84');
});

test('P3.C1: buttons follow the step order, reset and keyboard work, no NaN shown', async ({ page }) => {
  const w = await open(page);
  await expect(t(w, 'km-assign')).toBeEnabled();
  await expect(t(w, 'km-update')).toBeDisabled();
  await expect(t(w, 'km-wcss')).toHaveText('not yet');
  await t(w, 'km-assign').focus();
  await page.keyboard.press('Enter');
  await expect(t(w, 'km-update')).toBeEnabled();
  await expect(t(w, 'km-assign')).toBeDisabled();
  await expect(t(w, 'km-iter')).toHaveText('1');
  await t(w, 'km-update').focus();
  await page.keyboard.press('Space');
  await expect(t(w, 'km-assign')).toBeEnabled();
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
  await t(w, 'km-reset').click();
  await expect(t(w, 'km-iter')).toHaveText('0');
  expect(await w.getAttribute('data-assign')).toBe('');
  await t(w, 'km-assign').click();
  await SLIDER(w).fill('5');
  await expect(t(w, 'km-iter')).toHaveText('0');
  expect(await J(w, 'data-init')).toHaveLength(5);
});

test('P3.C1: keyboard only: Enter on Assign, then Enter again does the Update (focus follows the next step)', async ({ page }) => {
  const w = await open(page);
  await t(w, 'km-assign').focus();
  await page.keyboard.press('Enter');
  await expect(t(w, 'km-update')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(t(w, 'km-assign')).toBeFocused();
  await expect(t(w, 'km-iter')).toHaveText('1');
  expect((await J(w, 'data-hist')).length).toBe(2);
  await page.keyboard.press('Space');
  await expect(t(w, 'km-update')).toBeFocused();
  await expect(t(w, 'km-iter')).toHaveText('2');
});

test('P3.C1: Play steps by itself and stops at convergence; Lite Mode goes to the end at once', async ({ page }) => {
  const w = await open(page);
  await configure(w, { preset: 'blobs', k: 3, seeding: 'pp', start: 5 });
  await t(w, 'km-play').click();
  await expect(w).toHaveAttribute('data-converged', 'true', { timeout: 15000 });
  await expect(t(w, 'km-iter')).toHaveText('2');
  await expect(t(w, 'km-play')).toBeDisabled();
  const page2 = await page.context().newPage();
  await page2.addInitScript(() => { try { localStorage.setItem('lml-lite', 'on'); } catch { /* ignore */ } });
  await page2.goto(URL);
  const w2 = page2.locator('[data-testid="km-root"]');
  await ready(w2);
  await expect(page2.locator('html')).toHaveAttribute('data-lite', 'true');
  await w2.locator('[data-testid="km-play"]').click();
  await expect(w2).toHaveAttribute('data-converged', 'true', { timeout: 2000 });
  await page2.close();
});

test('P3.C1: 360 px layout, markers differ in shape, and a step is quick under 4x CPU throttling', async ({ page }) => {
  const w = await open(page);
  const over = await w.evaluate((root) => root.scrollWidth - root.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
  await SLIDER(w).fill('6');
  await t(w, 'km-assign').click();
  const shapes = await w.locator('svg[data-testid="km-plane"] path.pt').evaluateAll((els) => new Set(els.map((e) => (e.getAttribute('d') || '').replace(/[-\d.]+/g, '#'))).size);
  expect(shapes).toBeGreaterThanOrEqual(5);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ms: number[] = [];
  for (const id of ['km-update', 'km-assign', 'km-update', 'km-assign']) {
    const t0 = Date.now();
    await t(w, id).click();
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    ms.push(Date.now() - t0);
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log('P3.C1 step times under 4x throttling (ms, includes Playwright overhead):', ms.join(', '));
  expect(Math.max(...ms)).toBeLessThan(800);
});
