import { test, expect, type Page, type Locator } from '@playwright/test';
import { MAPS, makeGrid, contour, numGrad, contourAngle, measureAngle, NEAR_FLAT } from '../src/widgets/calculus/gradientFns';

const URL = '/math/calculus/the-gradient/';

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
const num = (s: string | null) => parseFloat((s ?? '').replace('−', '-'));

test('P1.C5 maths: gradients match nudging, contours are level sets, angle is 90 degrees', () => {
  for (const m of MAPS) {
    for (const [x, y] of [[m.x0, m.y0], [m.xr[0] * 0.5 + m.xr[1] * 0.5 + 0.3, m.yr[0] * 0.3 + m.yr[1] * 0.7]]) {
      const g = m.grad(x, y);
      const n = numGrad(m.f, x, y);
      expect(Math.abs(g[0] - n[0])).toBeLessThan(1e-5 * (1 + Math.abs(g[0])));
      expect(Math.abs(g[1] - n[1])).toBeLessThan(1e-5 * (1 + Math.abs(g[1])));
      const a = contourAngle(m.f, x, y, g[0], g[1], 0.06 * (m.xr[1] - m.xr[0]));
      expect(a, m.key).not.toBeNull();
      expect(a!, m.key).toBeGreaterThan(89);
    }
    const grid = makeGrid(m.f, m.xr, m.yr);
    for (const lv of m.levels) {
      const segs = contour(grid, lv);
      expect(segs.length, `${m.key} level ${lv}`).toBeGreaterThan(0);
      for (const s of segs) {
        for (const [px, py] of [[s[0], s[1]], [s[2], s[3]]]) expect(Math.abs(m.f(px, py) - lv)).toBeLessThan(0.05 * (1 + Math.abs(lv)));
      }
    }
  }
  expect(MAPS.find((m) => m.key === 'loss')!.grad(1, 0)).toEqual([-10, -4]);
  expect(MAPS.find((m) => m.key === 'stretched')!.grad(1, 1)).toEqual([2, 20]);
});

test('P1.C5 loads without errors and the lesson widgets are present', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL, { waitUntil: 'networkidle' });
  await ready(page.locator('.gm-widget'));
  await ready(page.locator('.sd-widget'));
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('P1.C5 contour map: defaults, presets and numbers', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.gm-widget');
  await ready(w);
  const t = (id: string) => w.getByTestId(id);
  await expect(t('gm-grad')).toHaveText('(−10, −4)');
  await expect(t('gm-f')).toHaveText('6');
  await expect(t('gm-norm')).toHaveText('10.77');
  await expect(t('gm-angle')).toHaveText('90°');
  const expected: Record<string, [string, string]> = {
    bowl: ['(3, 2)', '3.25'], stretched: ['(2, 20)', '11'], saddle: ['(2, −2)', '0'], plane: ['(1, −0.5)', '0.25'], loss: ['(−10, −4)', '6'],
  };
  for (const [k, [g, f]] of Object.entries(expected)) {
    await t(`gm-${k}`).click();
    await expect(t('gm-grad')).toHaveText(g);
    await expect(t('gm-f')).toHaveText(f);
    await expect(t('gm-angle')).toHaveText('90°');
    await expect(t('gm-arrow')).toBeVisible();
    expect(await t('gm-through').getAttribute('d')).toBeTruthy();
  }
});

test('P1.C5 contour map: arrow is perpendicular to the drawn contour (pixels), keyboard moves the point', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.gm-widget');
  await ready(w);
  await w.getByTestId('gm-stretched').click();
  // the arrow direction on screen: (2, -20) normalised; the contour tangent at (1,1) is (-10, 1) in data = (-10, -1) on screen
  const a = await w.getByTestId('gm-arrow').evaluate((el) => ({ x1: +el.getAttribute('x1')!, y1: +el.getAttribute('y1')!, x2: +el.getAttribute('x2')!, y2: +el.getAttribute('y2')! }));
  const dot = (a.x2 - a.x1) * -10 + (a.y2 - a.y1) * -1;
  expect(Math.abs(dot) / (Math.hypot(a.x2 - a.x1, a.y2 - a.y1) * Math.hypot(10, 1))).toBeLessThan(0.01);
  const h = w.getByTestId('gm-handle');
  await h.focus();
  await page.keyboard.press('ArrowRight');
  await expect(w.getByTestId('gm-point')).toHaveText('(1.05, 1)');
  await page.keyboard.press('Shift+ArrowDown');
  await expect(w.getByTestId('gm-point')).toHaveText('(1.05, 0.5)');
  await expect(w.getByTestId('gm-grad')).toHaveText('(2.1, 10)');
});

test('P1.C5 contour map: tap places the point, flat spot has no arrow, descent step matches P0.2', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.gm-widget');
  await ready(w);
  const t = (id: string) => w.getByTestId(id);
  // descent step on the loss with eta = 0.05
  await t('gm-showstep').check();
  await expect(t('gm-next')).toContainText('(1.5, 0.2)');
  await expect(t('gm-next')).toContainText('1.8067');
  await t('gm-step').click();
  await expect(t('gm-point')).toHaveText('(1.5, 0.2)');
  await expect(t('gm-status')).toContainText('went down');
  await t('gm-reset').click();
  await expect(t('gm-point')).toHaveText('(1, 0)');
  // too large a step: loss rises
  await w.locator('input[type=range]').first().fill('0.2');
  await t('gm-step').click();
  await expect(t('gm-point')).toHaveText('(3, 0.8)');
  await expect(t('gm-status')).toContainText('went up');
  // flat spot
  await t('gm-flat').click();
  await expect(t('gm-grad')).toHaveText('(0, 0)');
  await expect(t('gm-arrow')).toHaveCount(0);
  await expect(t('gm-status')).toContainText('exactly zero');
  await expect(t('gm-f')).toHaveText('0.5');
  // tap on the map moves the point
  const box = (await t('gm-tap').boundingBox())!;
  await t('gm-tap').click({ position: { x: box.width * 0.5, y: box.height * 0.5 } });
  await expect(t('gm-point')).toHaveText('(2, 0)');
  await expect(t('gm-grad')).toHaveText('(−0.667, 0)');
});

