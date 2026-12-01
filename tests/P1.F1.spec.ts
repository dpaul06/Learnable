import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/math/optimization/what-is-optimization/';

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
  const w = page.locator('.ll-widget');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (l: Locator) => parseFloat((await l.innerText()).replace('−', '-'));

test('P1.F1: the page loads and the widget has no errors', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(t(w, 'll-svg3')).toBeVisible();
  expect(await t(w, 'll-quads').locator('polygon').count()).toBe(324);
  expect(errors).toEqual([]);
});

test('P1.F1: P0.2 landscape, lowest point 0.5 at (2.5, -1), start height 6', async ({ page }) => {
  const w = await open(page);
  expect(await num(t(w, 'll-height'))).toBe(6);
  await t(w, 'll-go-low').click();
  await expect(t(w, 'll-point')).toHaveText('(2.5, −1)');
  expect(await num(t(w, 'll-height'))).toBe(0.5);
  await expect(t(w, 'll-status')).toContainText('lowest point of this landscape');
  expect(await num(t(w, 'll-low'))).toBe(0.5);
});

test('P1.F1: two valleys: local minimum, global minimum and the pass', async ({ page }) => {
  const w = await open(page);
  await t(w, 'll-twomin').click();
  await t(w, 'll-go-flat-0').click();
  await expect(t(w, 'll-status')).toContainText('A local minimum');
  expect(await num(t(w, 'll-height'))).toBeCloseTo(0.294, 3);
  expect(await num(t(w, 'll-grad'))).toBe(0);
  await t(w, 'll-go-low').click();
  await expect(t(w, 'll-status')).toContainText('global minimum');
  expect(await num(t(w, 'll-height'))).toBeCloseTo(-0.305, 3);
  await t(w, 'll-go-flat-1').click();
  await expect(t(w, 'll-status')).toContainText('saddle');
  expect(await num(t(w, 'll-height'))).toBeCloseTo(1.011, 3);
});

test('P1.F1: stretched bowl, saddle and product landscapes give the right statuses', async ({ page }) => {
  const w = await open(page);
  await t(w, 'll-stretched').click();
  await t(w, 'll-go-low').click();
  await expect(t(w, 'll-point')).toHaveText('(0, 0)');
  expect(await num(t(w, 'll-height'))).toBe(0);
  await t(w, 'll-saddle').click();
  await t(w, 'll-go-flat-0').click();
  await expect(t(w, 'll-status')).toContainText('not a minimum');
  await t(w, 'll-go-low').click();
  await expect(t(w, 'll-status')).toContainText('no true lowest point');
  await t(w, 'll-product').click();
  await t(w, 'll-go-low').click(); // (2, 1) on the valley floor
  await expect(t(w, 'll-status')).toContainText('not unique');
  expect(await num(t(w, 'll-height'))).toBe(0);
  await t(w, 'll-go-flat-0').click();
  expect(await num(t(w, 'll-height'))).toBe(4);
  await expect(t(w, 'll-status')).toContainText('saddle');
  expect(await t(w, 'll-lowcurve').count()).toBe(2);
});

test('P1.F1: the surface turns by keyboard, slider and drag', async ({ page }) => {
  const w = await open(page);
  const turn = w.locator('input[type=range]').nth(0);
  const before = Number(await turn.inputValue());
  await t(w, 'll-surface').focus();
  await page.keyboard.press('ArrowRight');
  expect(Number(await turn.inputValue())).toBe(before + 8);
  const tilt = w.locator('input[type=range]').nth(1);
  const tilt0 = Number(await tilt.inputValue());
  await page.keyboard.press('ArrowUp');
  expect(Number(await tilt.inputValue())).toBe(tilt0 + 5);
  for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowUp');
  expect(Number(await tilt.inputValue())).toBe(85);
  // drag with the mouse
  const first = await t(w, 'll-quads').locator('polygon').first().getAttribute('points');
  const box = (await t(w, 'll-surface').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2, { steps: 6 });
  await page.mouse.up();
  expect(await t(w, 'll-quads').locator('polygon').first().getAttribute('points')).not.toBe(first);
  expect(Number(await turn.inputValue())).not.toBe(before + 8);
});

