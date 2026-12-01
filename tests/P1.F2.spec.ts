import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/math/optimization/convex-vs-non-convex/';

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
  const w = page.locator('.vr-widget');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (l: Locator) => parseFloat((await l.innerText()).replace('−', '-'));
const range = (w: Locator, i: number) => w.locator('input[type="range"]').nth(i);

test('P1.F2: the page loads, the widget has no errors and the strip has 170 cells', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  expect(await t(w, 'vr-strip').locator('rect').count()).toBe(170);
  expect(await t(w, 'vr-strip').locator('rect[data-basin="global"]').count()).toBeGreaterThan(50);
  expect(await t(w, 'vr-strip').locator('rect[data-basin="local"]').count()).toBeGreaterThan(50);
  expect(errors).toEqual([]);
});

test('P1.F2: two valleys slice: the local and the global minimum, with the numbers of the lesson', async ({ page }) => {
  const w = await open(page);
  // default start 1.4 and eta 0.05
  expect(await num(t(w, 'vr-end'))).toBeCloseTo(0.96, 3);
  expect(await num(t(w, 'vr-value'))).toBeCloseTo(0.294, 3);
  expect(await num(t(w, 'vr-steps'))).toBe(33);
  await expect(t(w, 'vr-status')).toContainText('local minimum');
  await expect(t(w, 'vr-which')).toContainText('local minimum');
  await range(w, 0).fill('-0.5');
  expect(await num(t(w, 'vr-end'))).toBeCloseTo(-1.036, 3);
  expect(await num(t(w, 'vr-value'))).toBeCloseTo(-0.305, 3);
  expect(await num(t(w, 'vr-steps'))).toBe(30);
  await expect(t(w, 'vr-status')).toContainText('global minimum');
  // the hilltop is at 0.0754: 0.07 is on the left side, 0.08 on the right side
  await range(w, 0).fill('0.07');
  expect(await num(t(w, 'vr-end'))).toBeCloseTo(-1.036, 3);
  await range(w, 0).fill('0.08');
  expect(await num(t(w, 'vr-end'))).toBeCloseTo(0.96, 3);
  // the default chord from -1.2 to 1.2 fails at the hilltop side
  await expect(t(w, 'vr-chord-status')).toContainText('not convex');
});

test('P1.F2: two valleys slice: a start exactly on the hilltop stays put', async ({ page }) => {
  const w = await open(page);
  await t(w, 'vr-go-flat-0').click();
  expect(await num(t(w, 'vr-steps'))).toBe(0);
  await expect(t(w, 'vr-status')).toContainText('stays put');
  expect(await num(t(w, 'vr-value'))).toBeCloseTo(1.011, 3);
});

test('P1.F2: bowl: always the same bottom, and no failing chord exists', async ({ page }) => {
  const w = await open(page);
  await t(w, 'vr-preset-bowl').click();
  for (const s of ['-2.4', '-0.3', '2.2']) {
    await range(w, 0).fill(s);
    expect(Math.abs(await num(t(w, 'vr-end')))).toBeLessThan(1e-3);
    await expect(t(w, 'vr-which')).toHaveText('global minimum');
  }
  expect(await t(w, 'vr-strip').locator('rect[data-basin="global"]').count()).toBe(170);
  await expect(t(w, 'vr-chord-status')).toContainText('lies on or above');
  await t(w, 'vr-search').click();
  await expect(t(w, 'vr-found')).toContainText('No failing pair');
});

test('P1.F2: double well: a ball exactly on the hilltop stays put, a tiny nudge rolls it away, the chord fails by 1', async ({ page }) => {
  const w = await open(page);
  await t(w, 'vr-preset-well').click();
  await t(w, 'vr-go-flat-0').click();
  expect(await num(t(w, 'vr-steps'))).toBe(0);
  await expect(t(w, 'vr-status')).toContainText('stays put');
  await range(w, 0).fill('0.01');
  expect(await num(t(w, 'vr-end'))).toBeCloseTo(1, 3);
  await expect(t(w, 'vr-which')).toContainText('tied');
  await expect(t(w, 'vr-chord-status')).toContainText('by 1');
  await t(w, 'vr-search').click();
  await expect(t(w, 'vr-found')).toContainText('Found one');
});

test('P1.F2: plateau curve: one minimum, a ball from the right creeps toward the flat bend and never passes it', async ({ page }) => {
  const w = await open(page);
  await t(w, 'vr-preset-plateau').click();
  expect(await num(t(w, 'vr-steps'))).toBe(3000);
  expect(await num(t(w, 'vr-end'))).toBeGreaterThan(1);
  expect(await num(t(w, 'vr-end'))).toBeLessThan(1.01);
  await expect(t(w, 'vr-status')).toContainText('creeping');
  await expect(t(w, 'vr-which')).toContainText('creeping');
  await range(w, 0).fill('0.5');
  expect(await num(t(w, 'vr-steps'))).toBe(143);
  expect(Math.abs(await num(t(w, 'vr-end')))).toBeLessThan(1e-3);
  await expect(t(w, 'vr-chord-status')).toContainText('not convex');
  await t(w, 'vr-go-flat-0').click();
  await expect(t(w, 'vr-status')).toContainText('stays put');
});

test('P1.F2: a step size that is too big is reported', async ({ page }) => {
  const w = await open(page);
  await range(w, 1).fill('0.3');
  await expect(t(w, 'vr-status')).toContainText('Lower η');
  expect(await t(w, 'vr-strip').locator('rect[data-basin="none"]').count()).toBe(170);
});

