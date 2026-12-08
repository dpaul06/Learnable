import { test, expect, type Page, type Locator } from '@playwright/test';
import {
  approach3, ruleOfTwenty, kaplanAlloc, hoffmannLoss, kaplanLossN, kaplanLossD, kaplanLossC, effectiveTokens, MODELS, sci, human, GOPHER_FLOPS,
} from '../src/widgets/llm/ScalingLawsMath';

const URL = '/llm/pretraining/scaling-laws/';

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

test('P10.B3 numbers: allocations obey C = 6ND and match the values in the lesson', () => {
  for (const C of [1e18, 1.2e20, 5.76e23, 1e26]) {
    for (const f of [approach3, ruleOfTwenty, kaplanAlloc]) {
      const a = f(C);
      expect(6 * a.N * a.D / C).toBeCloseTo(1, 9);
    }
  }
  const g = approach3(GOPHER_FLOPS);
  expect(g.N / 1e10).toBeCloseTo(3.219, 2);
  expect(g.D / 1e12).toBeCloseTo(2.982, 2);
  expect(hoffmannLoss(g.N, g.D)).toBeCloseTo(1.9307, 3);
  const r = ruleOfTwenty(GOPHER_FLOPS);
  expect(r.N / 1e10).toBeCloseTo(6.928, 2);
  expect(hoffmannLoss(r.N, r.D)).toBeCloseTo(1.9374, 3);
  const k = kaplanAlloc(GOPHER_FLOPS);
  expect(k.N / 1e11).toBeCloseTo(8.043, 2);
  expect(k.D / 1e11).toBeCloseTo(1.194, 2);
  expect(hoffmannLoss(k.N, k.D)).toBeCloseTo(2.0515, 3);
  // numeric minimum agrees with the closed form
  let best = { N: 0, L: 1e9 };
  for (let e = 9; e <= 12; e += 0.0005) {
    const N = 10 ** e;
    const L = hoffmannLoss(N, GOPHER_FLOPS / (6 * N));
    if (L < best.L) best = { N, L };
  }
  expect(best.N / g.N).toBeCloseTo(1, 2);
  // 1.2e20 worked example
  const f1 = approach3(1.2e20);
  expect(f1.N / 1e8).toBeCloseTo(7.0, 1);
  expect(hoffmannLoss(f1.N, f1.D)).toBeCloseTo(2.5747, 3);
  const r1 = ruleOfTwenty(1.2e20);
  expect(r1.N).toBeCloseTo(1e9, -3);
  expect(hoffmannLoss(r1.N, r1.D)).toBeCloseTo(2.5800, 3);
  expect(hoffmannLoss(kaplanAlloc(1.2e20).N, kaplanAlloc(1.2e20).D)).toBeCloseTo(2.6054, 3);
  // Kaplan laws
  expect(kaplanLossN(1e6)).toBeCloseTo(4.0159, 3);
  expect(kaplanLossN(1e9)).toBeCloseTo(2.3756, 3);
  expect(kaplanLossN(1e9) / kaplanLossN(1e8)).toBeCloseTo(10 ** -0.076, 6);
  expect(kaplanLossD(2.3e10)).toBeCloseTo(2.0903, 3);
  expect(kaplanLossC(8.64e19)).toBeCloseTo(2.658, 3);
  // repeated data
  expect(effectiveTokens(1, 1)).toBeCloseTo(1, 12);
  expect(effectiveTokens(1, 4)).toBeCloseTo(3.7257, 3);
  expect(effectiveTokens(1, 16)).toBeCloseTo(10.5825, 3);
  expect(effectiveTokens(1, 100)).toBeCloseTo(16.363, 3);
  // published models: tokens per parameter quoted in the lesson
  const byId = Object.fromEntries(MODELS.map((m) => [m.id, m]));
  expect(byId['chinchilla'].D / byId['chinchilla'].N).toBeCloseTo(20, 9);
  expect(byId['llama2-7'].D / byId['llama2-7'].N).toBeCloseTo(285.7, 1);
  expect(byId['llama1-7'].D / byId['llama1-7'].N).toBeCloseTo(149.3, 1);
  expect(sci(5.76e23)).toBe('5.76e23');
  expect(sci(9.999e22)).toBe('1.00e23');
  expect(human(7e10)).toBe('70.0B');
  expect(human(1.4e12)).toBe('1.40T');
});

test('P10.B3 power-law widget: straight line on log-log axes, factors per doubling and per ten', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.getByTestId('spl-root');
  await ready(w);
  await expect(w).toHaveAttribute('data-law', 'n');
  await expect(w.getByTestId('spl-x2')).toHaveText('0.949');
  await expect(w.getByTestId('spl-x10')).toHaveText('0.839');
  await expect(w.getByTestId('spl-slope')).toHaveText('-0.076');
  await expect(w.getByTestId('spl-status')).toContainText('curve');
  await w.getByTestId('spl-loglog').click();
  await expect(w).toHaveAttribute('data-loglog', 'true');
  await expect(w.getByTestId('spl-status')).toContainText('straight line');
  // the plotted points are collinear: check the slope of the drawn polyline
  const pts = await w.getByTestId('spl-curve').getAttribute('points');
  const xy = pts!.split(' ').map((s) => s.split(',').map(Number));
  const slope = (a: number[], b: number[]) => (b[1] - a[1]) / (b[0] - a[0]);
  const s1 = slope(xy[0], xy[120]);
  const s2 = slope(xy[120], xy[240]);
  expect(Math.abs(s1 - s2)).toBeLessThan(5e-3);
  expect(s1).toBeGreaterThan(0);
  await w.getByTestId('spl-law-d').click();
  await expect(w.getByTestId('spl-x2')).toHaveText('0.936');
  await expect(w.getByTestId('spl-slope')).toHaveText('-0.095');
  await w.getByTestId('spl-law-c').click();
  await expect(w.getByTestId('spl-x10')).toHaveText('0.891');
  await w.getByTestId('spl-law-n').click();
  const slider = w.getByRole('slider');
  await slider.focus();
  for (let i = 0; i < 10; i++) await slider.press('ArrowRight');
  const loss = Number(await w.getByTestId('spl-loss').textContent());
  expect(loss).toBeGreaterThan(2);
  expect(loss).toBeLessThan(5);
  await expect(w).not.toContainText('NaN');
  expect(errors).toEqual([]);
});

