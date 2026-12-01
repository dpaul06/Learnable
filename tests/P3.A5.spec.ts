import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/ml/core-concepts/the-bias-variance-trade-off/';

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
  const w = page.locator('.bv-widget');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (l: Locator) => {
  const s = (await l.innerText()).replace('−', '-');
  return s.includes('<') ? 0 : parseFloat(s);
};
// range inputs in order: 0 degree, 1 number of sets N, 2 noise sigma, 3 position x0
const range = (w: Locator, i: number) => w.locator('input[type="range"]').nth(i);

// The expected numbers come from an independent NumPy port of the simulation (the same mulberry32 + Box-Muller noise,
// monomial polyfit and a pseudo-inverse instead of the widget's Chebyshev normal equations), shown to 3 decimals.
type Case = { n: number; N: number; sigma: number; seed: number; d: number; avg: [number, number, number, number]; at50: [number, number, number, number] };
const CASES: Case[] = [
  // [est bias², est variance, exact bias², exact variance]
  { n: 15, N: 30, sigma: 0.3, seed: 1, d: 3, avg: [0.097791, 0.021847, 0.097086, 0.025341], at50: [0.130789, 0.012521, 0.136903, 0.013602] },
  { n: 15, N: 30, sigma: 0.3, seed: 1, d: 9, avg: [0.003974, 0.198706, 0.0, 0.249881], at50: [0.000217, 0.036561, 0.0, 0.039241] },
  { n: 15, N: 30, sigma: 0.3, seed: 1, d: 0, avg: [0.518934, 0.004971, 0.518946, 0.006], at50: [1.097924, 0.004971, 1.094298, 0.006] },
  { n: 30, N: 50, sigma: 0.2, seed: 7, d: 5, avg: [0.002227, 0.007982, 0.002102, 0.008618], at50: [0.004053, 0.004424, 0.002477, 0.004712] },
];

async function configure(w: Locator, c: Case) {
  await t(w, `bv-n-${c.n}`).click();
  await range(w, 0).fill(String(c.d));
  await range(w, 1).fill(String(c.N));
  await range(w, 2).fill(String(c.sigma));
  for (let s = 1; s < c.seed; s++) await t(w, 'bv-redraw').click();
}

test('P3.A5: widget numbers match an independent NumPy implementation', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  for (const c of CASES) {
    await configure(w, c);
    const noise = c.sigma * c.sigma;
    const tol = 0.0006;
    expect(await num(t(w, 'bv-x0'))).toBeCloseTo(0.5, 5);
    expect(await num(t(w, 'bv-ab-est'))).toBeCloseTo(c.avg[0], 3);
    expect(await num(t(w, 'bv-av-est'))).toBeCloseTo(c.avg[1], 3);
    expect(await num(t(w, 'bv-ab-ex'))).toBeCloseTo(c.avg[2], 3);
    expect(await num(t(w, 'bv-av-ex'))).toBeCloseTo(c.avg[3], 3);
    expect(Math.abs((await num(t(w, 'bv-as-est'))) - (c.avg[0] + c.avg[1] + noise))).toBeLessThan(tol);
    expect(Math.abs((await num(t(w, 'bv-as-ex'))) - (c.avg[2] + c.avg[3] + noise))).toBeLessThan(tol);
    expect(await num(t(w, 'bv-b-est'))).toBeCloseTo(c.at50[0], 3);
    expect(await num(t(w, 'bv-v-est'))).toBeCloseTo(c.at50[1], 3);
    expect(await num(t(w, 'bv-b-ex'))).toBeCloseTo(c.at50[2], 3);
    expect(await num(t(w, 'bv-v-ex'))).toBeCloseTo(c.at50[3], 3);
    expect(Math.abs((await num(t(w, 'bv-s-est'))) - (c.at50[0] + c.at50[1] + noise))).toBeLessThan(tol);
    expect(Math.abs((await num(t(w, 'bv-s-ex'))) - (c.at50[2] + c.at50[3] + noise))).toBeLessThan(tol);
    expect(await num(t(w, 'bv-noise'))).toBeCloseTo(noise, 3);
    // the same true value as NumPy: f(0.5) = sin(2.4 pi 0.5 + 0.5) = -0.903693
    expect(await num(t(w, 'bv-f'))).toBeCloseTo(-0.903693, 3);
  }
  expect(errors).toEqual([]);
});