test('P1.F2: 2-D map of P1.F1: basins, the pass as a saddle, and a start exactly at the pass', async ({ page }) => {
  const w = await open(page);
  await t(w, 'vr-preset-map').click();
  expect(await t(w, 'vr-cells').locator('rect').count()).toBe(36 * 30);
  await expect(t(w, 'vr-end')).toHaveText('(0.96, 0)');
  expect(await num(t(w, 'vr-steps'))).toBe(136);
  await expect(t(w, 'vr-status')).toContainText('local minimum');
  await t(w, 'vr-go-flat-0').click(); // the pass line, y = 1
  expect(await num(t(w, 'vr-steps'))).toBe(138);
  await expect(t(w, 'vr-which')).toContainText('flat point');
  await expect(t(w, 'vr-status')).toContainText('pass');
  await t(w, 'vr-go-pass').click();
  expect(await num(t(w, 'vr-steps'))).toBe(0);
  await expect(t(w, 'vr-status')).toContainText('stays put');
  expect(await t(w, 'vr-cells').locator('rect[data-basin="global"]').count()).toBeGreaterThan(300);
  expect(await t(w, 'vr-cells').locator('rect[data-basin="local"]').count()).toBeGreaterThan(300);
});

test('P1.F2: keyboard moves the start and the readouts follow', async ({ page }) => {
  const w = await open(page);
  await t(w, 'vr-handle').focus();
  const before = await t(w, 'vr-start').innerText();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
  expect(await t(w, 'vr-start').innerText()).not.toBe(before);
  expect(await num(t(w, 'vr-start'))).toBeCloseTo(1.2, 2);
});

test('P1.F2: the roll animates, and Lite Mode shows the whole path at once', async ({ page }) => {
  const w = await open(page);
  await range(w, 0).fill('-0.5');
  await expect(w).toHaveAttribute('data-anim', 'done', { timeout: 10_000 });
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  await page.reload();
  const w2 = page.locator('.vr-widget');
  await ready(w2);
  await expect(w2).toHaveAttribute('data-lite', 'true');
  await range(w2, 0).fill('-0.5');
  await expect(w2).toHaveAttribute('data-anim', 'done');
  await expect(w2).toContainText('whole path appears at once');
  await expect(t(w2, 'vr-replay')).toBeDisabled();
});

test('P1.F2: nothing in the page is wider than the screen, with the widget in every mode', async ({ page }) => {
  const w = await open(page);
  const vw = page.viewportSize()!.width;
  for (const k of ['bowl', 'well', 'tilted', 'plateau', 'map']) {
    await t(w, `vr-preset-${k}`).click();
    const over = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(over, `page width in ${k}`).toBeLessThanOrEqual(vw);
    const box = await w.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(vw);
  }
});

test('P1.F2: the lesson text has no unrendered math', async ({ page }) => {
  await page.goto(URL);
  const body = await page.locator('main').innerText();
  expect(body).not.toMatch(/\$[^$\n]{1,40}\$/);
  expect(await page.locator('.katex-error').count()).toBe(0);
});

test('P1.F2: review fixes: double well strip is all green, a small step size does not hide minima', async ({ page }) => {
  const w = await open(page);
  await t(w, 'vr-preset-well').click();
  expect(await t(w, 'vr-strip').locator('rect[data-basin="global"]').count()).toBe(170);
  // the 2-D map at eta = 0.01: the cells must still be coloured by the minimum they reach, not "not finished"
  await t(w, 'vr-preset-map').click();
  await range(w, 2).fill('0.01');
  const g = await t(w, 'vr-cells').locator('rect[data-basin="global"]').count();
  const l = await t(w, 'vr-cells').locator('rect[data-basin="local"]').count();
  expect(g).toBeGreaterThan(400);
  expect(l).toBeGreaterThan(400);
  expect(g + l).toBeGreaterThan(36 * 30 * 0.9);
  // 1-D strip at eta = 0.01 on the Two valleys slice and on the Plateau curve
  await t(w, 'vr-preset-tilted').click();
  await range(w, 1).fill('0.01');
  expect(await t(w, 'vr-strip').locator('rect[data-basin="none"]').count()).toBe(0);
  await t(w, 'vr-preset-plateau').click();
  await range(w, 1).fill('0.01');
  expect(await t(w, 'vr-strip').locator('rect[data-basin="global"]').count()).toBeGreaterThan(40);
  expect(await t(w, 'vr-strip').locator('rect[data-basin="slow"]').count()).toBeGreaterThan(0);
});

test('P1.F2: review fixes: the stay-put message depends on the kind of point, and the search message is honest', async ({ page }) => {
  const w = await open(page);
  await t(w, 'vr-preset-plateau').click();
  await t(w, 'vr-go-flat-0').click();
  await expect(t(w, 'vr-status')).toContainText('creeps slowly back');
  await expect(t(w, 'vr-status')).not.toContainText('rolls away');
  await t(w, 'vr-preset-well').click();
  await t(w, 'vr-go-flat-0').click();
  await expect(t(w, 'vr-status')).toContainText('rolls away');
  await t(w, 'vr-preset-bowl').click();
  await t(w, 'vr-search').click();
  await expect(t(w, 'vr-found')).toContainText('about 1,600 pairs');
});
