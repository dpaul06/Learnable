import { test, expect, type Page, type Locator } from '@playwright/test';
import { MODEL, decode, nearestCode, lineBetween, parseDigits, classAnchor, neighbourAgreement } from '../src/widgets/generative/autoencoderDigitsFns';
import spiral from '../src/widgets/generative/autoencoderSpiralData.json' with { type: 'json' };
import { PHONE_MS } from './phone-budget';

const URL = '/generative/autoencoders/';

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
const pixels = async (loc: Locator) => JSON.parse('[' + (await loc.getAttribute('data-pixels')) + ']') as number[];

async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="ae-root"]');
  await ready(w);
  return w;
}

test('P8.2: the TypeScript decoder matches the PyTorch decoder on stored references', () => {
  expect(MODEL.reference.length).toBe(7);
  for (const r of MODEL.reference) {
    const out = decode(r.z);
    expect(out.length).toBe(64);
    let worst = 0;
    for (let i = 0; i < 64; i++) worst = Math.max(worst, Math.abs(out[i] - r.out[i]));
    expect(worst).toBeLessThan(1e-4);
  }
});

test('P8.2: the shipped model has the sizes the lesson states', () => {
  expect(MODEL.sizes).toEqual([2, 64, 64, 64]);
  expect(MODEL.codes.length).toBe(1797);
  expect(MODEL.labels.length).toBe(1797);
  const params = MODEL.layers.reduce((s, L) => s + L.W.length * L.W[0].length + L.b.length, 0);
  expect(params).toBe(8512);
  expect(8450).toBe(64 * 64 + 64 + 64 * 64 + 64 + 64 * 2 + 2);
  expect(784 * 256 + 256 + 256 * 64 + 64 + 64 * 2 + 2).toBe(217538);
  expect(MODEL.gapDistance).toBe(0.55);
  expect(MODEL.mse).toBeCloseTo(0.02634, 4);
  // every pixel in [0,1], and a code decodes to its digit's neighbourhood (nearest code of a code is itself)
  for (const i of [0, 100, 900, 1796]) {
    const out = decode(MODEL.codes[i]);
    for (const v of out) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
    expect(nearestCode(MODEL.codes[i]).dist).toBe(0);
  }
});

test('P8.2: helper functions', () => {
  const line = lineBetween([1, 2], [5, -2], 5);
  expect(line[3][0]).toBeCloseTo(4, 10);
  expect(line[3][1]).toBeCloseTo(-1, 10);
  expect(line.length).toBe(5);
  const px = parseDigits('0' + '0'.repeat(63) + '\n1' + 'g'.repeat(64) + '\n');
  expect(px.length).toBe(2);
  expect(px[1][0]).toBe(1);
  expect(MODEL.labels[classAnchor(3)]).toBe(3);
  expect(neighbourAgreement([0.1, -0.3])).toBe(1);
  expect(neighbourAgreement([5, -3])).toBeLessThan(5 / 7);
});

test('P8.2: spiral data agree with the lesson text', () => {
  expect(spiral.points.length).toBe(300);
  expect(spiral.errPca).toBeCloseTo(0.2435, 4);
  expect(spiral.errAe).toBeLessThan(0.0015);
  expect(spiral.errAe).toBeGreaterThan(0.0005);
  expect(spiral.oddErrPca).toBeCloseTo(0.197, 3);
  expect(spiral.oddErrAe).toBeCloseTo(0.43, 2);
  expect(spiral.errPca / spiral.errAe).toBeGreaterThan(200);
  expect(spiral.oddErrAe / spiral.errAe).toBeGreaterThan(100);
});

