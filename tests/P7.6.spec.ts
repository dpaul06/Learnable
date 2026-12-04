import { test, expect, type Page, type Locator } from '@playwright/test';
import { encoding, wavelength, similarity, overlapGap, dot } from '../src/widgets/transformers/positionalFns';

const URL = '/transformers/positional-encoding/';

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

async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="pe-root"]');
  await ready(w);
  return w;
}

test('P7.6: the numbers the lesson quotes', () => {
  const P4 = encoding(4, 4, 10000);
  const r3 = (x: number) => Math.round(x * 1000) / 1000;
  expect(P4[3].map(r3)).toEqual([0.141, -0.99, 0.03, 1]);
  expect(P4[1].map(r3)).toEqual([0.841, 0.54, 0.01, 1]);
  const P2 = encoding(3, 2, 10000);
  expect(P2[2].map(r3)).toEqual([0.909, -0.416]);
  // wavelengths: first pair 2 pi, ratio 10000^(2/512), last pair for d = 512
  expect(wavelength(0, 512, 10000)).toBeCloseTo(2 * Math.PI, 9);
  expect(Math.round(wavelength(255, 512, 10000))).toBe(60611);
  expect(wavelength(3, 16, 10000)).toBeCloseTo(198.69, 2);
  // p_s . p_s = d/2 and the dot product depends on the offset only
  const P = encoding(64, 32, 10000);
  expect(dot(P[7], P[7])).toBeCloseTo(16, 9);
  const d = (s: number, k: number) => dot(P[s], P[s + k]);
  expect([0, 1, 2, 5, 10, 20, 31].map((k) => Math.round(d(0, k) * 100) / 100)).toEqual([16, 15.31, 13.73, 11.78, 10.06, 10.47, 9.02]);
  expect(d(5, 3)).toBeCloseTo(d(40, 3), 9);
  expect(d(5, 3)).toBeCloseTo(12.272, 3);
  expect(similarity(P, 20, 20)).toBeCloseTo(1, 9);
  expect(overlapGap(P, 10, 40)!.gap).toBeLessThan(1e-9);
  expect(overlapGap(P, 0, 63)).toEqual({ lo: 0, hi: 0, gap: 0 });
});

test('P7.6: heatmap, controls and sliders by keyboard', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(w.locator('[data-testid^="pe-cell-"]')).toHaveCount(64 * 32);
  // the cell of position 1, dimension 0 is sin(1)
  await expect(t(w, 'pe-cell-1-0')).toHaveAttribute('data-v', '0.8415');
  await expect(t(w, 'pe-status')).toContainText('0.000000');
  await expect(t(w, 'pe-wave')).toContainText('6.28');
  await expect(t(w, 'pe-wave')).toContainText('35,333');

  await t(w, 'pe-d-8').click();
  await expect(t(w, 'pe-d-8')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'pe-d-32')).toHaveAttribute('aria-pressed', 'false');
  await expect(w.locator('[data-testid^="pe-cell-"]')).toHaveCount(64 * 8);
  await expect(t(w, 'pe-dots')).toContainText('= 4.00');

  await t(w, 'pe-d-32').click();
  await t(w, 'pe-base-100').click();
  await expect(t(w, 'pe-base-100')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'pe-wave')).toContainText('471');

  // slider by keyboard
  const s = t(w, 'pe-s');
  await s.focus();
  await expect(s).toHaveValue('10');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(s).toHaveValue('12');
  await expect(w).toHaveAttribute('data-s', '12');
  await expect(s).toBeFocused();
  await page.keyboard.press('Home');
  await expect(w).toHaveAttribute('data-s', '0');
  await expect(t(w, 'pe-readout')).toContainText('pair 0, wavelength 6.28: (0.000, 1.000)');

  // the two start positions share no range at 0 and 63 except offset 0
  await t(w, 'pe-s2').focus();
  await page.keyboard.press('End');
  await expect(w).toHaveAttribute('data-s2', '63');
  await expect(t(w, 'pe-status')).toContainText('0 to 0');
  expect(errors).toEqual([]);
});

test('P7.6: widget fits 360 px, shows no NaN, dark mode', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(360);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity|undefined/);
  // axis labels of both plots are inside their SVG
  for (const id of ['pe-heat', 'pe-chart']) {
    const svg = t(w, id);
    const sb = (await svg.boundingBox())!;
    const labels = svg.locator('text');
    const n = await labels.count();
    for (let i = 0; i < n; i++) {
      const b = await labels.nth(i).boundingBox();
      if (!b) continue;
      expect(b.x).toBeGreaterThanOrEqual(sb.x - 1);
      expect(b.x + b.width).toBeLessThanOrEqual(sb.x + sb.width + 1);
    }
  }
});

test('P7.6: the lesson text quotes the numbers', async ({ page }) => {
  await page.goto(URL);
  const body = await page.locator('main').innerText();
  for (const s of ['786,432', '151,296', '1,024', '12.272', '60,611', '25.7']) expect(body).toContain(s);
});

test('P7.6: Python cells print the numbers of the lesson', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  const out0 = runners.nth(0).locator('.runner-out');
  await expect(out0).toContainText('sin^2 + cos^2 = 1: True', { timeout: 90_000 });
  await expect(out0).toContainText('R_3 p_11 = p_14: True');
  await expect(out0).toContainText('12.272 12.272 12.272');
  await ready(runners.nth(1));
  await runners.nth(1).getByRole('button', { name: /Run/ }).click();
  const out1 = runners.nth(1).locator('.runner-out');
  await expect(out1).toContainText('with positions, rows follow: False', { timeout: 90_000 });
  await expect(out1).toContainText('2.667 0.563');
});
