import { test, expect, type Page, type Locator } from '@playwright/test';
import { PHONE_MS } from './phone-budget';

const URL = '/math/optimization/stochastic-and-mini-batch-gradient-descent/';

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
  const w = page.locator('.sgd-widget');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (l: Locator) => parseFloat((await l.innerText()).replace('−', '-'));
const range = (w: Locator, i: number) => w.locator('input[type="range"]').nth(i);   // 0 eta, 1 epochs, 2 seed

test('P1.F4: defaults, with checked numbers and no errors', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  expect(await num(t(w, 'sgd-f-steps'))).toBe(20);
  expect(await num(t(w, 'sgd-s-steps'))).toBe(160);
  expect(await num(t(w, 'sgd-f-ex'))).toBe(640);
  expect(await num(t(w, 'sgd-s-ex'))).toBe(640);
  expect(await num(t(w, 'sgd-f-dist'))).toBeCloseTo(1.682, 3);
  expect(await num(t(w, 'sgd-s-dist'))).toBeCloseTo(0.14, 3);
  expect(await num(t(w, 'sgd-f-loss'))).toBeCloseTo(1.015, 3);
  expect(await num(t(w, 'sgd-s-loss'))).toBeCloseTo(0.628, 3);
  await expect(t(w, 'sgd-status')).toContainText('SGD is closer');
  await expect(t(w, 'sgd-spread')).toContainText('0.102');
  expect(errors).toEqual([]);
});

test('P1.F4: B = N gives the same path as full-batch, and with replacement it does not', async ({ page }) => {
  const w = await open(page);
  await t(w, 'sgd-b-32').click();
  await expect(t(w, 'sgd-status')).toContainText('identical');
  await expect(w).toHaveAttribute('data-anim', 'done', { timeout: 5000 });
  const a = await t(w, 'sgd-path-full').getAttribute('points');
  const b = await t(w, 'sgd-path-sgd').getAttribute('points');
  expect(a).toBe(b);
  expect(await num(t(w, 'sgd-s-steps'))).toBe(20);
  expect(await num(t(w, 'sgd-s-dist'))).toBe(await num(t(w, 'sgd-f-dist')));
  await t(w, 'sgd-replace').check();
  await expect(w).toHaveAttribute('data-anim', 'done', { timeout: 5000 });
  expect(await t(w, 'sgd-path-sgd').getAttribute('points')).not.toBe(a);
  await expect(t(w, 'sgd-status')).not.toContainText('identical');
});

test('P1.F4: B = 1 shows the seed-to-seed spread', async ({ page }) => {
  const w = await open(page);
  await t(w, 'sgd-b-1').click();
  expect(await num(t(w, 'sgd-s-steps'))).toBe(640);
  expect(await num(t(w, 'sgd-s-dist'))).toBeCloseTo(0.421, 3);
  await expect(t(w, 'sgd-spread')).toContainText('0.268');
  await expect(t(w, 'sgd-spread')).toContainText('0.039');
  await expect(t(w, 'sgd-spread')).toContainText('0.603');
  await range(w, 2).fill('2');   // another seed gives another path and another distance
  expect(await num(t(w, 'sgd-s-dist'))).not.toBeCloseTo(0.421, 2);
});

test('P1.F4: a big step size diverges SGD with B = 1 but not full-batch', async ({ page }) => {
  const w = await open(page);
  await range(w, 0).fill('0.15');
  await t(w, 'sgd-b-1').click();
  await expect(t(w, 'sgd-status')).toContainText('SGD diverges');
  await expect(t(w, 'sgd-status')).toContainText('0.164');
  await expect(t(w, 'sgd-spread')).toContainText('all 20 runs diverged');
  await t(w, 'sgd-b-32').click();
  await expect(t(w, 'sgd-status')).toContainText('identical');
  expect(await num(t(w, 'sgd-f-dist'))).toBeCloseTo(0.886, 3);
  await range(w, 0).fill('0.2');
  await expect(t(w, 'sgd-status')).toContainText('too big');
  await expect(t(w, 'sgd-status')).toContainText('diverges');
});

