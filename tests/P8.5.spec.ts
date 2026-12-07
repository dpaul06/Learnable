import { test, expect, type Page, type Locator } from '@playwright/test';
import { distances, jsSlope } from '../src/widgets/generative/ganVariantsFns';

const URL = '/generative/gan-variants/';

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

test('P8.5: JS and W1 on the grid match the NumPy numbers printed on the page', () => {
  const rows: [number, number, number][] = [
    [0.5, 0.1114, 0.5],
    [1, 0.3368, 1],
    [2, 0.6327, 2],
    [4, 0.6931, 4],
    [6, 0.6931, 6],
  ];
  for (const [th, js, w1] of rows) {
    const d = distances(th, 0.5);
    expect(d.js).toBeCloseTo(js, 4);
    expect(d.w1).toBeCloseTo(w1, 3);
  }
  const z = distances(0, 0.5);
  expect(z.js).toBeCloseTo(0, 6);
  expect(jsSlope(1, 0.5)).toBeCloseTo(0.4496, 3);
  expect(jsSlope(2, 0.5)).toBeCloseTo(0.1372, 3);
  expect(Math.abs(jsSlope(4, 0.5))).toBeLessThan(0.001);
  expect(distances(2, 1).js).toBeCloseTo(distances(1, 0.5).js, 6); // same shape, scaled
});

test('P8.5: the Wasserstein widget (sliders, readouts, flat JS)', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="ws-widget"]');
  await ready(w);
  await expect(t(w, 'ws-js')).toHaveText('0.337');
  await expect(t(w, 'ws-w1')).toHaveText('1');
  await expect(t(w, 'ws-jsslope')).toHaveText('0.45');
  await expect(t(w, 'ws-w1slope')).toHaveText('1');
  await expect(t(w, 'ws-note')).toContainText('still overlap');

  const theta = w.locator('input[type="range"]').first();
  const sigma = w.locator('input[type="range"]').nth(1);
  await theta.fill('2');
  await expect(t(w, 'ws-js')).toHaveText('0.633');
  await expect(t(w, 'ws-w1')).toHaveText('2');
  await expect(t(w, 'ws-jsslope')).toHaveText('0.137');
  await theta.fill('4');
  await expect(t(w, 'ws-js')).toHaveText('0.693');
  await expect(t(w, 'ws-w1')).toHaveText('4');
  await expect(t(w, 'ws-w1slope')).toHaveText('1');
  await expect(t(w, 'ws-note')).toContainText('JS has gone flat');
  await theta.fill('0');
  await expect(t(w, 'ws-js')).toHaveText('0');
  await expect(t(w, 'ws-note')).toContainText('coincide');
  await expect(t(w, 'ws-w1slope')).toHaveText('—');
  await theta.fill('2');
  await sigma.fill('1');
  await expect(t(w, 'ws-js')).toHaveText('0.337');
  await expect(t(w, 'ws-jsslope')).toHaveText('0.225');
  // keyboard on the slider
  await theta.focus();
  await page.keyboard.press('ArrowRight');
  await expect(t(w, 'ws-w1')).toHaveText('2.1');
  expect(errors).toEqual([]);
});

test('P8.5: nothing is clipped at the largest shift on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(URL);
  const w = page.locator('[data-testid="ws-widget"]');
  await ready(w);
  const theta = w.locator('input[type="range"]').first();
  const sigma = w.locator('input[type="range"]').nth(1);
  for (const [th, sg] of [['6', '0.5'], ['6', '1.2'], ['0.1', '0.3']]) {
    await theta.fill(th);
    await sigma.fill(sg);
    await expect(t(w, 'ws-js')).toBeVisible();
    const bad = await page.evaluate(() => {
      const out: string[] = [];
      for (const svg of Array.from(document.querySelectorAll('[data-testid="ws-widget"] svg'))) {
        const r = svg.getBoundingClientRect();
        for (const el of Array.from(svg.querySelectorAll('text, circle.mark'))) {
          const b = el.getBoundingClientRect();
          if (b.left < r.left - 1 || b.right > r.right + 1 || b.top < r.top - 1 || b.bottom > r.bottom + 1) out.push((el.textContent || el.getAttribute('class') || '').slice(0, 20));
        }
      }
      return out;
    });
    expect(bad).toEqual([]);
  }
  await theta.fill('6');
  await sigma.fill('1.2');
  await expect(t(w, 'ws-note')).not.toContainText('Slide θ to the right');
});

test('P8.5: variant cards', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="gvc-widget"]');
  await ready(w);
  await expect(t(w, 'gvc-card')).toContainText('DCGAN');
  for (const [id, name] of [['cgan', 'Conditional GAN'], ['wgan', 'WGAN'], ['cyclegan', 'CycleGAN'], ['stylegan', 'StyleGAN'], ['dcgan', 'DCGAN']]) {
    await t(w, `gvc-btn-${id}`).click();
    await expect(t(w, 'gvc-card')).toContainText(name);
    await expect(t(w, `gvc-btn-${id}`)).toHaveAttribute('aria-pressed', 'true');
    expect(await t(w, 'gvc-card').locator('a').count()).toBeGreaterThan(0);
    await expect(t(w, 'gvc-card')).not.toContainText('$');
  }
  expect(errors).toEqual([]);
});

test('P8.5: the three code cells print the numbers of the text', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto(URL);
  const runners = page.locator('.runner');
  const expected: string[][] = [
    ['0.5     0.1114  0.50', '2       0.6327  2.00', '4       0.6931  4.00', 'ln 2 = 0.6931'],
    ['raw spectral norm     16.04', 'clipped to 0.01       0.159', 'spectral normalised   1.0', '|grad f| = 3.139', 'penalty 10(|g|-1)^2 = 45.743'],
    ['invertible, F = G^-1 : 0.0', 'invertible, F wrong  : 0.5', 'G squares, F = sqrt  : 1.5', 'G(x): [4. 1. 1. 4.]'],
  ];
  expect(await runners.count()).toBe(3);
  for (let i = 0; i < 3; i++) {
    const r = runners.nth(i);
    await ready(r);
    await r.getByRole('button', { name: /Run/ }).click();
    const out = r.locator('.runner-out');
    await expect(out).toContainText(expected[i][0], { timeout: 120_000 });
    for (const e of expected[i]) await expect(out).toContainText(e);
  }
});

test('P8.5: no horizontal overflow on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(URL);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(0);
  const pre = await page.evaluate(() =>
    Array.from(document.querySelectorAll('pre'))
      .filter((p) => p.scrollWidth > p.clientWidth + 1)
      .map((p) => (p.textContent || '').slice(0, 40)));
  expect(pre).toEqual([]);
});
