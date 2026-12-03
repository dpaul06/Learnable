import { test, expect, type Page, type Locator } from '@playwright/test';
import { W, H, maskOf, area, iou, candidatesAt, boxCandidates, keeps, labelAt } from '../src/widgets/vision/foundationFns';

const URL = '/vision/foundation-models-for-vision/';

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

test('P5.14 data: cell counts and IoUs quoted in the lesson', () => {
  expect(W * H).toBe(1536);
  expect(area(maskOf('pane'))).toBe(9);
  expect(area(maskOf('window'))).toBe(25);
  expect(area(maskOf('house'))).toBe(272);
  expect(area(maskOf('sun'))).toBe(32);
  expect(iou(maskOf('pane'), maskOf('window'))).toBeCloseTo(9 / 25, 9);
  expect(iou(maskOf('house'), maskOf('window'))).toBeCloseTo(25 / 272, 9);
  const pane = candidatesAt(17, 19);
  expect(labelAt(17, 19)).toBe('pane');
  expect(pane.map((c) => c.area)).toEqual([9, 25, 272]);
  // the sun has no part or whole above it: three identical masks
  const sun = candidatesAt(40, 5);
  expect(sun.map((c) => c.area)).toEqual([32, 32, 32]);
  // an excluded point on the window frame rules out the window and the house, and keeps the pane
  const frame = { c: 15, r: 17, kind: 'minus' as const };
  expect(labelAt(15, 17)).toBe('frame');
  expect(pane.map((c) => keeps(c, [frame]))).toEqual([true, false, false]);
  // a box around the window: the window is the best match
  const best = boxCandidates([15, 17, 20, 22]);
  expect(best[0].name).toBe('window');
  expect(best[0].boxIou).toBe(1);
});

test('P5.14 widget: default, new point, extra points, box, keyboard', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="fc-root"]');
  await ready(w);
  await expect(w).toHaveAttribute('data-first', '17,19');
  await expect(t(w, 'fc-card-0')).toHaveAttribute('data-area', '9');
  await expect(t(w, 'fc-card-1')).toHaveAttribute('data-area', '25');
  await expect(t(w, 'fc-card-2')).toHaveAttribute('data-area', '272');
  // the default target is the middle mask, so it is on display with IoU 1
  await expect(w).toHaveAttribute('data-shown', 'window');
  await expect(t(w, 'fc-card-0')).toHaveAttribute('data-score', '0.36');
  await expect(t(w, 'fc-card-2')).toHaveAttribute('data-score', '0.09');
  // a different target
  await t(w, 'fc-meant-2').click();
  await expect(w).toHaveAttribute('data-shown', 'house');
  await t(w, 'fc-meant-1').click();

  // keyboard: move the cursor onto the sun (40, 5) from (17, 19) and press Enter
  const svg = t(w, 'fc-scene');
  await svg.focus();
  await expect(t(w, 'fc-mode-point')).toHaveAttribute('aria-pressed', 'true');
  for (let i = 0; i < 23; i++) await page.keyboard.press('ArrowRight');
  for (let i = 0; i < 14; i++) await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-first', '40,5');
  for (let i = 0; i < 3; i++) await expect(t(w, `fc-card-${i}`)).toHaveAttribute('data-area', '32');
  await expect(w.getByText('same cells as card 1').first()).toBeVisible();

  // mouse click on the pane, then an excluded point on the frame
  const clickCell = async (c: number, r: number) => {
    await svg.scrollIntoViewIfNeeded();
    const box = (await svg.boundingBox())!;
    await page.mouse.click(box.x + ((c + 0.5) / W) * box.width, box.y + ((r + 0.5) / H) * box.height);
  };
  await clickCell(17, 19);
  await expect(w).toHaveAttribute('data-first', '17,19');
  await t(w, 'fc-mode-minus').click();
  await expect(t(w, 'fc-mode-minus')).toHaveAttribute('aria-pressed', 'true');
  await clickCell(15, 17);
  await expect(w).toHaveAttribute('data-extras', '1');
  await expect(t(w, 'fc-card-0')).toHaveAttribute('data-ok', 'true');
  await expect(t(w, 'fc-card-1')).toHaveAttribute('data-ok', 'false');
  await expect(t(w, 'fc-card-2')).toHaveAttribute('data-ok', 'false');
  await expect(w).toHaveAttribute('data-shown', 'window pane');

  // an included point on the door: no candidate holds both points
  await t(w, 'fc-mode-plus').click();
  await clickCell(10, 23);
  await expect(t(w, 'fc-note')).toContainText('No candidate fits');

  // a box around the window frame
  await t(w, 'fc-mode-box').click();
  await clickCell(15, 17);
  await expect(t(w, 'fc-status')).toContainText('Box started');
  await clickCell(19, 21);
  await expect(w).toHaveAttribute('data-view', 'box');
  await expect(w).toHaveAttribute('data-shown', 'window');
  await expect(t(w, 'fc-card-0')).toHaveAttribute('data-score', '1.00');

  await t(w, 'fc-clear').click();
  await expect(w).toHaveAttribute('data-first', '17,19');
  await expect(w).toHaveAttribute('data-view', 'point');
  expect(errors).toEqual([]);
});

test('P5.14 widget at 360 px: no horizontal overflow, dark mode, update time', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(URL);
  const w = page.locator('[data-testid="fc-root"]');
  await ready(w);
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  for (const id of ['fc-mode-point', 'fc-mode-plus', 'fc-mode-minus', 'fc-mode-box', 'fc-meant-0', 'fc-card-0', 'fc-clear']) {
    const b = (await t(w, id).boundingBox())!;
    expect(b.height).toBeGreaterThanOrEqual(43.5);
  }
  const svg = t(w, 'fc-scene');
  const box = (await svg.boundingBox())!;
  const ms = await page.evaluate(async ([x, y]) => {
    const el = document.querySelector('[data-testid="fc-scene"]') as SVGElement;
    const t0 = performance.now();
    el.dispatchEvent(new MouseEvent('click', { clientX: x, clientY: y, bubbles: true }));
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    return performance.now() - t0;
  }, [box.x + box.width * 0.2, box.y + box.height * 0.5]);
  expect(ms).toBeLessThan(300);
});