test('P1.F1: contour map with a point you can tap, drag-by-keyboard and read', async ({ page }) => {
  const w = await open(page);
  await t(w, 'll-view-map').click();
  await expect(t(w, 'll-svg2')).toBeVisible();
  expect(((await t(w, 'll-levels').getAttribute('d')) ?? '').length).toBeGreaterThan(100);
  await t(w, 'll-handle').focus();
  const h0 = await num(t(w, 'll-height'));
  await page.keyboard.press('ArrowRight');
  await expect(t(w, 'll-point')).toHaveText('(1.04, 0)');
  expect(await num(t(w, 'll-height'))).not.toBe(h0);
  // tap near the lowest point
  const svg = (await t(w, 'll-svg2').boundingBox())!;
  const tap = (await t(w, 'll-tap').boundingBox())!;
  await page.mouse.click(tap.x + tap.width * (2.5 / 4), tap.y + tap.height * 0.75);
  const pt = await t(w, 'll-point').innerText();
  const [tx, ty] = pt.replace(/[()]/g, '').replace(/−/g, '-').split(',').map(Number);
  expect(Math.abs(tx - 2.5), pt).toBeLessThan(0.2);
  expect(Math.abs(ty + 1), pt).toBeLessThan(0.2);
  expect(svg.width).toBeGreaterThan(200);
  await expect(t(w, 'll-lowmark2')).toBeVisible();
});

test('P1.F1: labels stay inside the picture and never overlap, in both views and every landscape', async ({ page }) => {
  const w = await open(page);
  for (const k of ['p02', 'stretched', 'twomin', 'saddle', 'product']) {
    await t(w, `ll-${k}`).click();
    for (const v of ['3d', 'map']) {
      await t(w, `ll-view-${v}`).click();
      const rects = await w.locator(v === '3d' ? '[data-testid="ll-svg3"] text.lbl' : '[data-testid="ll-svg2"] text.lbl').evaluateAll((els) =>
        els.map((e) => {
          const b = (e as SVGGraphicsElement).getBBox();
          const svg = (e as SVGGraphicsElement).ownerSVGElement!.viewBox.baseVal;
          return { l: b.x, r: b.x + b.width, t: b.y, b: b.y + b.height, W: svg.width, H: svg.height, text: e.textContent };
        }),
      );
      expect(rects.length).toBeGreaterThan(0);
      for (const r of rects) {
        expect(r.l, `${k} ${v} ${r.text}`).toBeGreaterThanOrEqual(0);
        expect(r.t, `${k} ${v} ${r.text}`).toBeGreaterThanOrEqual(0);
        expect(r.r, `${k} ${v} ${r.text}`).toBeLessThanOrEqual(r.W + 0.5);
        expect(r.b, `${k} ${v} ${r.text}`).toBeLessThanOrEqual(r.H + 0.5);
      }
      for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
        const a = rects[i], b = rects[j];
        const overlap = a.l < b.r - 1 && a.r > b.l + 1 && a.t < b.b - 1 && a.b > b.t + 1;
        expect(overlap, `${k} ${v}: "${a.text}" overlaps "${b.text}"`).toBe(false);
      }
    }
    await t(w, 'll-view-3d').click();
  }
});

test('P1.F1: the widget fits the screen, also at a turned and tilted view', async ({ page }) => {
  const w = await open(page);
  await t(w, 'll-surface').focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowLeft');
  const vp = page.viewportSize()!.width;
  const box = (await w.boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(vp + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp);
});

test('P1.F1: Auto-turn turns the view, stops on touch of a control, and is gone in Lite Mode', async ({ page, browser }) => {
  const w = await open(page);
  const turn = w.locator('input[type=range]').nth(0);
  const v0 = Number(await turn.inputValue());
  await t(w, 'll-auto').click();
  await expect.poll(async () => Number(await turn.inputValue()), { timeout: 5000 }).not.toBe(v0);
  await t(w, 'll-auto').click();
  const v1 = Number(await turn.inputValue());
  await page.waitForTimeout(400);
  expect(Number(await turn.inputValue())).toBe(v1);

  const ctx = await browser.newContext({ viewport: page.viewportSize()!, hasTouch: true });
  await ctx.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const p2 = await ctx.newPage();
  await p2.goto(URL);
  const w2 = p2.locator('.ll-widget');
  await ready(w2);
  await expect(w2).toHaveAttribute('data-lite', 'true');
  await expect(t(w2, 'll-auto')).toHaveCount(0);
  await expect(w2.locator('.widget-hint')).toContainText('Lite Mode');
  await t(w2, 'll-surface').focus();
  await p2.keyboard.press('ArrowRight'); // still turns on request
  await ctx.close();
});