test('P1.C5 contour map: drag with the pointer, and options', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.gm-widget');
  await ready(w);
  const hb = (await w.getByTestId('gm-handle').boundingBox())!;
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x + hb.width / 2 + 60, hb.y + hb.height / 2 - 30, { steps: 5 });
  await page.mouse.up();
  const after = await w.getByTestId('gm-point').textContent();
  expect(after).not.toBe('(1, 0)');
  await w.getByTestId('gm-showneg').check();
  await expect(w.getByTestId('gm-neg')).toBeVisible();
  await w.getByTestId('gm-showfield').check();
  expect(await w.getByTestId('gm-field').locator('line').count()).toBeGreaterThan(20);
});

test('P1.C5 steepest-direction widget: slope = gradient . u, peak at the gradient', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.sd-widget');
  await ready(w);
  const t = (id: string) => w.getByTestId(id);
  await expect(t('sd-grad')).toHaveText('(−10, −4)');
  await expect(t('sd-norm')).toHaveText('10.77');
  await expect(t('sd-slope')).toHaveText('−10');
  await t('sd-up').click();
  expect(num(await t('sd-slope').textContent())).toBeGreaterThan(10.76);
  await expect(t('sd-status')).toContainText('lines up with the gradient');
  await t('sd-down').click();
  expect(num(await t('sd-slope').textContent())).toBeLessThan(-10.76);
  await t('sd-flat').click();
  expect(Math.abs(num(await t('sd-slope').textContent()))).toBeLessThan(0.1);
  await expect(t('sd-status')).toContainText('along the contour line');
  for (const k of ['stretched', 'saddle', 'loss']) {
    await t(`sd-${k}`).click();
    const s = num(await t('sd-slope').textContent());
    const m = num(await t('sd-measured').textContent());
    expect(Math.abs(s - m)).toBeLessThan(0.01);
  }
  await t('sd-stretched').click();
  await expect(t('sd-norm')).toHaveText('20.1');
  await w.locator('input[type=range]').fill('180');
  await expect(t('sd-slope')).toHaveText('−2');
});

test('P1.C5 page fits 360 px with every Go-deeper and tab open', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => ((d as HTMLDetailsElement).open = true)));
  for (const name of ['Intuition', 'Math', 'Code']) {
    await page.getByRole('tab', { name }).first().click().catch(() => {});
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(over).toBeLessThanOrEqual(0);
  }
});

test('P1.C5 angle readout is within 1 degree of 90 near every flat spot (and is a dash at the flat spot itself)', () => {
  let measured = 0;
  for (const m of MAPS) {
    const centre: [number, number][] = m.flat ? [m.flat] : [[m.x0, m.y0]];
    for (const [cx, cy] of centre) {
      for (const dist of [0.02, 0.05, 0.1, 0.2, 0.3, 0.5]) {
        for (let k = 0; k < 8; k++) {
          const x = cx + dist * Math.cos((k * Math.PI) / 4);
          const y = cy + dist * Math.sin((k * Math.PI) / 4);
          const g = m.grad(x, y);
          const a = measureAngle(m, x, y);
          if (Math.hypot(g[0], g[1]) < NEAR_FLAT * m.gref) { expect(a, `${m.key} ${x},${y}`).toBeNull(); continue; }
          expect(a, `${m.key} ${x},${y}`).not.toBeNull();
          expect(Math.abs(90 - a!), `${m.key} at ${x.toFixed(3)},${y.toFixed(3)}`).toBeLessThan(1);
          measured++;
        }
      }
    }
  }
  expect(measured).toBeGreaterThan(100);
  for (const m of MAPS) if (m.flat) expect(measureAngle(m, m.flat[0], m.flat[1]), m.key).toBeNull();
});

test('P1.C5 widget readout near flat spots: 90 degrees or a dash, never a wrong angle', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.gm-widget');
  await ready(w);
  for (const k of ['stretched', 'saddle', 'bowl', 'loss']) {
    await w.getByTestId(`gm-${k}`).click();
    for (const key of ['ArrowRight', 'ArrowUp']) {
      await w.getByTestId('gm-flat').click();
      await w.getByTestId('gm-handle').focus();
      await expect(w.getByTestId('gm-angle')).toHaveText('—');
      for (let i = 0; i < 8; i++) {
        await page.keyboard.press(key);
        const txt = (await w.getByTestId('gm-angle').textContent())!.trim();
        expect(['90°', '—'], `${k} ${key} step ${i + 1}: ${txt}`).toContain(txt);
      }
    }
  }
  // a point just off the minimum of the stretched bowl: (0.1, 0) has a long enough gradient to be measured
  await w.getByTestId('gm-stretched').click();
  await w.getByTestId('gm-flat').click();
  await w.getByTestId('gm-handle').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(w.getByTestId('gm-point')).toHaveText('(0.1, 0)');
  await expect(w.getByTestId('gm-angle')).toHaveText('90°');
});
