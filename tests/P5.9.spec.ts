import { test, expect, type Page, type Locator } from '@playwright/test';
import { ARCHS, layoutBlock, logFrac, fmtCount, fmtInt } from '../src/widgets/vision/archTourData';

const URL = '/vision/the-cnn-architecture-tour/';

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

test('P5.9 data: nine designs in year order, counts from torchvision 0.24.1, layout', () => {
  expect(ARCHS.map((a) => a.id)).toEqual(['lenet', 'alexnet', 'vgg', 'googlenet', 'resnet', 'densenet', 'mobilenet', 'efficientnet', 'convnext']);
  expect(ARCHS.map((a) => a.year)).toEqual([1998, 2012, 2014, 2014, 2015, 2016, 2017, 2019, 2022]);
  const p = Object.fromEntries(ARCHS.map((a) => [a.id, a.params]));
  expect(p).toEqual({ lenet: 61706, alexnet: 61100840, vgg: 138357544, googlenet: 6624904, resnet: 25557032, densenet: 7978856, mobilenet: 4231976, efficientnet: 5288548, convnext: 28589128 });
  // LeNet variant: 156 + 2416 + 48120 + 10164 + 850
  expect(156 + 2416 + 48120 + 10164 + 850).toBe(p.lenet);
  expect(fmtCount(p.vgg)).toBe('138.4M');
  expect(fmtCount(p.lenet)).toBe('61.7K');
  expect(fmtInt(p.alexnet)).toBe('61,100,840');
  // log scale is monotone and inside 0..1
  const fr = [61706, 4231976, 138357544].map(logFrac);
  expect(fr[0]).toBeGreaterThan(0);
  expect(fr[1]).toBeGreaterThan(fr[0]);
  expect(fr[2]).toBeGreaterThan(fr[1]);
  expect(fr[2]).toBeLessThan(1);
  // layouts: one box per cell, a skip path exactly where the design has one, every box inside the drawing
  for (const a of ARCHS) {
    const lay = layoutBlock(a.segs, a.skip);
    const cells = a.segs.reduce((n, s) => n + (s.kind === 'row' ? 1 : s.cols.reduce((m, c) => m + c.length, 0)), 0);
    expect(lay.boxes.length).toBe(cells);
    expect(!!lay.skipPath).toBe(!!a.skip);
    for (const b of lay.boxes) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.w).toBeLessThanOrEqual(lay.width);
      expect(b.y + b.h).toBeLessThanOrEqual(lay.height);
    }
    // boxes in one segment do not overlap
    for (let i = 0; i < lay.boxes.length; i++) for (let j = i + 1; j < lay.boxes.length; j++) {
      const A = lay.boxes[i], B = lay.boxes[j];
      const overlap = A.x < B.x + B.w && B.x < A.x + A.w && A.y < B.y + B.h && B.y < A.y + A.h;
      expect(overlap).toBe(false);
    }
  }
  // the facts the lesson states about the diagrams
  expect(layoutBlock(ARCHS[3].segs).boxes.filter((b) => b.label.startsWith('1×1')).length).toBe(4);
  expect(ARCHS[4].skip).toEqual({ from: 0, to: 4, label: 'identity' });
  expect(ARCHS[5].segs.length).toBe(4);
});