test('P10.B3 calculator: Gopher budget, presets, keyboard slider, published model, extrapolation notice', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.getByTestId('cbc-root');
  await ready(w);
  // default: the Gopher budget
  await expect(w.getByTestId('cbc-n-fit')).toHaveText('32.2B');
  await expect(w.getByTestId('cbc-d-fit')).toHaveText('2.98T');
  await expect(w.getByTestId('cbc-l-fit')).toHaveText('1.931');
  await expect(w.getByTestId('cbc-n-r20')).toHaveText('69.3B');
  await expect(w.getByTestId('cbc-d-r20')).toHaveText('1.39T');
  await expect(w.getByTestId('cbc-l-r20')).toHaveText('1.937');
  await expect(w.getByTestId('cbc-n-kap')).toHaveText('804B');
  await expect(w.getByTestId('cbc-l-kap')).toHaveText('2.051');
  await expect(w.getByTestId('cbc-r-fit')).toHaveText('92.6');
  await expect(w.getByTestId('cbc-r-r20')).toHaveText('20.0');
  await expect(w.getByTestId('cbc-extrap')).toBeVisible();
  // preset below the extrapolation limit
  await w.getByTestId('cbc-p-small').click();
  await expect(w.getByTestId('cbc-extrap')).toHaveCount(0);
  await expect(w.getByTestId('cbc-n-r20')).toHaveText('913M');
  await expect(w.getByTestId('cbc-d-r20')).toHaveText('18.3B');
  // keyboard slider: 100 steps of 0.01 add one decade, ten times the compute
  const slider = w.getByRole('slider');
  const before = Number(await w.getAttribute('data-logc'));
  await slider.focus();
  for (let i = 0; i < 100; i++) await slider.press('ArrowRight');
  const after = Number(await w.getAttribute('data-logc'));
  expect(after - before).toBeCloseTo(1, 2);
  // the optimum moves with the budget: more compute, more parameters
  expect(Number(await w.getAttribute('data-fit-n'))).toBeGreaterThan(913e6);
  // a published model sets C to its 6ND
  await w.getByTestId('cbc-model').selectOption('llama2-7');
  await expect(w.getByTestId('cbc-model-info')).toContainText('8.40e22');
  await expect(w.getByTestId('cbc-model-info')).toContainText('286');
  expect(Number(await w.getAttribute('data-logc'))).toBeCloseTo(Math.log10(6 * 7e9 * 2e12), 2);
  // slider at the top of its range
  await w.getByTestId('cbc-p-big').click();
  await expect(w.getByTestId('cbc-extrap')).toBeVisible();
  await expect(w.getByTestId('cbc-gap')).not.toHaveText('NaN');
  await expect(w).not.toContainText('NaN');
  await expect(w).not.toContainText('Infinity');
  // the iso-compute line is drawn and the loss valley has points
  expect(await w.getByTestId('cbc-iso').getAttribute('points')).toBeTruthy();
  expect((await w.getByTestId('cbc-valley').getAttribute('points'))!.split(' ').length).toBe(121);
  // chart fits the widget
  const box = await w.boundingBox();
  const svgBox = await w.locator('svg').first().boundingBox();
  expect(svgBox!.width).toBeLessThanOrEqual(box!.width + 1);
  expect(errors).toEqual([]);
});

test('P10.B3 repeated-data widget: value of repeats and the ceiling', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.getByTestId('srd-root');
  await ready(w);
  await w.getByTestId('srd-e-4').click();
  await expect(w.getByTestId('srd-eff')).toHaveText('3.73');
  await expect(w.getByTestId('srd-share')).toHaveText('93');
  await expect(w.getByTestId('srd-status')).toContainText('nearly as much');
  await w.getByTestId('srd-e-16').click();
  await expect(w.getByTestId('srd-eff')).toHaveText('10.6');
  await w.getByTestId('srd-e-100').click();
  await expect(w.getByTestId('srd-eff')).toHaveText('16.4');
  await expect(w.getByTestId('srd-status')).toContainText('saturates');
  await w.getByTestId('srd-e-1').click();
  await expect(w.getByTestId('srd-eff')).toHaveText('1.00');
  await expect(w.getByTestId('srd-share')).toHaveText('100');
  const slider = w.getByRole('slider');
  await slider.focus();
  for (let i = 0; i < 30; i++) await slider.press('ArrowRight');
  await expect(w).not.toContainText('NaN');
  expect(errors).toEqual([]);
});

test('P10.B3 Python cell prints the numbers quoted in the lesson', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.goto(URL);
  const cell = page.locator('.runner').first();
  await ready(cell);
  await cell.locator('.btn-primary').click();
  const out = cell.locator('.runner-out');
  await expect(out).toContainText('exponent: 0.34', { timeout: 90_000 });
  await expect(out).toContainText('A: 406.4');
  await expect(out).toContainText('loss=1.931');
  await expect(out).toContainText('loss=2.575');
  expect(errors).toEqual([]);
});
