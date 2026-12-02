import { test, expect, type Page, type Locator } from '@playwright/test';
import { makeScene, gray } from '../src/widgets/vision/imagesScene';

const URL = '/vision/images-as-tensors/';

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
async function zoomWidget(page: Page) {
  await page.goto(URL);
  const w = page.locator('.zp-widget');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);

test('P5.1 scene: the numbers the lesson quotes', () => {
  const s = makeScene();
  expect(s.length).toBe(32);
  expect(s[0].length).toBe(32);
  expect(s[14][9]).toEqual([200, 60, 50]);
  expect(gray(s[14][9])).toBe(101);
  expect(s[7][24]).toEqual([255, 220, 40]);
  expect(s[0][0]).toEqual([60, 130, 220]);
});

test('P5.1 zoom widget: numbers appear only from 4x, readout and shapes', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await zoomWidget(page);
  await expect(t(w, 'zp-num')).toHaveCount(0);
  await expect(t(w, 'zp-code')).toContainText('img[14, 9] = [200, 60, 50]');
  await expect(t(w, 'zp-tcode')).toContainText('t[:, 14, 9] = [200, 60, 50]');
  await expect(t(w, 'zp-shape')).toContainText('(32, 32, 3)');
  await expect(t(w, 'zp-shape2')).toContainText('(3, 32, 32)');
  await expect(t(w, 'zp-mem')).toContainText('uint8: 3,072 bytes');
  await t(w, 'zp-zoom-2').click();
  await expect(t(w, 'zp-num')).toHaveCount(0);
  await t(w, 'zp-zoom-4').click();
  await expect(t(w, 'zp-zoom-4')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'zp-num')).toHaveCount(8 * 8 * 3);
  await t(w, 'zp-zoom-8').click();
  await expect(t(w, 'zp-num')).toHaveCount(4 * 4 * 3);
  await t(w, 'zp-mode-gray').click();
  await expect(t(w, 'zp-num')).toHaveCount(4 * 4);
  await expect(t(w, 'zp-code')).toContainText('gray[14, 9] = 101');
  await expect(t(w, 'zp-shape')).toContainText('(32, 32)');
  await expect(t(w, 'zp-shape2')).toContainText('(1, 32, 32)');
  await t(w, 'zp-mode-g').click();
  await expect(t(w, 'zp-code')).toContainText('img[14, 9, 1] = 60');
  await t(w, 'zp-mode-rgb').click();
  await t(w, 'zp-float').click();
  await expect(t(w, 'zp-code')).toContainText('[0.784, 0.235, 0.196]');
  await expect(t(w, 'zp-mem')).toContainText('float32: 12,288 bytes');
  expect(errors).toEqual([]);
});

test('P5.1 zoom widget: keyboard and buttons move the selection, window follows', async ({ page }) => {
  const w = await zoomWidget(page);
  await t(w, 'zp-zoom-8').click();
  await t(w, 'zp-view').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await expect(t(w, 'zp-pos')).toContainText('row 15');
  await expect(t(w, 'zp-pos')).toContainText('column 10');
  await t(w, 'zp-up').click();
  await t(w, 'zp-left').click();
  await expect(t(w, 'zp-pos')).toContainText('row 14');
  await expect(t(w, 'zp-pos')).toContainText('column 9');
  for (let i = 0; i < 40; i++) await t(w, 'zp-up').click({ noWaitAfter: true });
  await expect(t(w, 'zp-pos')).toContainText('row 0');
  await expect(t(w, 'zp-code')).toContainText('img[0, 9]');
  // the window follows: the selected pixel has numbers on screen
  await expect(t(w, 'zp-num')).toHaveCount(4 * 4 * 3);
});

test('P5.1 zoom widget: click selects a pixel', async ({ page }) => {
  const w = await zoomWidget(page);
  const box = await w.locator('svg').boundingBox();
  await page.mouse.click(box!.x + (box!.width * 0.5) / 32, box!.y + (box!.height * 0.5) / 32); // top-left cell
  await expect(t(w, 'zp-code')).toContainText('img[0, 0] = [60, 130, 220]');
});

test('P5.1 flatten widget: positions, neighbours and shift counts', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.fs-widget');
  await ready(w);
  await expect(t(w, 'fs-pos')).toContainText('position 19');
  await expect(t(w, 'fs-nb')).toContainText('position 20');
  await expect(t(w, 'fs-nb')).toContainText('position 27, 8 places away');
  await expect(t(w, 'fs-diff')).toContainText('0 of the 64');
  await t(w, 'fs-right').click();
  await expect(t(w, 'fs-diff')).toContainText('14 of the 64');
  await expect(t(w, 'fs-diff')).toContainText('11 are still on ink');
  await t(w, 'fs-right').click();
  await expect(t(w, 'fs-diff')).toContainText('26 of the 64');
  await expect(t(w, 'fs-diff')).toContainText('4 are still on ink');
  await t(w, 'fs-right').click();
  await expect(t(w, 'fs-shift')).toContainText('+2');
  await t(w, 'fs-left').click();
  await t(w, 'fs-left').click();
  await expect(t(w, 'fs-diff')).toContainText('0 of the 64');
  await t(w, 'fs-left').click();
  await expect(t(w, 'fs-diff')).toContainText('14 of the 64');
  // keyboard: arrow down moves the selection by one row (8 positions)
  const cells = t(w, 'fs-cell');
  await cells.nth(19).focus();
  await page.keyboard.press('ArrowDown');
  await expect(t(w, 'fs-pos')).toContainText('position 27');
  await expect(cells.nth(27)).toBeFocused();
  expect(errors).toEqual([]);
});

test('P5.1 widgets fit a phone', async ({ page }) => {
  await page.goto(URL);
  for (const sel of ['.zp-widget', '.fs-widget']) {
    const w = page.locator(sel);
    await ready(w);
    const over = await w.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return [...el.querySelectorAll('*')].filter((c) => c.getBoundingClientRect().right > r.right + 1).length;
    });
    expect(over, sel).toBe(0);
  }
});