test('P8.2: latent widget decodes, moves with the keyboard and reports empty regions', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(t(w, 'ae-z')).toContainText('(0.1, −0.3)');
  const before = await pixels(t(w, 'ae-decoded-img'));
  expect(before.length).toBe(64);
  // the shown pixels are the decoder's output for the probe
  const expected = decode([0.1, -0.3]);
  for (let i = 0; i < 64; i++) expect(Math.abs(before[i] - expected[i])).toBeLessThan(2e-3);
  await t(w, 'ae-plane').focus();
  await page.keyboard.press('ArrowRight');
  await expect(t(w, 'ae-z')).toContainText('(0.6, −0.3)');
  await page.keyboard.press('ArrowUp');
  await expect(t(w, 'ae-z')).toContainText('(0.6, 0.2)');
  await expect(t(w, 'ae-mixed')).toHaveCount(0);
  await page.keyboard.press('Shift+ArrowRight');
  await expect(t(w, 'ae-z')).toContainText('(3.1, 0.2)');
  const after = await pixels(t(w, 'ae-decoded-img'));
  expect(after).not.toEqual(before);
  // a code that exists: status says so
  await t(w, 'ae-chip-0').click();
  await expect(t(w, 'ae-chip-0')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'ae-status')).toContainText('nearest digit is a 0');
  // far corner: empty region
  await t(w, 'ae-plane').focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowRight');
  for (let i = 0; i < 10; i++) await page.keyboard.press('Shift+ArrowDown');
  await expect(t(w, 'ae-status')).toContainText('Empty region');
  // toggling the chip again clears the focus
  await t(w, 'ae-chip-0').click();
  await expect(t(w, 'ae-chip-0')).toHaveAttribute('aria-pressed', 'false');
  // the plane never leaves the view
  await t(w, 'ae-plane').focus();
  for (let i = 0; i < 40; i++) await page.keyboard.press('Shift+ArrowLeft');
  await expect(t(w, 'ae-z')).toContainText('(−11');
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity|undefined/);
  expect(errors).toEqual([]);
});

test('P8.2: the real digit beside the decoder comes from the digit file', async ({ page }) => {
  const w = await open(page);
  await t(w, 'ae-chip-7').click();
  await expect(t(w, 'ae-nearest-img')).toBeVisible({ timeout: 10_000 });
  const real = await pixels(t(w, 'ae-nearest-img'));
  expect(real.length).toBe(64);
  expect(real.every((v) => v >= 0 && v <= 1)).toBe(true);
  await expect(t(w, 'ae-diff')).toContainText('mean squared error');
});

test('P8.2: pointer moves the probe', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 900 });
  const w = await open(page);
  const box = await t(w, 'ae-plane').boundingBox();
  const before = await t(w, 'ae-z').innerText();
  await page.mouse.move(box!.x + box!.width * 0.7, box!.y + box!.height * 0.3);
  await page.mouse.move(box!.x + box!.width * 0.72, box!.y + box!.height * 0.32);
  await expect(t(w, 'ae-z')).not.toHaveText(before);
});

test('P8.2: walking between two codes shows seven pictures and a blend', async ({ page }) => {
  const w = await open(page);
  await expect(t(w, 'ae-strip')).toHaveCount(0);
  await t(w, 'ae-p06').click();
  await expect(t(w, 'ae-strip')).toBeVisible();
  for (let k = 0; k < 7; k++) await expect(t(w, `ae-strip-${k}`)).toHaveCount(1);
  // the first and last pictures decode the two preset codes
  const ia = classAnchor(0), ib = classAnchor(6);
  const first = await pixels(t(w, 'ae-strip-0'));
  const last = await pixels(t(w, 'ae-strip-6'));
  const ea = decode(MODEL.codes[ia]), eb = decode(MODEL.codes[ib]);
  for (let i = 0; i < 64; i++) { expect(Math.abs(first[i] - ea[i])).toBeLessThan(2e-3); expect(Math.abs(last[i] - eb[i])).toBeLessThan(2e-3); }
  await expect(t(w, 'ae-fade')).toBeVisible({ timeout: 10_000 });
  // the blend's end pictures are real digits and its middle picture is a mix of the two
  const f0 = await pixels(t(w, 'ae-fade-0')), f6 = await pixels(t(w, 'ae-fade-6')), f3 = await pixels(t(w, 'ae-fade-3'));
  for (let i = 0; i < 64; i++) expect(Math.abs(f3[i] - (f0[i] + f6[i]) / 2)).toBeLessThan(3e-3);
  await t(w, 'ae-clear').click();
  await expect(t(w, 'ae-strip')).toHaveCount(0);
  // Set A / Set B at the probe
  await t(w, 'ae-chip-3').click();
  await t(w, 'ae-setA').click();
  await t(w, 'ae-chip-8').click();
  await t(w, 'ae-setB').click();
  await expect(t(w, 'ae-strip')).toBeVisible();
});

