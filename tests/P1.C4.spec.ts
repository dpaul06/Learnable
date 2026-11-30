import { test, expect, type Page, type Locator } from '@playwright/test';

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

const URL = '/math/calculus/partial-derivatives/';
const len = async (loc: Locator) => {
  const bb = await loc.boundingBox();
  return Math.hypot(bb!.width, bb!.height);
};
const num = (s: string | null) => parseFloat((s ?? '').replace('−', '-'));

test('P1.C4 slice widget: defaults of every preset, the slice and the tangent are clearly visible', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.ss-widget');
  await ready(w);
  const expected: Record<string, [string, string]> = {
    bowl: ['2', '1'], saddle: ['2', '−2'], plane: ['1', '−0.5'], loss: ['−10', '−4'],
  };
  for (const key of ['bowl', 'saddle', 'plane', 'loss']) {
    await w.getByTestId(`ss-p-${key}`).click();
    await expect(w.getByTestId('ss-partial-x')).toContainText(`= ${expected[key][0]}`);
    await expect(w.getByTestId('ss-partial-y')).toContainText(`= ${expected[key][1]}`);
    for (const id of ['ss-slice-curve', 'ss-tangent3d', 'ss-graph-curve', 'ss-graph-tangent']) {
      expect(await len(w.getByTestId(id)), `${key} ${id}`).toBeGreaterThan(60);
    }
    // the surface is visible too
    expect(await len(w.getByTestId('ss-3d')), key).toBeGreaterThan(200);
    // and the same for slicing along the second input
    await w.getByTestId('ss-along-y').click();
    for (const id of ['ss-slice-curve', 'ss-tangent3d', 'ss-graph-curve', 'ss-graph-tangent']) {
      expect(await len(w.getByTestId(id)), `${key} along y ${id}`).toBeGreaterThan(60);
    }
    await w.getByTestId('ss-along-x').click();
  }
  expect(errors).toEqual([]);
});

test('P1.C4 slice widget: the loss surface gives the P0.2 slopes -10 and -4, and the nudge check agrees', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('.ss-widget');
  await ready(w);
  await w.getByTestId('ss-p-loss').click();
  await expect(w.getByTestId('ss-point')).toContainText('w = 1, b = 0, ℒ = 6');
  await expect(w.getByTestId('ss-status')).toContainText('slope at w = 1, b = 0 is −10');
  await expect(w.getByTestId('ss-status')).toContainText('falls as w increases');
  const check = await w.getByTestId('ss-check').locator('b').textContent();
  expect(num(check)).toBeCloseTo(-10, 6);
  await w.getByTestId('ss-along-y').click();
  await expect(w.getByTestId('ss-status')).toContainText('slope at w = 1, b = 0 is −4');
  const check2 = await w.getByTestId('ss-check').locator('b').textContent();
  expect(num(check2)).toBeCloseTo(-4, 6);
  // the bottom of the loss: both slopes are 0 at (2.5, -1)
  const s = w.getByRole('slider');
  await s.nth(0).fill('2.5');
  await s.nth(1).fill('-1');
  await expect(w.getByTestId('ss-partial-x')).toContainText('= 0');
  await expect(w.getByTestId('ss-partial-y')).toContainText('= 0');
  await expect(w.getByTestId('ss-point')).toContainText('ℒ = 0.5');
  await expect(w.getByTestId('ss-status')).toContainText('flat here');
  // the central-difference check shows 0 at the minimum (a forward difference would show a small non-zero number)
  expect(num(await w.getByTestId('ss-check').locator('b').textContent())).toBeCloseTo(0, 6);
});

test('P1.C4 slice widget: status is right for positive, negative and zero slope on the saddle', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('.ss-widget');
  await ready(w);
  await w.getByTestId('ss-p-saddle').click();
  await expect(w.getByTestId('ss-status')).toContainText('above 0, so f rises as x increases');
  await w.getByTestId('ss-along-y').click();
  await expect(w.getByTestId('ss-status')).toContainText('below 0, so f falls as y increases');
  const s = w.getByRole('slider');
  await s.nth(0).fill('0');
  await s.nth(1).fill('0');
  await expect(w.getByTestId('ss-partial-x')).toContainText('= 0');
  await expect(w.getByTestId('ss-partial-y')).toContainText('= 0');
  await expect(w.getByTestId('ss-status')).toContainText('flat here');
  await expect(w.getByTestId('ss-status')).not.toContainText('−0');
  // the slice curve and tangent are still drawn at the flat point
  expect(await len(w.getByTestId('ss-tangent3d'))).toBeGreaterThan(60);
});

