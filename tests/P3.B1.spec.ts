import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/ml/classic-algorithms/k-nearest-neighbors/';
// Predictions of every grid cell, computed with NumPy from the widget's own presets (same rules as the widget).
const EXPECTED = JSON.parse(readFileSync('tests/data/P3.B1-expected.json', 'utf8'));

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
  const w = page.locator('[data-testid="knn-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const SLIDER = (w: Locator) => w.getByRole('slider', { name: /k \(odd values\)/ });
const pct = (r: number, n: number) => `${Math.round((100 * r) / n)}%`;

async function setK(w: Locator, k: number) {
  await SLIDER(w).fill(String(k));
}

test('P3.B1: decision regions and accuracies match a NumPy reference (4 presets, several k, L2 and L1)', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  for (const id of ['blobs2', 'blobs3', 'moons', 'noisy']) {
    await t(w, `knn-preset-${id}`).click();
    const n = JSON.parse((await w.getAttribute('data-train'))!).length;
    const nTest = JSON.parse((await w.getAttribute('data-test'))!).length;
    for (const metric of ['l2', 'l1']) {
      await t(w, `knn-${metric}`).click();
      for (const k of [1, 3, 5, 9, 15, n]) {
        if (k === n) {
          await t(w, 'knn-all').click();
        } else {
          if (await t(w, 'knn-all').getAttribute('aria-pressed') === 'true') await t(w, 'knn-all').click();
          await setK(w, k);
        }
        const exp = EXPECTED[id][`${k}-${metric}`];
        await expect(t(w, 'knn-k')).toHaveText(String(k));
        expect(await w.getAttribute('data-grid')).toBe(exp.grid);
        await expect(t(w, 'knn-train-acc')).toHaveText(pct(exp.trainRight, n));
        await expect(t(w, 'knn-test-acc')).toHaveText(pct(exp.testRight, nTest));
      }
      // leave "all points" mode for the next round
      if (await t(w, 'knn-all').getAttribute('aria-pressed') === 'true') await t(w, 'knn-all').click();
    }
  }
  expect(errors).toEqual([]);
});

test('P3.B1: the numbers quoted in the lesson (k = 1 training accuracy 100%, k = all gives the majority share)', async ({ page }) => {
  const w = await open(page);
  await setK(w, 1);
  await expect(t(w, 'knn-train-acc')).toHaveText('100%');
  await expect(t(w, 'knn-test-acc')).toHaveText('74%');
  await setK(w, 15);
  await expect(t(w, 'knn-train-acc')).toHaveText('90%');
  await expect(t(w, 'knn-test-acc')).toHaveText('84%');
  await t(w, 'knn-all').click();
  await expect(t(w, 'knn-train-acc')).toHaveText('58%');
  await expect(t(w, 'knn-test-acc')).toHaveText('50%');
  await expect(t(w, 'knn-status')).toContainText('number of points');
  // every cell predicts one class
  const grid = (await w.getAttribute('data-grid'))!;
  expect(new Set(grid.split('')).size).toBe(1);
  await t(w, 'knn-preset-noisy').click();
  await t(w, 'knn-all').click(); // switch the all-points mode off
  await setK(w, 1);
  await expect(t(w, 'knn-test-acc')).toHaveText('78%');
  await setK(w, 5);
  await expect(t(w, 'knn-test-acc')).toHaveText('88%');
  await t(w, 'knn-preset-moons').click();
  await setK(w, 3);
  await expect(t(w, 'knn-train-acc')).toHaveText('94%');
  await expect(t(w, 'knn-test-acc')).toHaveText('98%');
});

