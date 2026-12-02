import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/neural-networks/normalization-layers/';
// NumPy reference of the widget (tests/data/P4.19-expected.json, made by the generator in the lesson plan notes).
const EXP = JSON.parse(readFileSync('tests/data/P4.19-expected.json', 'utf8')).exp;
const CASES: [string, string, number | null][] = [
  ['bn', 'bn', null], ['ln', 'ln', null], ['gn', 'gn1', 1], ['gn', 'gn2', 2], ['gn', 'gn4', 4], ['in', 'in', null], ['rms', 'rms', null],
];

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
  const w = page.locator('[data-testid="nc-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const J = (w: Locator, attr: string) => w.getAttribute(attr).then((s) => JSON.parse(s!));
const flat = (a: any): number[] => (Array.isArray(a) ? a.flat(Infinity) : [a]);

test('P4.19: counts, slices and numbers match NumPy for every layer, group count and slice', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  for (const [mode, key, g] of CASES) {
    await t(w, `nc-mode-${mode}`).click();
    if (g !== null) await t(w, `nc-g-${g}`).click();
    const ref = EXP[key];
    await expect(w).toHaveAttribute('data-count', String(ref.count));
    await expect(w).toHaveAttribute('data-size', String(ref.size));
    for (let k = 0; k < ref.count; k++) {
      await expect(w).toHaveAttribute('data-idx', String(k));
      const before: number[] = await J(w, 'data-before');
      const after: number[] = await J(w, 'data-after');
      const r = ref.groups[k];
      const rb = flat(r.before), ra = flat(r.after);
      expect(before.length).toBe(rb.length);
      before.forEach((v, i) => expect(Math.abs(v - rb[i])).toBeLessThan(1e-9));
      after.forEach((v, i) => expect(Math.abs(v - ra[i])).toBeLessThan(1e-9));
      expect(Math.abs(parseFloat((await w.getAttribute('data-stat'))!) - r.stat)).toBeLessThan(1e-9);
      await t(w, 'nc-step').click();
    }
    // after a full cycle the first slice is shown again
    await expect(w).toHaveAttribute('data-idx', '0');
  }
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P4.19: the counts quoted in the lesson (BatchNorm 4 over 12, LayerNorm 12 over 4, GroupNorm 8 over 6, InstanceNorm 16 over 3)', async ({ page }) => {
  const w = await open(page);
  const read = async (mode: string, g?: number) => {
    await t(w, `nc-mode-${mode}`).click();
    if (g) await t(w, `nc-g-${g}`).click();
    return [await w.getAttribute('data-count'), await w.getAttribute('data-size')];
  };
  expect(await read('bn')).toEqual(['4', '12']);
  expect(await read('ln')).toEqual(['12', '4']);
  expect(await read('gn', 2)).toEqual(['8', '6']);
  expect(await read('gn', 1)).toEqual(['4', '12']);
  expect(await read('in')).toEqual(['16', '3']);
  expect(await read('rms')).toEqual(['12', '4']);
  // the lesson's example numbers: after normalization the slice has mean 0 and variance close to 1
  await t(w, 'nc-mode-bn').click();
  const after: number[] = await J(w, 'data-after');
  const m = after.reduce((a, b) => a + b, 0) / after.length;
  const v = after.reduce((a, b) => a + (b - m) ** 2, 0) / after.length;
  expect(Math.abs(m)).toBeLessThan(1e-9);
  expect(Math.abs(v - 1)).toBeLessThan(1e-4);
});

test('P4.19: buttons use aria-pressed, work by keyboard, focus stays on a control, one update is fast', async ({ page }) => {
  const w = await open(page);
  const pressed = async () => w.locator('button[aria-pressed="true"]').allInnerTexts();
  expect(await pressed()).toEqual(['BatchNorm']);
  await t(w, 'nc-mode-rms').focus();
  await page.keyboard.press('Enter');
  expect(await pressed()).toEqual(['RMSNorm']);
  await expect(t(w, 'nc-mode-rms')).toBeFocused();
  await t(w, 'nc-mode-gn').click();
  expect((await pressed()).sort()).toEqual(['2 groups', 'GroupNorm']);
  await t(w, 'nc-step').focus();
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-idx', '1');
  await expect(t(w, 'nc-step')).toBeFocused();
  const ms = await page.evaluate(async () => {
    const b = document.querySelector('[data-testid="nc-mode-in"]') as HTMLButtonElement;
    const t0 = performance.now();
    b.click();
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    return performance.now() - t0;
  });
  expect(ms).toBeLessThan(400);
});

test('P4.19: Lite Mode has no Play button and the highlight is still shown', async ({ page }) => {
  const w = await open(page);
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; });
  await expect(w).toHaveAttribute('data-lite', 'true');
  await expect(t(w, 'nc-play')).toHaveCount(0);
  expect(await w.locator('polygon.hit').count()).toBeGreaterThan(0);
  expect(await w.locator('.bedge').count()).toBe(12);
});

test('P4.19: no horizontal overflow at 360 px and the labels of the cube do not overlap', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  for (const mode of ['bn', 'ln', 'gn', 'in', 'rms']) {
    await t(w, `nc-mode-${mode}`).click();
    expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    const boxes = await w.locator('svg.cube text').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }));
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      expect(a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3], `labels ${i} and ${j} overlap`).toBe(false);
    }
    // labels do not sit on top of cells either
    const svg = await w.locator('svg.cube').boundingBox();
    for (const b of boxes) { expect(b[0]).toBeGreaterThanOrEqual(svg!.x - 1); expect(b[2]).toBeLessThanOrEqual(svg!.x + svg!.width + 1); }
  }
});