test('P5.9 widget: timeline, details, block diagram and compare view', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="tour-root"]');
  await ready(w);
  await expect(w).toHaveAttribute('data-arch', 'lenet');
  await expect(t(w, 'tour-title')).toContainText('LeNet-5, 1998');
  await expect(t(w, 'tour-params')).toContainText('61,706');
  await expect(t(w, 'tour-block')).toHaveAttribute('data-boxes', '8');
  // pick each design: title, year, parameters and the paper line change together
  for (const a of ARCHS) {
    await t(w, `tour-pick-${a.id}`).click();
    await expect(t(w, `tour-pick-${a.id}`)).toHaveAttribute('aria-pressed', 'true');
    await expect(w).toHaveAttribute('data-arch', a.id);
    await expect(w).toHaveAttribute('data-year', String(a.year));
    await expect(w).toHaveAttribute('data-params', String(a.params));
    await expect(t(w, 'tour-title')).toContainText(`${a.name}, ${a.year}`);
    await expect(t(w, 'tour-params')).toContainText(fmtInt(a.params));
    await expect(t(w, 'tour-paper')).toContainText(a.venue);
  }
  // ResNet block: five boxes and a shortcut arc
  await t(w, 'tour-pick-resnet').click();
  await expect(t(w, 'tour-block')).toHaveAttribute('data-boxes', '5');
  await expect(t(w, 'tour-block').locator('path.skip')).toHaveCount(1);
  await expect(t(w, 'tour-note')).toContainText('3, 4, 6, 3');
  // compare view: nine rows, selection kept, bars ordered by the log of the count
  await t(w, 'tour-view-compare').click();
  await expect(w).toHaveAttribute('data-view', 'compare');
  await expect(t(w, 'tour-bar-resnet')).toHaveAttribute('aria-pressed', 'true');
  const fracs: Record<string, number> = {};
  for (const a of ARCHS) fracs[a.id] = Number(await t(w, `tour-bar-${a.id}`).getAttribute('data-frac'));
  expect(fracs.vgg).toBeGreaterThan(fracs.alexnet);
  expect(fracs.alexnet).toBeGreaterThan(fracs.resnet);
  expect(fracs.lenet).toBeLessThan(fracs.mobilenet);
  expect(Math.max(...Object.values(fracs))).toBe(fracs.vgg);
  await t(w, 'tour-bar-vgg').click();
  await expect(w).toHaveAttribute('data-arch', 'vgg');
  await expect(t(w, 'tour-params')).toContainText('138,357,544');
  // back to the block view keeps the design
  await t(w, 'tour-view-block').click();
  await expect(t(w, 'tour-title')).toContainText('VGG-16, 2014');
  // previous and next wrap around
  await t(w, 'tour-pick-lenet').click();
  await t(w, 'tour-prev').click();
  await expect(w).toHaveAttribute('data-arch', 'convnext');
  await t(w, 'tour-next').click();
  await expect(w).toHaveAttribute('data-arch', 'lenet');
  expect(errors).toEqual([]);
});

test('P5.9 widget: keyboard on the timeline keeps focus on a button', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('[data-testid="tour-root"]');
  await ready(w);
  await t(w, 'tour-pick-lenet').focus();
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-arch', 'alexnet');
  await expect(t(w, 'tour-pick-alexnet')).toBeFocused();
  await page.keyboard.press('End');
  await expect(w).toHaveAttribute('data-arch', 'convnext');
  await expect(t(w, 'tour-pick-convnext')).toBeFocused();
  await page.keyboard.press('ArrowRight'); // stays on the last
  await expect(w).toHaveAttribute('data-arch', 'convnext');
  await page.keyboard.press('Home');
  await expect(t(w, 'tour-pick-lenet')).toBeFocused();
  // buttons keep focus after a press
  await t(w, 'tour-next').focus();
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-arch', 'alexnet');
  await expect(t(w, 'tour-next')).toBeFocused();
});

test('P5.9 widget: no overflow at the page width, in both views', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('[data-testid="tour-root"]');
  await ready(w);
  const vw = page.viewportSize()!.width;
  for (const view of ['block', 'compare']) {
    await t(w, `tour-view-${view}`).click();
    for (const id of ['googlenet', 'efficientnet', 'convnext', 'mobilenet']) {
      await t(w, `tour-pick-${id}`).click();
      const box = await w.boundingBox();
      expect(box!.x + box!.width).toBeLessThanOrEqual(vw + 1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    }
  }
  // the tap targets of the timeline and compare rows are at least 44 px high
  await t(w, 'tour-view-compare').click();
  for (const id of ['lenet', 'vgg', 'convnext']) {
    const b = await t(w, `tour-bar-${id}`).boundingBox();
    expect(b!.height).toBeGreaterThanOrEqual(43);
  }
  await t(w, 'tour-view-block').click();
  const tb = await t(w, 'tour-pick-lenet').boundingBox();
  expect(tb!.height).toBeGreaterThanOrEqual(43);
});

test('P5.9 page: lesson loads, the two Python cells print the lesson numbers', async ({ page }) => {
  test.setTimeout(400_000);
  const errors = watchErrors(page);
  await page.goto(URL);
  await expect(page.locator('h1')).toContainText('The CNN architecture tour');
  const runners = page.locator('.runner');
  for (const [n, expected] of [[0, ['374784', '144896', '69632', '(81% more)']], [1, ['411045888', '2049000', 'a*b^2*g^2 = 1.92', '512 -> 1024']]] as [number, string[]][]) {
    const r = runners.nth(n);
    await ready(r);
    await r.getByRole('button', { name: /Run/ }).click();
    await expect(r.getByRole('button', { name: /Run/ })).toBeEnabled({ timeout: 150_000 });
    for (const text of expected) await expect(r.locator('.runner-out')).toContainText(text);
  }
  expect(errors).toEqual([]);
});
