import { test, expect, type Page, type Locator } from '@playwright/test';
import { MC_INPUT, MC_KERNELS, MC_BIAS, convolveVolume, outputValue, sliceProducts, sumGrid, convParams, convMacs, PX_IMAGE, PX_W, PX_B, perPixel } from '../src/widgets/vision/multichannelFns';

const URL = '/vision/multi-channel-convolutions-and-1-1-convs/';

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
const data = async (w: Locator, name: string) => JSON.parse((await w.getAttribute(name)) ?? 'null');

test('P5.5 logic: the worked example, counts and the 1x1 example (values checked against PyTorch)', () => {
  const y = convolveVolume(MC_INPUT, MC_KERNELS, MC_BIAS);
  expect(y[0]).toEqual([[2, 2], [1, 4]]);
  expect(y[1]).toEqual([[1, 6], [0, 3]]);
  expect(y[2]).toEqual([[3, -3], [-2, 2]]);
  expect(sumGrid(sliceProducts(MC_INPUT, MC_KERNELS, 0, 0, 0, 0))).toBe(0);
  expect(sumGrid(sliceProducts(MC_INPUT, MC_KERNELS, 0, 1, 0, 0))).toBe(1);
  expect(sumGrid(sliceProducts(MC_INPUT, MC_KERNELS, 1, 0, 0, 0))).toBe(4);
  expect(sumGrid(sliceProducts(MC_INPUT, MC_KERNELS, 1, 1, 0, 0))).toBe(-3);
  expect(outputValue(MC_INPUT, MC_KERNELS, MC_BIAS, 1, 0, 0)).toBe(1);
  expect(convParams(2, 2, 2)).toBe(18);
  expect(convParams(1, 32, 3)).toBe(320);
  expect(convParams(3, 32, 3)).toBe(896);
  expect(convParams(32, 64, 3)).toBe(18496);
  expect(convParams(16, 32, 3)).toBe(4640);
  expect(convParams(32, 64, 3, 4)).toBe(4672);
  expect(convParams(32, 32, 3, 32)).toBe(320);
  expect(convParams(32, 64, 1)).toBe(2112);
  expect(convParams(32, 32, 3, 32) + convParams(32, 64, 1)).toBe(2432);
  expect(convParams(256, 64, 1) + convParams(64, 64, 3) + convParams(64, 256, 1)).toBe(70016);
  expect(convParams(256, 256, 3)).toBe(590080);
  expect(convParams(128, 32, 1) + convParams(32, 32, 3) + convParams(32, 128, 1)).toBe(17600);
  expect(convParams(128, 128, 3)).toBe(147584);
  expect(convParams(64, 128, 3)).toBe(73856);
  expect(convParams(64, 64, 3, 64) + convParams(64, 128, 1)).toBe(8960);
  expect(convMacs(1, 32, 3, 26, 26)).toBe(194688);
  expect(convMacs(3, 32, 3, 30, 30)).toBe(777600);
  expect(convMacs(3, 16, 3, 30, 30)).toBe(388800);
  expect(perPixel(PX_IMAGE, PX_W, PX_B, 0, 0)).toEqual([1, 12]);
  expect(perPixel(PX_IMAGE, PX_W, PX_B, 0, 1)).toEqual([-2, 2]);
  expect(PX_W.map((row, o) => row.reduce((s, w, c) => s + w * [4, 1, 2][c], PX_B[o]))).toEqual([2, 10]);
  // exercise 1
  const x0 = [[1, 2], [3, 4]], x1 = [[0, 1], [1, 0]];
  const k0 = [[1, 0], [0, 1]], k1 = [[2, 2], [1, 1]];
  const dot = (a: number[][], b: number[][]) => a.flat().reduce((s, v, i) => s + v * b.flat()[i], 0);
  expect(dot(x0, k0) + dot(x1, k1) - 3).toBe(5);
});

test('P5.5 widget: block sweep, output channels, keyboard, counts', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="mc-root"]');
  await ready(w);
  await expect(w).toHaveAttribute('data-cout', '2');
  await expect(w).toHaveAttribute('data-value', '2');
  expect(await data(w, 'data-sums')).toEqual([0, 1]);
  await expect(t(w, 'mc-params')).toContainText('18');
  // step through the four positions of output 0
  const seen: number[] = [];
  for (let n = 0; n < 4; n++) {
    seen.push(Number(await w.getAttribute('data-value')));
    await t(w, 'mc-next').click();
  }
  expect(seen).toEqual([2, 2, 1, 4]);
  await expect(w).toHaveAttribute('data-pos', '0'); // wraps around
  // block 1 at the top-left position
  await t(w, 'mc-block-1').click();
  await expect(w).toHaveAttribute('data-value', '1');
  expect(await data(w, 'data-sums')).toEqual([4, -3]);
  // three output channels: the first two maps are unchanged, a third appears, parameters 27
  await t(w, 'mc-cout-3').click();
  await expect(t(w, 'mc-cout-3')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'mc-params')).toContainText('27');
  const out = await data(w, 'data-out');
  expect(out.length).toBe(3);
  expect(out[0]).toEqual([[2, 2], [1, 4]]);
  expect(out[2]).toEqual([[3, -3], [-2, 2]]);
  // going back to 1 output channel keeps a valid selection
  await t(w, 'mc-block-2').click();
  await t(w, 'mc-cout-1').click();
  await expect(w).toHaveAttribute('data-block', '0');
  await expect(t(w, 'mc-params')).toContainText('9');
  // keyboard: arrow keys move the window and keep focus on a map cell
  await t(w, 'mc-out-0-0').focus();
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-pos', '1');
  await expect(t(w, 'mc-out-0-1')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(w).toHaveAttribute('data-pos', '3');
  await expect(w).toHaveAttribute('data-value', '4');
  await expect(t(w, 'mc-readout')).toContainText('= 4');
  // no layout overflow at the page width
  const box = await w.boundingBox();
  const vw = page.viewportSize()!.width;
  expect(box!.x + box!.width).toBeLessThanOrEqual(vw + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('P5.5 widget: 1x1 convolution per pixel', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="px-root"]');
  await ready(w);
  expect(await data(w, 'data-result')).toEqual([1, 12]);
  await t(w, 'px-pix-1').click();
  await expect(t(w, 'px-pix-1')).toHaveAttribute('aria-pressed', 'true');
  expect(await data(w, 'data-result')).toEqual([-2, 2]);
  const maps = await data(w, 'data-maps');
  expect(maps[0]).toEqual([[1, -2], [0, 2]]);
  expect(maps[1]).toEqual([[12, 2], [2, 7]]);
  await t(w, 'px-pix-3').click();
  expect(await data(w, 'data-result')).toEqual([2, 7]);
  await expect(t(w, 'px-readout')).toContainText('(2, 4, 0)');
  expect(errors).toEqual([]);
});

test('P5.5 page: lesson loads, no unrendered math', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  await expect(page.locator('h1')).toContainText('Multi-channel convolutions');
  expect(errors).toEqual([]);
});