test('P3.B1: keyboard adds a point at the cursor and the region under it follows (k = 1); undo removes it', async ({ page }) => {
  const w = await open(page);
  await t(w, 'knn-preset-empty').click();
  await expect(t(w, 'knn-n')).toHaveText('0');
  await expect(t(w, 'knn-test-acc')).toHaveText('no test set');
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
  const plane = t(w, 'knn-plane');
  await plane.focus();
  await page.keyboard.press('Enter'); // class 0 at (5, 5)
  await expect(t(w, 'knn-n')).toHaveText('1');
  await t(w, 'knn-class-1').click();
  await plane.focus();
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowRight'); // +2 units
  await page.keyboard.press('Space');
  await expect(t(w, 'knn-n')).toHaveText('2');
  await setK(w, 1);
  const pts = JSON.parse((await w.getAttribute('data-train'))!);
  expect(pts).toEqual([[5, 5, 0], [7, 5, 1]]);
  const grid = (await w.getAttribute('data-grid'))!;
  const G = 48;
  const cell = (x: number, y: number) => grid[Math.floor((y / 10) * G) * G + Math.floor((x / 10) * G)];
  expect(cell(4.5, 5)).toBe('0');
  expect(cell(7.9, 5)).toBe('1');
  await expect(t(w, 'knn-train-acc')).toHaveText('100%');
  await t(w, 'knn-undo').click();
  await expect(t(w, 'knn-n')).toHaveText('1');
  expect(new Set((await w.getAttribute('data-grid'))!.split('')).size).toBe(1);
});

test('P3.B1: a tap adds a point in add mode and only moves the cursor in cursor mode', async ({ page }) => {
  const w = await open(page);
  const plane = t(w, 'knn-plane');
  const n0 = +(await t(w, 'knn-n').innerText());
  await plane.scrollIntoViewIfNeeded();
  const box = (await plane.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.5);
  await expect(t(w, 'knn-n')).toHaveText(String(n0 + 1));
  const pts = JSON.parse((await w.getAttribute('data-train'))!);
  const last = pts[pts.length - 1];
  expect(last[0]).toBeGreaterThan(2.3);
  expect(last[0]).toBeLessThan(2.7);
  expect(last[1]).toBeGreaterThan(4.8);
  expect(last[1]).toBeLessThan(5.2);
  await t(w, 'knn-mode-probe').click();
  const box2 = (await plane.boundingBox())!; // the page may have scrolled
  await page.mouse.click(box2.x + box2.width * 0.75, box2.y + box2.height * 0.5);
  await expect(t(w, 'knn-n')).toHaveText(String(n0 + 1));
  await expect(t(w, 'knn-probe')).toContainText('Cursor (7.5');
  await t(w, 'knn-reset').click();
  await expect(t(w, 'knn-n')).toHaveText(String(n0));
});

test('P3.B1: slider moves in odd steps, caps at the number of points, and an update is quick under 4x CPU throttling', async ({ page }) => {
  const w = await open(page);
  await expect(SLIDER(w)).toHaveAttribute('step', '2');
  await expect(SLIDER(w)).toHaveAttribute('min', '1');
  await expect(SLIDER(w)).toHaveAttribute('max', '39');
  await t(w, 'knn-preset-moons').click();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ms: number[] = [];
  for (const k of [3, 9, 21, 33]) {
    const t0 = Date.now();
    await setK(w, k);
    await expect(t(w, 'knn-k')).toHaveText(String(k));
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    ms.push(Date.now() - t0);
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log('P3.B1 update times under 4x throttling (ms, includes Playwright overhead):', ms.join(', '));
  expect(Math.max(...ms)).toBeLessThan(800);
});

test('P3.B1: nothing overflows 360 px and the plane is keyboard focusable', async ({ page }) => {
  const w = await open(page);
  const over = await w.evaluate((root) => root.scrollWidth - root.clientWidth);
  expect(over).toBeLessThanOrEqual(1);
  await t(w, 'knn-plane').focus();
  await expect(t(w, 'knn-plane')).toBeFocused();
  await w.getByRole('radio', { name: /Three blobs/ }).click();
  await expect(w.locator('.pt.f2').first()).toBeVisible(); // third class drawn as triangles
});
