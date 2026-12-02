import { test, expect, type Page, type Locator } from '@playwright/test';
import { IMAGES, KERNELS, crossCorrelate, convolve, flip, kernelGradient, biasGradient, GRAD_UPSTREAM, shiftReport, SHIFT_START, SHIFT_MAX } from '../src/widgets/vision/convolutionFns';

const URL = '/vision/the-convolution-operation/';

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

const X = IMAGES[0].pixels;
const V = KERNELS[3][0].k;

test('P5.2 logic: the worked example, the flip, sizes, bias', () => {
  expect(crossCorrelate(X, V)).toEqual([[-1, 21, 23], [-1, 23, 22], [1, 21, 21]]);
  expect(convolve(X, V)).toEqual([[1, -21, -23], [1, -23, -22], [-1, -21, -21]]);
  expect(crossCorrelate(X, V, 1)).toEqual([[0, 22, 24], [0, 24, 23], [2, 22, 22]]);
  expect(flip([[1, 2], [3, 4]])).toEqual([[4, 3], [2, 1]]);
  expect(crossCorrelate(X, KERNELS[2][0].k).length).toBe(4);
  expect(crossCorrelate(X, KERNELS[3][1].k).flat().every((v) => Math.abs(v) <= 2)).toBe(true);
  // exercise numbers
  expect(crossCorrelate([[5, 6], [7, 8]], [[1, 2], [3, 4]])).toEqual([[70]]);
  expect(convolve([[5, 6], [7, 8]], [[1, 2], [3, 4]])).toEqual([[60]]);
  expect(crossCorrelate(X, KERNELS[3][1].k)[0][0]).toBe(0);
  expect(crossCorrelate([[2, 7, 9], [1, 9, 9], [1, 8, 7]], KERNELS[3][1].k)).toEqual([[-2]]);
});

test('P5.2 logic: kernel gradient is the image cross-correlated with G (PyTorch autograd values)', () => {
  expect(kernelGradient(X, GRAD_UPSTREAM)).toEqual([[8, 2, 4], [3, 2, 4], [3, 3, 3]]);
  expect(biasGradient(GRAD_UPSTREAM)).toBe(3);
  const x3 = [[1, 2, 3], [4, 5, 6], [7, 8, 9]];
  expect(kernelGradient(x3, [[2, 0], [1, -1]])).toEqual([[1, 3], [7, 9]]);
  // finite differences on L = sum(G * y) (G fixed), so dL/dK is exactly the formula
  const L = (K: number[][]) => crossCorrelate(X, K).flat().reduce((s, v, n) => s + v * GRAD_UPSTREAM.flat()[n], 0);
  const eps = 1e-3;
  for (let a = 0; a < 3; a++) for (let c = 0; c < 3; c++) {
    const Kp = V.map((r) => r.slice()), Km = V.map((r) => r.slice());
    Kp[a][c] += eps; Km[a][c] -= eps;
    expect((L(Kp) - L(Km)) / (2 * eps)).toBeCloseTo(kernelGradient(X, GRAD_UPSTREAM)[a][c], 6);
  }
});

test('P5.2 logic: shift report counts (14 responses everywhere, losses near the border)', () => {
  const core = (r: number, c: number) => shiftReport(r, c).total - shiftReport(r, c).lost;
  for (let r = 0; r <= SHIFT_MAX; r++) for (let c = 0; c <= SHIFT_MAX; c++) expect(shiftReport(r, c).total).toBe(14);
  expect(shiftReport(...SHIFT_START).lost).toBe(0);
  expect(core(1, 3)).toBe(12);
  expect(core(3, 0)).toBe(7);
  expect(core(0, 3)).toBe(8);
  expect(core(7, 7)).toBe(3);
  for (const [r, c] of [[2, 3], [4, 3], [5, 3], [3, 2], [3, 4], [3, 5], [5, 5], [2, 2]]) expect(shiftReport(r, c).lost, `${r},${c}`).toBe(0);
  // equivariance of the full map: the moved map is the start map moved by the same amount
  const a = shiftReport(3, 3).full, b = shiftReport(4, 5).full;
  for (let i = 0; i < a.length; i++) for (let j = 0; j < a.length; j++) {
    const src = i - 1 >= 0 && j - 2 >= 0 ? a[i - 1][j - 2] : 0;
    expect(b[i][j]).toBe(src);
  }
});