test('P8.2: spiral figure buttons and numbers', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('[data-testid="asp-root"]');
  await ready(w);
  await expect(t(w, 'asp-pca')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'asp-readout')).toContainText('0.2435');
  await expect(t(w, 'asp-readout')).toContainText('0.197');
  await ready(w);
  await t(w, 'asp-ae').click();
  await expect(t(w, 'asp-ae')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'asp-readout')).toContainText('0.001');
  await expect(t(w, 'asp-readout')).toContainText('hundreds of times');
  await t(w, 'asp-data').click();
  await expect(t(w, 'asp-readout')).toContainText('Three hundred points');
});

test('P8.2: widgets fit at 360 px, no overflow, labels do not overlap, code blocks fit', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  const box = await w.locator('.plane svg').boundingBox();
  expect(box!.width).toBeLessThanOrEqual(326);
  await t(w, 'ae-p49').click();
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(0);
  for (const root of ['ae-root', 'asp-root']) {
    const r = page.locator(`[data-testid="${root}"]`);
    await ready(r);
    const wide = await r.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(wide, root).toBeLessThanOrEqual(0);
    const boxes = await r.locator('svg text').evaluateAll((els) =>
      els.map((e) => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height, s: e.textContent }; }));
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        expect(ox > 0.5 && oy > 0.5, `${root}: ${a.s} / ${b.s}`).toBe(false);
      }
  }
  await page.getByRole('tab', { name: 'Code' }).first().click();
  for (const needle of ['enc = mlp([64, 64, 64, 2])', 'MSE per pixel: 0.0263']) {
    const pre = page.locator('pre').filter({ hasText: needle }).first();
    await pre.scrollIntoViewIfNeeded();
    const fits = await pre.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
    expect(fits, needle).toBe(true);
  }
});

test('P8.2: a probe update takes under 300 ms at 4x CPU throttling', async ({ page }) => {
  const w = await open(page);
  await t(w, 'ae-p06').click();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await t(w, 'ae-plane').focus();
  const times: number[] = [];
  for (let i = 0; i < 12; i++) {
    const ms = await page.evaluate(async (i0) => {
      const el = document.querySelector('[data-testid="ae-plane"]') as HTMLElement;
      const t0 = performance.now();
      el.dispatchEvent(new KeyboardEvent('keydown', { key: i0 % 2 ? 'ArrowRight' : 'ArrowDown', bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return performance.now() - t0;
    }, i);
    times.push(ms);
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log('P8.2 update times at 4x throttle (ms):', times.map((x) => Math.round(x)).join(' '));
  expect(Math.max(...times)).toBeLessThan(PHONE_MS);
});

test('P8.2: the text quotes the numbers of the lesson', async ({ page }) => {
  await page.goto(URL);
  const body = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  for (const s of ['0.0524', '0.0263', '0.0332', '0.0534', '8,450', '8,512', '0.2435', 'more than 200 times', '0.0089', '0.0009', '0.5004', '0.2134', '0.2997', '70%', '0.0115', '0.0174', '0.994', '0.0172', '0.0796', '0.0742', '0.0090']) expect(body).toContain(s);
});

test('P8.2: Python cells print the numbers of the lesson', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  const run = async (i: number) => {
    await ready(runners.nth(i));
    await runners.nth(i).getByRole('button', { name: /Run/ }).click();
    return runners.nth(i).locator('.runner-out');
  };
  const o0 = await run(0);
  await expect(o0).toContainText('error with PCA, k=2   : 0.0089', { timeout: 90_000 });
  await expect(o0).toContainText('error with linear AE  : 0.009');
  await expect(o0).toContainText('planes differ by      : 0.0009');
  const o1 = await run(1);
  await expect(o1).toContainText('PCA, 1 number: 0.2435', { timeout: 90_000 });
  await expect(o1).toContainText('AE,  1 number: 0.001');
  await expect(o1).toContainText('in the input space: 0.854');
  await expect(o1).toContainText('in the code space : 0.03');
  await expect(o1).toContainText('AE:  0.43 against 0.001');
});
