import { test, expect, type Page, type Locator } from '@playwright/test';
import { G0, G1, PRIOR1, accuracy, lrPost1, genPost1, LRFIT, logMarginal, sampleModel } from '../src/widgets/generative/generativeFns';

const URL = '/generative/generative-vs-discriminative-models/';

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
  const w = page.locator('[data-testid="gv-widget"]');
  await ready(w);
  return w;
}

test('P8.1: the fitted numbers match the numbers printed on the page', () => {
  expect(G0.m[0]).toBeCloseTo(2.7637, 3);
  expect(G0.m[1]).toBeCloseTo(3.2665, 3);
  expect(G1.m[0]).toBeCloseTo(5.5122, 3);
  expect(G1.m[1]).toBeCloseTo(4.9148, 3);
  expect(G0.C.a).toBeCloseTo(1.1354, 3);
  expect(G0.C.b).toBeCloseTo(0.7667, 3);
  expect(G1.C.b).toBeCloseTo(-0.3874, 3);
  expect(PRIOR1).toBe(0.5);
  expect(LRFIT.w1).toBeCloseTo(2.6532, 3);
  expect(LRFIT.w2).toBeCloseTo(1.7867, 3);
  expect(LRFIT.b).toBeCloseTo(-19.6367, 3);
  expect(accuracy(lrPost1)).toBeCloseTo(115 / 120, 6);
  expect(accuracy(genPost1)).toBeCloseTo(115 / 120, 6);
  expect(lrPost1(5.5, 5)).toBeCloseTo(0.9799, 4);
  expect(lrPost1(10, 0)).toBeCloseTo(0.999, 3);
  expect(logMarginal(5.5, 5)).toBeCloseTo(-1.8, 1);
  expect(logMarginal(10, 0)).toBeCloseTo(-26.2, 1);
  expect(lrPost1(4.7, 4.5)).toBeCloseTo(0.7054, 3);
  expect(genPost1(4.7, 4.5)).toBeCloseTo(0.6697, 3);
  // sampling is deterministic for a seed and gives 20 points
  const a = sampleModel(20, 1001), b = sampleModel(20, 1001);
  expect(a).toEqual(b);
  expect(a.length).toBe(20);
});

test('P8.1: widget probe, samples, keyboard', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(t(w, 'gv-acc-lr')).toHaveText('95.8%');
  await expect(t(w, 'gv-acc-gen')).toHaveText('95.8%');
  await expect(t(w, 'gv-plr')).toHaveText('0.705');
  await expect(t(w, 'gv-pgen')).toHaveText('0.670');
  await expect(t(w, 'gv-far')).toHaveCount(0);

  await t(w, 'gv-p-inside').click();
  await expect(t(w, 'gv-plr')).toHaveText('0.980');
  await expect(t(w, 'gv-logpx')).toHaveText('−1.8');

  await t(w, 'gv-p-far').click();
  await expect(t(w, 'gv-plr')).toHaveText('0.999');
  await expect(t(w, 'gv-pgen')).toHaveText('> 0.9999');
  await expect(t(w, 'gv-logpx')).toHaveText('−26.2');
  await expect(t(w, 'gv-far')).toBeVisible();

  // samples
  await expect(t(w, 'gv-sample')).toHaveCount(0);
  await t(w, 'gv-sample-btn').click();
  await expect(t(w, 'gv-sample')).toHaveCount(20);
  await t(w, 'gv-sample-btn').click();
  await expect(t(w, 'gv-sample')).toHaveCount(40);
  await expect(t(w, 'gv-count')).toContainText('40 drawn');
  for (let i = 0; i < 3; i++) await t(w, 'gv-sample-btn').click();
  await expect(t(w, 'gv-sample')).toHaveCount(100);
  await expect(t(w, 'gv-sample-btn')).toBeDisabled();
  await t(w, 'gv-clear').click();
  await expect(t(w, 'gv-sample')).toHaveCount(0);
  await expect(t(w, 'gv-sample-btn')).toBeEnabled();

  // keyboard: Tab to the probe, arrows move it
  await t(w, 'gv-p-between').click();
  const probe = t(w, 'gv-probe-disc');
  await probe.focus();
  await page.keyboard.press('ArrowRight');
  await expect(t(w, 'gv-x1')).toHaveText('4.95');
  await page.keyboard.press('ArrowUp');
  await expect(t(w, 'gv-x2')).toHaveText('4.75');
  await page.keyboard.press('Shift+ArrowLeft');
  await expect(t(w, 'gv-x1')).toHaveText('3.95');
  expect(errors).toEqual([]);
});

test('P8.1: widget fits a 360 px phone and shows both panels', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  const w = await open(page);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(360);
  const sw = await w.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(sw).toBeLessThanOrEqual(1);
  const a = await t(w, 'gv-svg-disc').boundingBox();
  const b = await t(w, 'gv-svg-gen').boundingBox();
  expect(a!.width).toBeLessThanOrEqual(340);
  expect(b!.y).toBeGreaterThan(a!.y + a!.height - 1); // stacked
  await page.screenshot({ path: '/tmp/claude-1000/s/324158313396/scratchpad/P8.1/widget-360.png', clip: { x: 0, y: Math.max(0, box!.y), width: 360, height: Math.min(780, box!.height) } }).catch(() => {});
});

test('P8.1: the first code cell prints the numbers of the text', async ({ page }) => {
  await page.goto(URL);
  const runner = page.locator('.runner').first();
  await ready(runner);
  await runner.getByRole('button', { name: /Run/ }).click();
  const out = runner.locator('.runner-out');
  await expect(out).toContainText('p(spam|x)  = 0.959', { timeout: 90_000 });
  await expect(out).toContainText('p(x)       = 0.1082');
  await expect(out).toContainText('spam 3.67');
});

test('P8.1: the second and third code cells print the numbers of the text', async ({ page }) => {
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(1));
  await runners.nth(1).getByRole('button', { name: /Run/ }).click();
  const o1 = runners.nth(1).locator('.runner-out');
  await expect(o1).toContainText('mean 0: [2.76 3.27]  mean 1: [5.51 4.91]', { timeout: 90_000 });
  await expect(o1).toContainText('accuracy: 0.958');
  await expect(o1).toContainText('(5.5, 5.0) log p(x) = -1.8');
  await expect(o1).toContainText('(10.0, 0.0) log p(x) = -26.2');
  await expect(o1).toContainText('1 [3.59 5.51]');
  await ready(runners.nth(2));
  await runners.nth(2).getByRole('button', { name: /Run/ }).click();
  const o2 = runners.nth(2).locator('.runner-out');
  await expect(o2).toContainText('w: [2.65 1.79]  b: -19.64', { timeout: 90_000 });
  await expect(o2).toContainText('LR p(1|x) = 0.999');
});
