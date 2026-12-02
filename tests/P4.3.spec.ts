import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/neural-networks/multi-layer-perceptrons/';
// Loss and accuracy of the playground network after 0, 1, 5, 20 and 100 steps, computed with NumPy (tests/data/P4.3-reference.py).
const EXPECTED = JSON.parse(readFileSync('tests/data/P4.3-expected.json', 'utf8'));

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
  const w = page.locator('[data-testid="mlp-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (w: Locator, attr: string) => Number(await w.getAttribute(attr));
const LR = [0.1, 0.5, 2];

async function configure(w: Locator, c: { preset: string; arch: string; act: string; lr: number; seed: number }) {
  await t(w, `mlp-preset-${c.preset}`).click();
  await t(w, `mlp-arch-${c.arch}`).click();
  await t(w, `mlp-act-${c.act}`).click();
  await t(w, `mlp-lr-${LR.indexOf(c.lr)}`).click();
  for (let i = 0; i < 7 && (await w.getAttribute('data-seed')) !== String(c.seed); i++) await t(w, 'mlp-newstart').click();
  await t(w, 'mlp-reset').click();
}

test('P4.3: loss and accuracy after 0, 1, 5, 20 and 100 steps match a NumPy reference (7 settings)', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  for (const run of EXPECTED) {
    await configure(w, run);
    let done = 0;
    for (const k of [0, 1, 5, 20]) {
      while (done < k) { await t(w, 'mlp-step').click(); done++; }
      const [loss, acc] = run.checks[String(k)];
      expect(await num(w, 'data-step')).toBe(k);
      expect(Math.abs((await num(w, 'data-loss')) - loss), `${run.preset} ${run.arch} ${run.act} step ${k}`).toBeLessThan(1e-9);
      expect(await num(w, 'data-acc')).toBeCloseTo(acc, 9);
    }
    await t(w, 'mlp-reset').click();
    await t(w, 'mlp-step100').click();
    const [loss, acc] = run.checks['100'];
    expect(await num(w, 'data-step')).toBe(100);
    expect(Math.abs((await num(w, 'data-loss')) - loss), `${run.preset} ${run.arch} ${run.act} step 100`).toBeLessThan(1e-9);
    expect(await num(w, 'data-acc')).toBeCloseTo(acc, 9);
  }
  expect(errors).toEqual([]);
});

test('P4.3: both planes are drawn, the boundary exists once trained, and the hidden plane shows one straight line', async ({ page }) => {
  const w = await open(page);
  await t(w, 'mlp-lr-2').click();
  await t(w, 'mlp-step100').click();
  expect(await num(w, 'data-acc')).toBeGreaterThan(0.95);
  await expect(t(w, 'mlp-input-plane').locator('circle.pt')).toHaveCount(40);
  await expect(t(w, 'mlp-input-plane').locator('path.pt')).toHaveCount(40);
  await expect(t(w, 'mlp-hidden-plane').locator('circle.pt')).toHaveCount(40);
  expect(await t(w, 'mlp-input-plane').locator('line.bound').count()).toBeGreaterThan(5);
  await expect(t(w, 'mlp-hidden-line')).toHaveCount(1);
  await expect(t(w, 'mlp-status')).toContainText(/Step 100: \d+% correct/);
  // a data set the network separates completely says so
  await t(w, 'mlp-preset-linear').click();
  await t(w, 'mlp-step100').click();
  expect(await num(w, 'data-acc')).toBe(1);
  await expect(t(w, 'mlp-status')).toContainText('one straight line now separates');
});

test('P4.3: with no squashing step XOR cannot be learned, and a bigger network does circles that 2-2-1 cannot', async ({ page }) => {
  const w = await open(page);
  await configure(w, { preset: 'xor', arch: 'one', act: 'linear', lr: 2, seed: 1 });
  await t(w, 'mlp-step100').click();
  await t(w, 'mlp-step100').click();
  expect(await num(w, 'data-acc')).toBeLessThan(0.6);
  await expect(t(w, 'mlp-status')).toContainText('Keep training');
  await expect(t(w, 'mlp-status')).not.toContainText('whatever the data');
  for (let i = 0; i < 18; i++) await t(w, 'mlp-step100').click();
  expect(await num(w, 'data-step')).toBe(2000);
  await expect(t(w, 'mlp-status')).toContainText('one straight line');
  await configure(w, { preset: 'circles', arch: 'one', act: 'tanh', lr: 2, seed: 1 });
  for (let i = 0; i < 4; i++) await t(w, 'mlp-step100').click();
  expect(await num(w, 'data-acc')).toBeLessThan(0.9);
  await configure(w, { preset: 'circles', arch: 'two', act: 'tanh', lr: 2, seed: 1 });
  for (let i = 0; i < 4; i++) await t(w, 'mlp-step100').click();
  expect(await num(w, 'data-acc')).toBeGreaterThan(0.99);
});

test('P4.3: Play animates and Pause stops; focus stays on the button; Reset returns to step 0', async ({ page }) => {
  const w = await open(page);
  const play = t(w, 'mlp-play');
  await play.focus();
  await page.keyboard.press('Enter');
  await expect(play).toHaveText('Pause');
  await expect(play).toBeFocused();
  await expect.poll(async () => await num(w, 'data-step')).toBeGreaterThan(30);
  await page.keyboard.press('Enter');
  await expect(play).toHaveText('Play');
  await expect(play).toBeFocused();
  const stopped = await num(w, 'data-step');
  await page.waitForTimeout(250);
  expect(await num(w, 'data-step')).toBe(stopped);
  await t(w, 'mlp-reset').click();
  expect(await num(w, 'data-step')).toBe(0);
});

test('P4.3: in Lite Mode Play trains to the end without animation', async ({ page }) => {
  const w = await open(page);
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
  await t(w, 'mlp-lr-2').click();
  const play = t(w, 'mlp-play');
  await expect(play).toHaveText('Train to the end');
  await play.click();
  await expect.poll(async () => await num(w, 'data-step'), { timeout: 20000 }).toBe(2000);
  expect(await num(w, 'data-acc')).toBeGreaterThan(0.95);
  await expect(w.locator('[data-playing="true"]')).toHaveCount(0);
});

test('P4.3: the widget fits 360 px and no number shows NaN or infinity', async ({ page }) => {
  const w = await open(page);
  for (const p of ['xor', 'circles', 'moons', 'linear']) {
    await t(w, `mlp-preset-${p}`).click();
    for (const a of ['relu', 'linear', 'tanh']) {
      await t(w, `mlp-act-${a}`).click();
      await t(w, 'mlp-lr-2').click();
      await t(w, 'mlp-step100').click();
      const text = await w.innerText();
      expect(text).not.toMatch(/NaN|Infinity|∞/);
      const box = await w.boundingBox();
      expect(box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    }
  }
});