test('P1.F4: decaying the step size lets B = 1 settle', async ({ page }) => {
  const w = await open(page);
  await t(w, 'sgd-b-1').click();
  await range(w, 1).fill('40');
  expect(await num(t(w, 'sgd-s-dist'))).toBeCloseTo(0.422, 3);
  await t(w, 'sgd-decay').check();
  expect(await num(t(w, 'sgd-s-dist'))).toBeCloseTo(0.014, 3);
  await expect(t(w, 'sgd-status')).toContainText('slow progress')
  await expect(t(w, 'sgd-floor-note')).toBeVisible();
});

test('P1.F4: the start can be moved by keyboard and both runs follow', async ({ page }) => {
  const w = await open(page);
  const before = await num(t(w, 'sgd-f-dist'));
  await t(w, 'sgd-handle').focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  await expect(t(w, 'sgd-handle')).toHaveAttribute('aria-label', /w = 0\.25, b = 2\.95/);
  expect(await num(t(w, 'sgd-f-dist'))).not.toBeCloseTo(before, 3);
  expect(await t(w, 'sgd-b-4').getAttribute('aria-checked')).toBe('true');
});

test('P1.F4: show toggles and the chart axis toggle work', async ({ page }) => {
  const w = await open(page);
  await t(w, 'sgd-show-full').click();
  await expect(t(w, 'sgd-path-sgd')).toHaveCount(0);
  await expect(t(w, 'sgd-path-full')).toHaveCount(1);
  await t(w, 'sgd-show-sgd').click();
  await expect(t(w, 'sgd-path-full')).toHaveCount(0);
  await t(w, 'sgd-show-both').click();
  await t(w, 'sgd-x-steps').click();
  await expect(t(w, 'sgd-chart')).toContainText('steps');
  await expect(t(w, 'sgd-curve-sgd')).toHaveCount(1);
});

test('P1.F4: replay animates, and Lite Mode draws the paths at once', async ({ page }) => {
  const w = await open(page);
  await t(w, 'sgd-replay').click();
  await expect(w).toHaveAttribute('data-anim', 'running');
  await expect(w).toHaveAttribute('data-anim', 'done', { timeout: 5000 });
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  await page.goto(URL);
  const w2 = page.locator('.sgd-widget');
  await ready(w2);
  await expect(w2).toHaveAttribute('data-lite', 'true');
  await expect(t(w2, 'sgd-replay')).toBeDisabled();
  await t(w2, 'sgd-b-2').click();
  await expect(w2).toHaveAttribute('data-anim', 'done');
  await expect(w2).toContainText('whole path appears at once');
  expect((await t(w2, 'sgd-path-sgd').getAttribute('points'))!.split(' ').length).toBe(321);
});

test('P1.F4: the widget fits a 360 px phone and keeps its labels inside the map', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(360);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  const map = await t(w, 'sgd-map').boundingBox();
  const star = await t(w, 'sgd-star').boundingBox();
  expect(star!.x + star!.width).toBeLessThanOrEqual(map!.x + map!.width);
  expect(star!.y).toBeGreaterThanOrEqual(map!.y);
  for (const b of [1, 2, 4, 8, 16, 32]) {
    const bb = await t(w, `sgd-b-${b}`).boundingBox();
    expect(bb!.height).toBeGreaterThanOrEqual(30);
  }
});

test('P1.F4: an update stays fast with the CPU slowed 4x (phone speed)', async ({ page }) => {
  const w = await open(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const times: number[] = [];
  for (const b of [1, 2, 8, 1]) {
    const ms = await page.evaluate(async (id) => {
      const btn = document.querySelector(`[data-testid="sgd-b-${id}"]`) as HTMLElement;
      const t0 = performance.now();
      btn.click();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return performance.now() - t0;
    }, b);
    times.push(ms);
  }
  console.log('update times at 4x CPU slowdown (ms):', times.map((v) => Math.round(v)).join(', '));
  expect(Math.max(...times)).toBeLessThan(PHONE_MS);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await expect(t(w, 'sgd-s-steps')).toHaveText('640');
});

test('P1.F4: the lesson text has no doubled backslashes or raw math', async ({ page }) => {
  await page.goto(URL);
  const text = await page.locator('main').innerText();
  expect(text).not.toContain('\\\\');
  expect(text).not.toMatch(/\$[^$\n]{1,40}\$/);
  await expect(page.locator('h1')).toContainText('Stochastic and mini-batch gradient descent');
});
