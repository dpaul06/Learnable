import { test, expect, type Page, type Locator } from '@playwright/test';
import { DETECTORS, FINAL_BOXES, anchorBoxes } from '../src/widgets/vision/detectorsPipelineData';

const URL = '/vision/detection-architectures/';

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

test('P5.12 data: six detectors in year order, stage counts and facts used by the lesson', () => {
  expect(DETECTORS.map((d) => d.id)).toEqual(['rcnn', 'fast', 'faster', 'yolo', 'ssd', 'detr']);
  expect(DETECTORS.map((d) => d.year)).toEqual([2014, 2015, 2015, 2016, 2016, 2020]);
  expect(DETECTORS.map((d) => d.stages.length)).toEqual([6, 6, 7, 5, 5, 7]);
  for (const d of DETECTORS) {
    expect(d.stages[0].overlay).toBe('none');
    expect(d.stages[d.stages.length - 1].overlay).toBe('final');
  }
  const yolo = DETECTORS.find((d) => d.id === 'yolo')!;
  expect(yolo.stages.map((s) => s.shape)).toContain('(7, 7, 30)');
  expect(7 * 7 * (2 * 5 + 20)).toBe(1470);
  expect(38 * 38 * 4 + 19 * 19 * 6 + 10 * 10 * 6 + 5 * 5 * 6 + 3 * 3 * 4 + 1 * 1 * 4).toBe(8732);
  expect(anchorBoxes(100, 100)).toHaveLength(9);
  expect(FINAL_BOXES).toHaveLength(2);
});

test('P5.12 focal loss table and Hungarian example numbers', () => {
  const ce = (p: number) => -Math.log(p);
  const fl = (p: number) => (1 - p) ** 2 * ce(p);
  expect(ce(0.9) / fl(0.9)).toBeCloseTo(100, 6);
  expect(fl(0.5)).toBeCloseTo(0.1733, 3);
  expect(fl(0.1)).toBeCloseTo(1.865, 3);
  const cost = [[-0.7, 3.8], [-0.2, 3.3], [3.95, -0.5]];
  let best = Infinity;
  let arg = [0, 0];
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (a !== b && cost[a][0] + cost[b][1] < best) { best = cost[a][0] + cost[b][1]; arg = [a, b]; }
  expect(best).toBeCloseTo(-1.2, 9);
  expect(arg).toEqual([0, 2]);
});

test('P5.12 widget: pick, step, keyboard, all-six view', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="dp-root"]');
  await ready(w);
  await expect(w).toHaveAttribute('data-detector', 'rcnn');
  await expect(t(w, 'dp-title')).toContainText('R-CNN, 2014');
  for (const d of DETECTORS) {
    await t(w, `dp-pick-${d.id}`).click();
    await expect(w).toHaveAttribute('data-detector', d.id);
    await expect(w).toHaveAttribute('data-stage', '0');
    await expect(t(w, `dp-pick-${d.id}`)).toHaveAttribute('aria-pressed', 'true');
    for (let i = 1; i < d.stages.length; i++) {
      await t(w, 'dp-next').click();
      await expect(w).toHaveAttribute('data-stage', String(i));
      await expect(t(w, 'dp-text')).toContainText(d.stages[i].label);
      await expect(w).toHaveAttribute('data-overlay', d.stages[i].overlay);
    }
    await expect(t(w, 'dp-next')).toHaveAttribute('aria-disabled', 'true');
    await expect(t(w, 'dp-prev')).toHaveAttribute('aria-disabled', 'false');
  }
  await t(w, 'dp-pick-yolo').click();
  await t(w, 'dp-stage-2').focus();
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-stage', '2');
  await expect(w).toHaveAttribute('data-overlay', 'yolo');
  await expect(t(w, 'dp-stage-2')).toBeFocused();
  await t(w, 'dp-next').focus();
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-stage', '3');
  await t(w, 'dp-view-all').click();
  await expect(t(w, 'dp-all')).toBeVisible();
  await expect(w.locator('.lane')).toHaveCount(6);
  await t(w, 'dp-view-step').click();
  await expect(t(w, 'dp-scene')).toBeVisible();
  expect(errors).toEqual([]);
});

test('P5.12 widget at 360 px: no horizontal overflow, dark mode', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(URL);
  const w = page.locator('[data-testid="dp-root"]');
  await ready(w);
  for (const id of ['detr', 'faster']) {
    await t(w, `dp-pick-${id}`).click();
    const over = await w.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
  }
  await t(w, 'dp-view-all').click();
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});
