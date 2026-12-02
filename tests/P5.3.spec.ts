import { test, expect, type Page, type Locator } from '@playwright/test';
import { N, OUT, PRESETS, scene, filter, range, patchOf, dot, gradientAt, kernelSum, correlate3, resolveDisplay } from '../src/widgets/vision/kernelsFns';

const URL = '/vision/kernels-as-feature-detectors/';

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
  const w = page.locator('[data-testid="kfl-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = (s: string | null) => parseFloat((s ?? '').replace('−', '-'));

test('P5.3: the numbers of the lesson (pure functions)', () => {
  const P = [10, 10, 90, 10, 10, 90, 10, 10, 90];
  const K = (id: string) => PRESETS.find((p) => p.id === id)!;
  const val = (id: string, p: number[]) => dot(p, K(id).kernels[0]) * K(id).factor;
  expect(val('box', P)).toBeCloseTo(36.667, 3);
  expect(val('gauss', P)).toBeCloseTo(30, 9);
  expect(val('sobelx', P)).toBe(320);
  expect(val('sobely', P)).toBe(0);
  expect(val('prewittx', P)).toBe(240);
  expect(val('laplacian', P)).toBe(80);
  expect(val('sharpen', P)).toBe(-70);
  const flat = new Array(9).fill(50);
  for (const id of ['box', 'gauss', 'sharpen']) expect(val(id, flat)).toBeCloseTo(50, 9);
  for (const id of ['sobelx', 'sobely', 'prewittx', 'prewitty', 'laplacian']) expect(val(id, flat)).toBe(0);
  const corner = [10, 10, 10, 10, 10, 90, 10, 90, 90];
  const mag = K('magnitude').kernels;
  const gx = dot(corner, mag[0]), gy = dot(corner, mag[1]);
  expect([gx, gy]).toEqual([240, 240]);
  expect(Math.hypot(gx, gy)).toBeCloseTo(339.411, 3);
  expect((Math.atan2(gy, gx) * 180) / Math.PI).toBeCloseTo(45, 9);
  // weight sums: blur and sharpen 1, edge kernels 0
  for (const p of PRESETS) {
    if (p.magnitude) continue;
    const s = kernelSum(p);
    expect(Math.abs(s - (['identity', 'box', 'gauss', 'sharpen'].includes(p.id) ? 1 : 0))).toBeLessThan(1e-12);
  }
  // ranges quoted in the lesson (input 0 to 255)
  const lim = (id: string) => { const k = K(id).kernels[0]; return [255 * k.filter((v) => v < 0).reduce((a, b) => a + b, 0), 255 * k.filter((v) => v > 0).reduce((a, b) => a + b, 0)]; };
  expect(lim('sobelx')).toEqual([-1020, 1020]);
  expect(lim('laplacian')).toEqual([-1020, 1020]);
  expect(lim('sharpen')).toEqual([-1020, 1275]);
  // flat region of the scene: inside the disc the Sobel output is exactly 0, and on the ramp it is small and positive
  const img = scene(0);
  const out = filter(img, K('sobelx'));
  expect(out[26 * OUT + 24]).toBe(0);
  const ramp = out[2 * OUT + 2];
  expect(ramp).toBeGreaterThanOrEqual(4);
  expect(ramp).toBeLessThanOrEqual(12);
  // two passes (column then row) equal Sobel x
  const a = scene(12);
  const full = correlate3(a, K('sobelx').kernels[0]);
  const colk = [1, 2, 1];
  let maxErr = 0;
  for (let r = 0; r < OUT; r++) for (let c = 0; c < OUT; c++) {
    let s = 0;
    for (let i = 0; i < 3; i++) s += colk[i] * (a[(r + i) * N + c + 2] - a[(r + i) * N + c]);
    maxErr = Math.max(maxErr, Math.abs(s - full[r * OUT + c]));
  }
  expect(maxErr).toBe(0);
  expect(resolveDisplay('auto', K('sobelx'))).toBe('signed');
  expect(resolveDisplay('auto', K('box'))).toBe('clip');
  expect(resolveDisplay('auto', K('magnitude'))).toBe('abs');
});

test('P5.3: every kernel shows the right sum, range and pixel arithmetic', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  const img = scene(0);
  for (const p of PRESETS) {
    await t(w, `kfl-k-${p.id}`).click();
    const out = filter(img, p);
    const rg = range(out);
    await expect(w).toHaveAttribute('data-preset', p.id);
    expect(Math.abs(num(await w.getAttribute('data-min')) - rg.min)).toBeLessThan(0.011);
    expect(Math.abs(num(await w.getAttribute('data-max')) - rg.max)).toBeLessThan(0.011);
    if (!p.magnitude) expect(Math.abs(num(await w.getAttribute('data-sum')) - kernelSum(p))).toBeLessThan(0.001);
    const [r, c] = (await w.getAttribute('data-sel'))!.split(',').map(Number);
    expect(Math.abs(num(await w.getAttribute('data-out')) - out[r * OUT + c])).toBeLessThan(0.011);
  }
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P5.3: arrow keys, Shift and clicking move the selected pixel; the magnitude readout matches', async ({ page }) => {
  const w = await open(page);
  const frame = t(w, 'kfl-in');
  await frame.focus();
  const sel = async () => (await w.getAttribute('data-sel'))!.split(',').map(Number);
  const [r0, c0] = await sel();
  await page.keyboard.press('ArrowRight');
  expect(await sel()).toEqual([r0, c0 + 1]);
  await page.keyboard.press('ArrowDown');
  expect(await sel()).toEqual([r0 + 1, c0 + 1]);
  await page.keyboard.press('Shift+ArrowLeft');
  expect(await sel()).toEqual([r0 + 1, c0 - 4]);
  for (let i = 0; i < 20; i++) await page.keyboard.press('Shift+ArrowUp');
  expect((await sel())[0]).toBe(0);
  for (let i = 0; i < 30; i++) await page.keyboard.press('Shift+ArrowRight');
  expect((await sel())[1]).toBe(OUT - 1);
  // click the middle of the output picture: pixel (40, 40) of 80 maps to patch top-left (39, 39)
  await t(w, 'kfl-out').click({ position: { x: (await t(w, 'kfl-out').boundingBox())!.width * 0.5, y: (await t(w, 'kfl-out').boundingBox())!.height * 0.5 } });
  const [r, c] = await sel();
  expect(Math.abs(r - 39)).toBeLessThanOrEqual(1);
  expect(Math.abs(c - 39)).toBeLessThanOrEqual(1);
  await t(w, 'kfl-k-magnitude').click();
  const g = gradientAt(scene(0), r, c);
  const [r2, c2] = await sel();
  const g2 = gradientAt(scene(0), r2, c2);
  expect(Math.abs(num(await t(w, 'kfl-result').innerText()) - g2.mag)).toBeLessThan(0.06);
  expect(Math.abs(num(await t(w, 'kfl-angle').innerText()) - g2.angle)).toBeLessThan(0.06);
  expect(g.mag).toBeGreaterThanOrEqual(0);
});