test('P5.2 slider: steps through positions, edits the kernel, flips, keyboard', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="cv-root"]');
  await ready(w);
  expect(await data(w, 'data-out')).toEqual([[-1, 21, 23], [-1, 23, 22], [1, 21, 21]]);
  await expect(t(w, 'cv-readout')).toContainText('Position 1 of 9');
  await expect(t(w, 'cv-readout')).toContainText('= −1');
  await t(w, 'cv-next').click();
  await expect(t(w, 'cv-readout')).toContainText('Position 2 of 9');
  await expect(t(w, 'cv-readout')).toContainText('21');
  await expect(w).toHaveAttribute('data-total', '21');
  // previous wraps around
  await t(w, 'cv-prev').click();
  await t(w, 'cv-prev').click();
  await expect(w).toHaveAttribute('data-pos', '8');
  // keyboard: arrow keys move among the feature-map cells and keep focus there
  await t(w, 'cv-out-2-2').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(w).toHaveAttribute('data-pos', '7');
  await expect(t(w, 'cv-out-2-1')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(w).toHaveAttribute('data-pos', '4');
  await expect(t(w, 'cv-out-1-1')).toBeFocused();
  // edit the kernel: centre only copies the pixel at the middle of each window
  await t(w, 'cv-preset-copy').click();
  expect(await data(w, 'data-out')).toEqual([1, 2, 3].map((i) => [1, 2, 3].map((j) => X[i][j])));
  await t(w, 'cv-kin-0-0').fill('3');
  await expect(w).toHaveAttribute('data-kernel', JSON.stringify([[3, 0, 0], [0, 1, 0], [0, 0, 0]]));
  expect((await data(w, 'data-out'))[0][0]).toBe(3 * X[0][0] + X[1][1]);
  // bias
  await t(w, 'cv-bias').fill('2');
  expect((await data(w, 'data-out'))[0][0]).toBe(3 * X[0][0] + X[1][1] + 2);
  // flip and kernel size
  await t(w, 'cv-preset-vedge').click();
  await t(w, 'cv-bias').fill('0');
  await t(w, 'cv-conv').click();
  expect(await data(w, 'data-out')).toEqual(convolve(X, V));
  await t(w, 'cv-xcorr').click();
  await t(w, 'cv-k2').click();
  const out2 = await data(w, 'data-out');
  expect(out2.length).toBe(4);
  expect(out2).toEqual(crossCorrelate(X, KERNELS[2][0].k));
  await expect(t(w, 'cv-readout')).toContainText('of 16');
  await t(w, 'cv-img-plus').click();
  expect(await data(w, 'data-out')).toEqual(crossCorrelate(IMAGES[1].pixels, KERNELS[2][0].k));
  expect(errors).toEqual([]);
});

test('P5.2 shift widget: moves, counts the responses outside the valid map, resets', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="cs-root"]');
  await ready(w);
  await expect(w).toHaveAttribute('data-lost', '0');
  await t(w, 'cs-right').click();
  await expect(w).toHaveAttribute('data-c', '4');
  await expect(w).toHaveAttribute('data-lost', '0');
  await t(w, 'cs-reset').click();
  for (let i = 0; i < 3; i++) await t(w, 'cs-left').click();
  await expect(w).toHaveAttribute('data-c', '0');
  await expect(w).toHaveAttribute('data-lost', '7');
  await expect(t(w, 'cs-status')).toContainText('7 of the 14');
  // the edge stops the L
  await t(w, 'cs-left').click();
  await expect(w).toHaveAttribute('data-c', '0');
  expect(errors).toEqual([]);
});

test('P5.2 gradient widget: each kernel entry adds its nine terms', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="kg-root"]');
  await ready(w);
  const dk = await data(w, 'data-dk');
  expect(dk).toEqual([[8, 2, 4], [3, 2, 4], [3, 3, 3]]);
  for (const [a, c] of [[0, 0], [1, 2], [2, 1]]) {
    await t(w, `kg-sel-${a}-${c}`).click();
    await expect(w).toHaveAttribute('data-total', String(dk[a][c]));
  }
  await expect(t(w, 'kg-readout')).toContainText('bias gradient');
  expect(errors).toEqual([]);
});

test('P5.2 widgets fit a phone and stay inside the page', async ({ page }) => {
  await page.goto(URL);
  for (const id of ['cv-root', 'cs-root', 'kg-root']) {
    const w = page.locator(`[data-testid="${id}"]`);
    await ready(w);
    const box = await w.boundingBox();
    const vw = page.viewportSize()!.width;
    expect(box!.x + box!.width, id).toBeLessThanOrEqual(vw + 1);
    const over = await w.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(over, id).toBeLessThanOrEqual(1);
  }
});