test('P3.A5: exact table (n = 15, sigma = 0.3) and the lowest total of the chart', async ({ page }) => {
  const w = await open(page);
  // exact degree-4 numbers from NumPy (pinv smoother): bias² 0.0063, variance 0.0329, total 0.1292
  await range(w, 0).fill('4');
  expect(await num(t(w, 'bv-ab-ex'))).toBeCloseTo(0.0063, 3);
  expect(await num(t(w, 'bv-av-ex'))).toBeCloseTo(0.0329, 3);
  await expect(t(w, 'bv-best')).toContainText('degree 4');
  await expect(t(w, 'bv-best')).toContainText('0.129');
  // a smaller noise level moves the lowest total to degree 6 (NumPy: 0.0161 at sigma = 0.1)
  await range(w, 2).fill('0.1');
  await expect(t(w, 'bv-best')).toContainText('degree 6');
  await expect(t(w, 'bv-best')).toContainText('0.016');
});

test('P3.A5: one training set has no estimated variance; ten points and degree 9 interpolate', async ({ page }) => {
  const w = await open(page);
  await range(w, 1).fill('1');
  expect(await num(t(w, 'bv-av-est'))).toBe(0);
  expect(await num(t(w, 'bv-v-est'))).toBe(0);
  await range(w, 1).fill('30');
  await t(w, 'bv-n-10').click();
  await range(w, 0).fill('9');
  expect(await num(t(w, 'bv-av-ex'))).toBeCloseTo(21.5, 1);   // NumPy: 21.5004
  await expect(t(w, 'bv-off')).toBeVisible();
});

test('P3.A5: x0 moves by keyboard and by the slider, and the readouts follow', async ({ page }) => {
  const w = await open(page);
  const h = t(w, 'bv-handle');
  await h.focus();
  await page.keyboard.press('ArrowRight');
  expect(await num(t(w, 'bv-x0'))).toBeCloseTo(0.51, 5);
  await page.keyboard.press('Shift+ArrowLeft');
  expect(await num(t(w, 'bv-x0'))).toBeCloseTo(0.41, 5);
  await expect(h).toHaveAttribute('aria-valuenow', '0.41');
  await range(w, 3).fill('0.2');
  expect(await num(t(w, 'bv-x0'))).toBeCloseTo(0.2, 5);
  expect(await num(t(w, 'bv-f'))).toBeCloseTo(0.905954, 3);   // f(0.2) from NumPy
  expect(await num(t(w, 'bv-meanfit'))).toBeCloseTo(0.584979, 3);   // mean of 30 degree-3 fits at x = 0.2 (NumPy port)
});

test('P3.A5: drawing new sets changes the estimates but not the exact column', async ({ page }) => {
  const w = await open(page);
  const exact = await t(w, 'bv-av-ex').innerText();
  const est = await t(w, 'bv-meanfit').innerText();
  const fits = await t(w, 'bv-fits').innerHTML();
  await t(w, 'bv-redraw').click();
  expect(await t(w, 'bv-av-ex').innerText()).toBe(exact);
  expect(await t(w, 'bv-meanfit').innerText()).not.toBe(est);
  expect(await t(w, 'bv-fits').innerHTML()).not.toBe(fits);
  await expect(w.locator('[data-testid="bv-fits"] path')).toHaveCount(30);
  await range(w, 1).fill('12');
  await expect(w.locator('[data-testid="bv-fits"] path')).toHaveCount(12);
});

test('P3.A5: the widget fits the screen and updates quickly', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  const fits = await w.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
  expect(fits).toBe(true);
  await range(w, 1).fill('50');
  await t(w, 'bv-n-60').click();
  const ms = await page.evaluate(async () => {
    const r = document.querySelector('.bv-widget input[type="range"]') as HTMLInputElement;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    const t0 = performance.now();
    for (let d = 0; d <= 9; d++) {
      set.call(r, String(d));
      r.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((res) => requestAnimationFrame(() => res(null)));
    }
    return (performance.now() - t0) / 10;
  });
  expect(ms).toBeLessThan(300);
  expect(errors).toEqual([]);
});

test('P3.A5: the lesson page shows the key numbers', async ({ page }) => {
  await page.goto(URL);
  const main = page.locator('main');
  await expect(main).toContainText('0.69');
  await expect(main).toContainText('0.129');
  await expect(main).toContainText('21.5');
});