test('P5.3: display rules, legend and noise', async ({ page }) => {
  const w = await open(page);
  await t(w, 'kfl-k-sobelx').click();
  await expect(w).toHaveAttribute('data-mode', 'signed');
  await expect(t(w, 'kfl-legend')).toContainText('negative');
  await t(w, 'kfl-d-clip').click();
  await expect(w).toHaveAttribute('data-mode', 'clip');
  await expect(t(w, 'kfl-d-clip')).toHaveAttribute('aria-pressed', 'true');
  await t(w, 'kfl-d-abs').click();
  await expect(w).toHaveAttribute('data-mode', 'abs');
  await t(w, 'kfl-d-rescale').click();
  await expect(t(w, 'kfl-legend')).toContainText('smallest');
  await t(w, 'kfl-d-auto').click();
  await t(w, 'kfl-k-box').click();
  await expect(w).toHaveAttribute('data-mode', 'clip');
  // noise changes the range of an edge kernel much more than the range of a blur
  await t(w, 'kfl-k-laplacian').click();
  const before = num(await w.getAttribute('data-max'));
  await t(w, 'kfl-noise-25').click();
  const after = num(await w.getAttribute('data-max'));
  expect(after).toBeGreaterThan(before);
  const exp = range(filter(scene(25), PRESETS.find((p) => p.id === 'laplacian')!)).max;
  expect(Math.abs(after - exp)).toBeLessThan(0.011);
});

test('P5.3: a photo is accepted, shrunk and used (no upload)', async ({ page }) => {
  const errors = watchErrors(page);
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  const w = await open(page);
  await expect(t(w, 'kfl-photo-btn')).toBeDisabled();
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const n0 = requests.length;
  await t(w, 'kfl-file').setInputFiles({ name: 'dot.png', mimeType: 'image/png', buffer: png });
  await expect(t(w, 'kfl-photo-btn')).toBeEnabled();
  await expect(t(w, 'kfl-photo-btn')).toHaveAttribute('aria-pressed', 'true');
  await expect(w).toContainText('shrunk to 80 by 80');
  expect(requests.slice(n0).filter((u) => !u.startsWith('blob:') && !u.startsWith('data:'))).toEqual([]);
  expect(errors).toEqual([]);
});
