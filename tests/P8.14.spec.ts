import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { renderRay, PRESETS, type ColourId } from '../src/widgets/generative/rayRenderFns';

const URL = '/generative/video-audio-and-3d-generation/';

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

test('P8.14: the volume-rendering sum equals NumPy on five settings', () => {
  const ref = JSON.parse(readFileSync('tests/data/P8.14-reference.json', 'utf8'));
  for (const k of Object.keys(ref)) {
    const r = ref[k];
    const got = renderRay(r.sigma, r.colours as ColourId[], r.delta);
    r.w.forEach((v: number, i: number) => expect(got.w[i]).toBeCloseTo(v, 10));
    r.T.forEach((v: number, i: number) => expect(got.T[i]).toBeCloseTo(v, 10));
    r.alpha.forEach((v: number, i: number) => expect(got.alpha[i]).toBeCloseTo(v, 10));
    r.colour.forEach((v: number, i: number) => expect(got.colour[i]).toBeCloseTo(v, 10));
    expect(got.tEnd).toBeCloseTo(r.tEnd, 10);
    expect(got.wSum + got.tEnd).toBeCloseTo(1, 10);
  }
  // the numbers quoted in the lesson
  const p = PRESETS[0];
  const g = renderRay(p.sigma, p.colours, p.delta);
  expect(g.w.slice(0, 4).map((v) => +v.toFixed(3))).toEqual([0.049, 0.172, 0.492, 0.223]);
  expect(g.colour.map((v) => +v.toFixed(3))).toEqual([0.63, 0.38, 0.172]);
  expect(+g.tEnd.toFixed(3)).toBe(0.064);
});

test('P8.14: the ray renderer (presets, sliders, colours, readouts)', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="ray-root"]');
  await ready(w);
  await expect(t(w, 'ray-w-2')).toHaveText('0.49');
  await expect(t(w, 'ray-T-3')).toHaveText('0.29');
  await expect(t(w, 'ray-rgb')).toHaveText('0.63, 0.38, 0.17');
  await expect(t(w, 'ray-tend')).toHaveText('0.06');
  await expect(t(w, 'ray-preset-lesson')).toHaveAttribute('aria-pressed', 'true');

  await t(w, 'ray-preset-wall').click();
  await expect(t(w, 'ray-w-4')).toHaveText('0.95');
  await expect(t(w, 'ray-w-0')).toHaveText('0.00');
  await expect(t(w, 'ray-preset-wall')).toHaveAttribute('aria-pressed', 'true');

  await t(w, 'ray-preset-front').click();
  await expect(t(w, 'ray-w-2')).toHaveText('0.98');
  await expect(t(w, 'ray-w-4')).toHaveText('0.02');

  // lowering the green sheet brings the red wall back; editing clears the preset highlight
  await t(w, 'ray-sigma-2').fill('0.5');
  await expect(t(w, 'ray-sigma-out-2')).toHaveText('0.50');
  await expect(t(w, 'ray-preset-front')).toHaveAttribute('aria-pressed', 'false');
  const w4 = parseFloat((await t(w, 'ray-w-4').textContent())!);
  expect(w4).toBeGreaterThan(0.3);

  // the weights and the left-over light add to one
  const ws = [];
  for (let i = 0; i < 6; i++) ws.push(parseFloat((await t(w, `ray-w-${i}`).textContent())!));
  const left = parseFloat((await t(w, 'ray-tend').textContent())!);
  expect(ws.reduce((a, b) => a + b, 0) + left).toBeCloseTo(1, 1);

  // colour menu changes the swatch text
  await t(w, 'ray-preset-wall').click();
  const before = await t(w, 'ray-rgb').textContent();
  await t(w, 'ray-colour-4').selectOption('blue');
  await expect(t(w, 'ray-rgb')).not.toHaveText(before!);

  // delta slider and keyboard
  await t(w, 'ray-delta').fill('1');
  await expect(t(w, 'ray-delta-out')).toHaveText('1.00');
  const s0 = t(w, 'ray-sigma-0');
  await s0.focus();
  await page.keyboard.press('ArrowRight');
  await expect(t(w, 'ray-sigma-out-0')).toHaveText('0.10');
  expect(errors).toEqual([]);
});

test('P8.14: the widget fits a phone and updates quickly', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('[data-testid="ray-root"]');
  await ready(w);
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  const ms = await w.evaluate(async (el) => {
    const input = el.querySelector('[data-testid="ray-sigma-1"]') as HTMLInputElement;
    const t0 = performance.now();
    for (let i = 0; i < 20; i++) {
      input.value = String(1 + (i % 5));
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    }
    return (performance.now() - t0) / 20;
  });
  expect(ms).toBeLessThan(100);
});

test('P8.14: cells, figure, animation and Code tab are on the page', async ({ page }) => {
  await page.goto(URL);
  await expect(page.getByText('Sizes of video, audio and tokens')).toBeVisible();
  await expect(page.getByText('Residual vector quantisation, in 2D')).toBeVisible();
  await expect(page.getByText('Volume rendering and positional encoding')).toBeVisible();
  await expect(page.locator('img[alt^="Two rows of six small dark pictures"]')).toHaveCount(1);
  await expect(page.locator('figure[data-anim] video')).toHaveCount(1);
  await expect(page.locator('pre', { hasText: '(2048, 16, 8)' }).first()).toBeAttached();
});