test('P1.C4 slice widget: bowl partial in x does not depend on y; turning the view keeps everything drawn', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.ss-widget');
  await ready(w);
  const s = w.getByRole('slider');
  await expect(w.getByTestId('ss-partial-x')).toContainText('= 2');
  await s.nth(1).fill('-1.5');
  await expect(w.getByTestId('ss-partial-x')).toContainText('= 2');
  await expect(w.getByTestId('ss-partial-y')).toContainText('= −3');
  for (const yaw of ['0', '90', '180', '270', '360']) {
    await s.nth(2).fill(yaw);
    expect(await len(w.getByTestId('ss-slice-curve')), `yaw ${yaw}`).toBeGreaterThan(40);
    expect(await len(w.getByTestId('ss-tangent3d')), `yaw ${yaw}`).toBeGreaterThan(20);
  }
  expect(errors).toEqual([]);
});

test('P1.C4 slice widget: works by keyboard', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('.ss-widget');
  await ready(w);
  const x0 = w.getByRole('slider').nth(0);
  await x0.focus();
  await page.keyboard.press('ArrowRight'); // x0 = 1.1
  await expect(w.getByTestId('ss-partial-x')).toContainText('= 2.2');
  await w.getByTestId('ss-along-y').focus();
  await page.keyboard.press('Enter');
  await expect(w.getByTestId('ss-partial-y')).toContainText('(the slope shown)');
});

test('P1.C4 nudge widget: -10 and -4 at the P0.2 start, estimates close in, signs and zero case', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.nw-widget');
  await ready(w);
  await expect(w.getByTestId('nw-loss')).toContainText('= 6');
  await expect(w.getByTestId('nw-exact')).toContainText('∂ℒ/∂w = −10');
  await expect(w.getByTestId('nw-exact')).toContainText('∂ℒ/∂b = −4');
  // nudge w up by 0.01 (the default): loss 5.9005 and an estimate of -9.9533
  await expect(w.getByTestId('nw-loss-new')).toContainText('= 5.9005');
  const e1 = num(await w.getByTestId('nw-estimate').locator('b').textContent());
  expect(e1).toBeCloseTo(-9.9533, 3);
  const s = w.getByRole('slider');
  await s.nth(2).fill('3'); // 0.0001
  const e2 = num(await w.getByTestId('nw-estimate').locator('b').textContent());
  expect(e2).toBeCloseTo(-9.9995, 3);
  // nudge b
  await w.getByTestId('nw-b').click();
  const e3 = num(await w.getByTestId('nw-estimate').locator('b').textContent());
  expect(e3).toBeCloseTo(-3.9999, 3);
  await s.nth(2).fill('1'); // 0.01
  await expect(w.getByTestId('nw-loss-new')).toContainText('= 5.9601');
  // nudging down w raises the loss
  await w.getByTestId('nw-w').click();
  await w.getByTestId('nw-down').click();
  await expect(w.getByTestId('nw-loss-new')).toContainText('= 6.1005');
  await expect(w.getByTestId('nw-status')).toContainText('the loss rose, from 6 to 6.1005');
  expect(errors).toEqual([]);
});

test('P1.C4 nudge widget: the bottom of the loss has partials 0 and the status says so', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('.nw-widget');
  await ready(w);
  const s = w.getByRole('slider');
  await s.nth(0).fill('2.5');
  await s.nth(1).fill('-1');
  await expect(w.getByTestId('nw-loss')).toContainText('= 0.5');
  await expect(w.getByTestId('nw-exact')).toContainText('∂ℒ/∂w = 0');
  await expect(w.getByTestId('nw-exact')).toContainText('∂ℒ/∂b = 0');
  await expect(w.getByTestId('nw-status')).toContainText('its partial derivative is 0 here');
  // (2, 1): both partials positive
  await s.nth(0).fill('2');
  await s.nth(1).fill('1');
  await expect(w.getByTestId('nw-exact')).toContainText('∂ℒ/∂w = 3.3333');
  await expect(w.getByTestId('nw-exact')).toContainText('∂ℒ/∂b = 2');
});
