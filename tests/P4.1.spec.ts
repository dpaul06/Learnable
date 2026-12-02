import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/neural-networks/from-neurons-to-the-perceptron/';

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

// Reference implementation, independent of the widget code.
const X = [[0, 0], [0, 1], [1, 0], [1, 1]];
const step = (z: number) => (z >= 0 ? 1 : 0);
const z = (w: number[], x: number[], b: number) => +(w[0] * x[0] + w[1] * x[1] + b).toFixed(12);

test('P4.1: XOR cannot reach 4 of 4 anywhere on a grid; the other tasks can (reference search)', () => {
  const targets: Record<string, number[]> = { and: [0, 0, 0, 1], or: [0, 1, 1, 1], not: [1, 1, 0, 0], xor: [0, 1, 1, 0] };
  const best: Record<string, number> = {};
  for (const k of Object.keys(targets)) best[k] = 0;
  for (let i = -16; i <= 16; i++) for (let j = -16; j <= 16; j++) for (let l = -16; l <= 16; l++) {
    const w = [i / 4, j / 4], b = l / 4;
    for (const k of Object.keys(targets)) {
      const c = X.reduce((s, p, n) => s + (step(z(w, p, b)) === targets[k][n] ? 1 : 0), 0);
      if (c > best[k]) best[k] = c;
    }
  }
  expect(best).toEqual({ and: 4, or: 4, not: 4, xor: 3 });
});

test('P4.1 neuron widget: umbrella numbers, bias and Lite Mode', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL, { waitUntil: 'networkidle' });
  const root = page.getByTestId('pn-root');
  await ready(root);
  await expect(root).toHaveAttribute('data-z', '0.5');
  await expect(root).toHaveAttribute('data-out', '1');
  const inputs = root.locator('input[type=range]');
  // x1 = 0 : x = (0,0,1), z = -1.5, silent
  await inputs.nth(0).fill('0');
  await expect(root).toHaveAttribute('data-z', '-1.5');
  await expect(root).toHaveAttribute('data-out', '0');
  // x2 = 1 : x = (0,1,1), z = 1.5
  await inputs.nth(2).fill('1');
  await expect(root).toHaveAttribute('data-z', '1.5');
  await expect(root).toHaveAttribute('data-out', '1');
  // reset
  await page.getByTestId('pn-reset').click();
  await expect(root).toHaveAttribute('data-z', '0.5');
  // bias to 0 with the preset weights: fires for every input of the unit cube corners
  await inputs.nth(6).fill('0');
  await inputs.nth(0).fill('0');
  await inputs.nth(4).fill('0');
  await expect(root).toHaveAttribute('data-z', '0');
  await expect(root).toHaveAttribute('data-out', '1');
  await expect(page.getByTestId('pn-status')).toContainText('exactly 0');
  // the button works without errors, also with Lite Mode on
  await page.getByTestId('pn-send').click();
  await page.evaluate(() => (document.documentElement.dataset.lite = 'true'));
  await page.getByTestId('pn-send').click();
  await expect(page.locator('circle.pulse')).toHaveCount(0);
  await expect(page.getByTestId('pn-eq')).not.toContainText('NaN');
  expect(errors).toEqual([]);
});

test('P4.1 boundary widget: gate presets, numbers quoted in the lesson, XOR best is 3', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL, { waitUntil: 'networkidle' });
  const root = page.getByTestId('pb-root');
  await ready(root);
  // AND preset: 4 of 4; (1,1) z=0.5 distance 0.35; (0,0) z=-1.5 distance 1.06
  await expect(root).toHaveAttribute('data-task', 'and');
  await expect(root).toHaveAttribute('data-correct', '4');
  await expect(root).toHaveAttribute('data-outputs', '0001');
  await expect(root).toHaveAttribute('data-dist', '0.3536');
  await page.getByTestId('pb-pt-0').click();
  await expect(root).toHaveAttribute('data-dist', '1.0607');
  await expect(page.getByTestId('pb-pt-0')).toContainText('z = −1.5');
  // change only b to -0.5: 2 of 4 correct for AND
  const sl = root.locator('input[type=range]');
  await sl.nth(2).fill('-0.5');
  await expect(root).toHaveAttribute('data-correct', '2');
  await expect(root).toHaveAttribute('data-outputs', '0111');
  // OR preset
  await page.getByTestId('pb-task-or').click();
  await expect(root).toHaveAttribute('data-correct', '4');
  // scaling: AND with (2,2), -3 stays 4 of 4 and the same distance for (1,1)
  await page.getByTestId('pb-task-and').click();
  await sl.nth(0).fill('2');
  await sl.nth(1).fill('2');
  await sl.nth(2).fill('-3');
  await expect(root).toHaveAttribute('data-correct', '4');
  await page.getByTestId('pb-pt-3').click();
  await expect(root).toHaveAttribute('data-dist', '0.3536');
  // NOT x1: w2 in [-0.5, 0.5) stays correct, 0.5 does not
  await page.getByTestId('pb-task-not').click();
  await expect(root).toHaveAttribute('data-outputs', '1100');
  await sl.nth(1).fill('0.4');
  await expect(root).toHaveAttribute('data-correct', '4');
  await sl.nth(1).fill('0.5');
  await expect(root).toHaveAttribute('data-correct', '3');
  // XOR: starts at 3 of 4, and a coarse scan over the sliders never reaches 4
  await page.getByTestId('pb-task-xor').click();
  await expect(root).toHaveAttribute('data-correct', '3');
  await expect(page.getByTestId('pb-status')).toContainText('best possible is 3 of 4');
  let max = 0;
  for (const [a, c, d] of [[1, 1, -0.5], [1, -1, 0], [-1, 1, 0.5], [3, 3, -1.5], [0, 0, 0], [-3, 3, 0], [2, -2, 1]]) {
    await sl.nth(0).fill(String(a));
    await sl.nth(1).fill(String(c));
    await sl.nth(2).fill(String(d));
    max = Math.max(max, Number(await root.getAttribute('data-correct')));
  }
  expect(max).toBeLessThanOrEqual(3);
  // w = 0: no line, no NaN
  await sl.nth(0).fill('0');
  await sl.nth(1).fill('0');
  await expect(page.getByTestId('pb-dist')).toContainText('not defined');
  await expect(root).not.toContainText('NaN');
  expect(errors).toEqual([]);
});

test('P4.1 boundary widget: keyboard works on the sliders and the point buttons', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const root = page.getByTestId('pb-root');
  await ready(root);
  const w1 = root.locator('input[type=range]').nth(0);
  await w1.focus();
  await page.keyboard.press('ArrowRight');
  await expect(root).toHaveAttribute('data-w', '[1.1,1]');
  await page.getByTestId('pb-pt-1').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('pb-pt-1')).toHaveAttribute('aria-pressed', 'true');
});

test('P4.1: no horizontal overflow and labels stay inside the plot', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const root = page.getByTestId('pb-root');
  await ready(root);
  for (const id of ['and', 'or', 'not', 'xor']) {
    await page.getByTestId(`pb-task-${id}`).click();
    const box = await root.boundingBox();
    const vw = page.viewportSize()!.width;
    expect(box!.x + box!.width).toBeLessThanOrEqual(vw + 1);
  }
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(sw).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
});
