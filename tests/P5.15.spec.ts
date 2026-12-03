import { test, expect, type Page, type Locator } from '@playwright/test';
import { patchInfo, shuffled, fmtInt, PATCH_SIZES } from '../src/widgets/vision/vitPatchFns';

const URL = '/vision/vision-transformers/';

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
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);

test('P5.15 data: patch counts, numbers per patch, scores and the shuffle', () => {
  expect([...PATCH_SIZES]).toEqual([8, 16, 32, 56]);
  expect(patchInfo(16)).toEqual({ side: 14, n: 196, tokens: 197, perPatch: 768, scores: 38809 });
  expect(patchInfo(8).n).toBe(784);
  expect(patchInfo(8).scores).toBe(616225);
  expect(patchInfo(32)).toMatchObject({ n: 49, perPatch: 3072, scores: 2500 });
  expect(patchInfo(56)).toMatchObject({ n: 16, perPatch: 9408, scores: 289 });
  for (const p of PATCH_SIZES) expect(patchInfo(p).n * patchInfo(p).perPatch).toBe(224 * 224 * 3);
  expect(patchInfo(8).scores / patchInfo(16).scores).toBeCloseTo(15.88, 2);
  // 384 x 384 with 16 x 16 patches (lesson text): 577 tokens, 332,929 scores, 8.6 times 224
  expect(577 ** 2).toBe(332929);
  expect(577 ** 2 / 197 ** 2).toBeCloseTo(8.58, 2);
  // Swin stage 1 (lesson text)
  expect(56 ** 2).toBe(3136);
  expect(3136 ** 2).toBe(9834496);
  expect(64 * 49 ** 2).toBe(153664);
  expect(112 ** 2 * 112 ** 2).toBe(157351936);
  expect(256 * 49 ** 2).toBe(614656);
  // shuffle: a permutation, fixed, not the identity
  for (const n of [4, 16, 49, 196, 784]) {
    const s = shuffled(n);
    expect([...s].sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i));
    expect(s).toEqual(shuffled(n));
    expect(s.every((v, i) => v === i)).toBe(false);
  }
  expect(fmtInt(38809)).toBe('38,809');
  // parameter arithmetic from the lesson
  expect(768 * 16 * 16 * 3 + 768).toBe(590592);
  expect(590592 + 768 + 151296 + 12 * 7087872 + 1536 + 769000).toBe(86567656);
  expect(2362368 + 4722432 + 3072).toBe(7087872);
  expect(32 * 32 * 3 * 768 + 768).toBe(2360064);
  expect(577 * 768).toBe(443136);
  expect(443136 - 151296).toBe(291840);
  const e = [0.665, 0.245, 0.09];
  expect(e[0] * 10 + e[1] * 0 + e[2] * 4).toBeCloseTo(7.01, 2);
});

test('P5.15 widget: patch size, tokens, scores, shuffle', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.vp');
  await ready(w);
  await expect(t(w, 'vp-grid')).toContainText('14 × 14 = 196');
  await expect(t(w, 'vp-grid')).toContainText('197');
  await expect(t(w, 'vp-numbers')).toContainText('768');
  await expect(t(w, 'vp-scores')).toContainText('38,809');
  await expect(t(w, 'vp-size-16')).toHaveAttribute('aria-pressed', 'true');
  await t(w, 'vp-size-8').click();
  await expect(t(w, 'vp-grid')).toContainText('784');
  await expect(t(w, 'vp-numbers')).toContainText('192');
  await expect(t(w, 'vp-scores')).toContainText('616,225');
  await expect(t(w, 'vp-scores')).toContainText('15.9');
  await expect(t(w, 'vp-size-8')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'vp-size-16')).toHaveAttribute('aria-pressed', 'false');
  await t(w, 'vp-size-32').click();
  await expect(t(w, 'vp-grid')).toContainText('7 × 7 = 49');
  await expect(t(w, 'vp-numbers')).toContainText('3,072');
  await expect(t(w, 'vp-scores')).toContainText('2,500');
  await t(w, 'vp-size-56').click();
  await expect(t(w, 'vp-grid')).toContainText('4 × 4 = 16');
  await expect(t(w, 'vp-scores')).toContainText('289');
  // shuffle keeps the controls usable and changes the picture and the message
  await t(w, 'vp-size-32').click();
  const before = await t(w, 'vp-canvas').evaluate((c) => (c as HTMLCanvasElement).toDataURL());
  await t(w, 'vp-shuffled').click();
  await expect(t(w, 'vp-status')).toContainText('new order');
  await expect(t(w, 'vp-shuffled')).toHaveAttribute('aria-pressed', 'true');
  const after = await t(w, 'vp-canvas').evaluate((c) => (c as HTMLCanvasElement).toDataURL());
  expect(after).not.toBe(before);
  await t(w, 'vp-ordered').click();
  const back = await t(w, 'vp-canvas').evaluate((c) => (c as HTMLCanvasElement).toDataURL());
  expect(back).toBe(before);
  // the picture is not blank
  const nonBlank = await t(w, 'vp-canvas').evaluate((c) => {
    const d = (c as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, 448, 448).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
    return n;
  });
  expect(nonBlank).toBeGreaterThan(448 * 448 * 0.9);
  expect(errors).toEqual([]);
});

test('P5.15 widget: keyboard and 360 px layout', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(URL);
  const w = page.locator('.vp');
  await ready(w);
  const b = t(w, 'vp-size-8');
  await b.focus();
  await page.keyboard.press('Enter');
  await expect(b).toHaveAttribute('aria-pressed', 'true');
  await expect(b).toBeFocused();
  for (const id of ['vp-size-8', 'vp-size-16', 'vp-size-32', 'vp-size-56', 'vp-ordered', 'vp-shuffled']) {
    const box = await t(w, id).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(30);
  }
  const wb = await w.boundingBox();
  expect(wb!.width).toBeLessThanOrEqual(360);
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scroll).toBeLessThanOrEqual(360);
  const canvas = await t(w, 'vp-canvas').boundingBox();
  expect(canvas!.width).toBeLessThanOrEqual(320.5);
});

test('P5.15 widget: Lite Mode has no transitions or animation', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'true'));
  await page.goto(URL);
  await page.evaluate(() => document.documentElement.setAttribute('data-lite', 'true'));
  const w = page.locator('.vp');
  await ready(w);
  const anim = await w.locator('button').first().evaluate((el) => getComputedStyle(el).animationName);
  expect(['none', '']).toContain(anim);
});
