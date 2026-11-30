import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/math/calculus/directional-derivatives/';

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

async function open(page: Page) {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.ds-widget');
  await ready(w);
  return w;
}
const setAngle = async (w: Locator, d: number) => w.getByLabel(/^Direction/).first().fill(String(d));
const val = async (w: Locator, id: string) => num(await w.getByTestId(id).textContent());

test('P1.C6 loads without errors, fits the screen, no raw math', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  const text = await page.locator('main').innerText();
  expect(text).not.toMatch(/\$[^$\n]{1,40}\$/);
  expect(errors).toEqual([]);
});

test('P1.C6 loss preset: defaults and the numbers of the lesson', async ({ page }) => {
  const w = await open(page);
  await expect(w.getByTestId('ds-grad')).toHaveText('(−10, −4)');
  await expect(w.getByTestId('ds-v')).toHaveText('(0.6, 0.8)');
  expect(await val(w, 'ds-formula')).toBeCloseTo(-9.2, 3);
  expect(await val(w, 'ds-measured')).toBeCloseTo(-9.2, 3);
  expect(await val(w, 'ds-secant-val')).toBeCloseTo(-7.08, 2);   // h = 0.5
  await expect(w.getByTestId('ds-secant-status')).toContainText('above');
  // the secant approaches the tangent as h shrinks (the last position is h = 0.001)
  await w.getByLabel(/^Step h/).fill('5');
  expect(await val(w, 'ds-secant-val')).toBeCloseTo(-9.196, 2);
  await w.getByLabel(/^Step h/).fill('0');
  expect(await val(w, 'ds-secant-val')).toBeCloseTo(-4.96, 2);
  // first axis, second axis, along the gradient and the contour line
  await w.getByTestId('ds-axis1').click();
  expect(await val(w, 'ds-measured')).toBeCloseTo(-10, 2);
  await w.getByTestId('ds-axis2').click();
  expect(await val(w, 'ds-measured')).toBeCloseTo(-4, 2);
  await w.getByTestId('ds-down').click();
  expect(await val(w, 'ds-measured')).toBeCloseTo(-10.77, 2);
  await expect(w.getByTestId('ds-status')).toContainText('steepest downhill');
  await w.getByTestId('ds-up').click();
  expect(await val(w, 'ds-measured')).toBeCloseTo(10.77, 2);
  await expect(w.getByTestId('ds-status')).toContainText('steepest uphill');
  await w.getByTestId('ds-flat').click();
  expect(await val(w, 'ds-measured')).toBeCloseTo(0, 2);
  await expect(w.getByTestId('ds-status')).toContainText('contour line');
});

test('P1.C6 formula equals the slope measured on the slice for the three differentiable presets', async ({ page }) => {
  const w = await open(page);
  for (const k of ['loss', 'stretched', 'saddle']) {
    await w.getByTestId('ds-' + k).click();
    for (const d of [0, 17, 90, 133, 200, 271, 359]) {
      await setAngle(w, d);
      const a = await val(w, 'ds-formula');
      const b = await val(w, 'ds-measured');
      expect(Math.abs(a - b), `${k} at ${d}`).toBeLessThan(0.002 * (1 + Math.abs(b)) + 0.002);
    }
  }
});

test('P1.C6 stretched bowl and saddle', async ({ page }) => {
  const w = await open(page);
  await w.getByTestId('ds-stretched').click();
  await expect(w.getByTestId('ds-grad')).toHaveText('(2, 20)');
  expect(await val(w, 'ds-formula')).toBeCloseTo(-2, 3);          // straight left: P1.F3's slope 2
  await w.getByTestId('ds-down').click();
  expect(await val(w, 'ds-measured')).toBeCloseTo(-20.1, 1);
  await w.getByTestId('ds-flat').click();
  expect(await val(w, 'ds-measured')).toBeCloseTo(0, 2);
  await w.getByTestId('ds-saddle').click();
  await w.getByTestId('ds-flat').click();
  expect(await val(w, 'ds-measured')).toBeCloseTo(0, 3);
  // on the saddle the contour through (1, 1) is a straight line, so the slice is flat: tangent and curve coincide
  const ys = await w.getByTestId('ds-curve').getAttribute('points');
  const vals = ys!.trim().split(' ').map((p) => parseFloat(p.split(',')[1]));
  expect(Math.max(...vals) - Math.min(...vals)).toBeLessThan(1);
});

test('P1.C6 non-unit vectors: the slope scales, the slope per unit distance does not', async ({ page }) => {
  const w = await open(page);
  await expect(w.getByTestId('ds-perdist')).toHaveCount(0);
  await w.getByTestId('ds-usev').check();
  await w.getByLabel('Length of v').fill('2');
  await expect(w.getByTestId('ds-vlen')).toHaveText('2');
  expect(await val(w, 'ds-measured')).toBeCloseTo(-18.4, 2);
  expect(await val(w, 'ds-perdist-val')).toBeCloseTo(-9.2, 2);
  await expect(w.getByTestId('ds-scale-status')).toContainText('longer');
  await w.getByLabel('Length of v').fill('0.5');
  expect(await val(w, 'ds-measured')).toBeCloseTo(-4.6, 2);
  await expect(w.getByTestId('ds-scale-status')).toContainText('shorter');
  await w.getByLabel('Length of v').fill('1');
  await expect(w.getByTestId('ds-scale-status')).toHaveCount(0);
  await w.getByTestId('ds-usev').uncheck();
  await expect(w.getByTestId('ds-perdist')).toHaveCount(0);
  expect(await val(w, 'ds-measured')).toBeCloseTo(-9.2, 2);
});

test('P1.C6 the last preset: the formula fails off the axes, and the gradient buttons are disabled', async ({ page }) => {
  const w = await open(page);
  await w.getByTestId('ds-cusp').click();
  await expect(w.getByTestId('ds-grad')).toHaveText('(0, 0)');
  expect(await val(w, 'ds-formula')).toBe(0);
  expect(await val(w, 'ds-measured')).toBeCloseTo(0.45, 3);       // u1^2 / u2 for (0.6, 0.8)
  await expect(w.getByTestId('ds-status')).toContainText('disagree');
  for (const id of ['ds-up', 'ds-down', 'ds-flat']) await expect(w.getByTestId(id)).toBeDisabled();
  await setAngle(w, 45);
  expect(await val(w, 'ds-measured')).toBeCloseTo(0.707, 2);
  await w.getByTestId('ds-axis1').click();
  expect(await val(w, 'ds-measured')).toBeCloseTo(0, 3);
  await expect(w.getByTestId('ds-status')).toContainText('agrees');
  await w.getByTestId('ds-axis2').click();
  expect(await val(w, 'ds-measured')).toBeCloseTo(0, 3);
  await expect(w.getByTestId('ds-status')).toContainText('agrees');
  // switching back re-enables the buttons
  await w.getByTestId('ds-loss').click();
  for (const id of ['ds-up', 'ds-down', 'ds-flat']) await expect(w.getByTestId(id)).toBeEnabled();
});

test('P1.C6 the direction handle moves by keyboard and by dragging', async ({ page }) => {
  const w = await open(page);
  const h = w.getByTestId('ds-handle');
  const before = await val(w, 'ds-measured');
  await h.focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
  const after = await val(w, 'ds-measured');
  expect(after).not.toBeCloseTo(before, 1);
  await page.keyboard.press('Shift+ArrowLeft');
  expect(await val(w, 'ds-measured')).not.toBeCloseTo(after, 1);
  // drag the tip to the right of the point: the angle becomes about 0
  const map = w.getByTestId('ds-map');
  const bm = (await map.boundingBox())!;
  const tip = (await h.boundingBox())!;
  await page.mouse.move(tip.x + tip.width / 2, tip.y + tip.height / 2);
  await page.mouse.down();
  await page.mouse.move(bm.x + bm.width * 0.8, tip.y + tip.height / 2 + 1000 * 0 + (bm.y + bm.height * 0.45 - (tip.y + tip.height / 2)), { steps: 5 });
  await page.mouse.up();
  const m = await val(w, 'ds-measured');
  expect(m).toBeLessThan(-3);   // pointing right of the point: negative slope of the loss, close to the first axis value
});

test('P1.C6 labels stay inside the map and do not overlap, at every preset and several angles', async ({ page }) => {
  const w = await open(page);
  for (const k of ['loss', 'stretched', 'saddle', 'cusp']) {
    await w.getByTestId('ds-' + k).click();
    for (const withV of [false, true]) {
      const box = w.getByTestId('ds-usev');
      if (withV) await box.check(); else await box.uncheck();
      for (const d of [0, 45, 90, 135, 180, 225, 270, 315]) {
        await setAngle(w, d);
        const frame = (await w.locator('svg .frame').boundingBox())!;
        const rects: { id: string; x: number; y: number; w: number; h: number }[] = [];
        for (const id of ['v', 'grad', 'p']) {
          const l = w.getByTestId('ds-label-' + id);
          if (await l.count()) { const b = (await l.boundingBox())!; rects.push({ id, x: b.x, y: b.y, w: b.width, h: b.height }); }
        }
        for (const r of rects) {
          expect(r.x, `${k} ${d} ${r.id}`).toBeGreaterThanOrEqual(frame.x - 1);
          expect(r.y, `${k} ${d} ${r.id}`).toBeGreaterThanOrEqual(frame.y - 1);
          expect(r.x + r.w, `${k} ${d} ${r.id}`).toBeLessThanOrEqual(frame.x + frame.width + 1);
          expect(r.y + r.h, `${k} ${d} ${r.id}`).toBeLessThanOrEqual(frame.y + frame.height + 1);
        }
        for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
          const a = rects[i], b = rects[j];
          const overlap = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
          expect(overlap, `${k} ${d} ${a.id}/${b.id}`).toBe(false);
        }
      }
    }
    await w.getByTestId('ds-usev').uncheck();
  }
});

test('P1.C6 works in Lite Mode and nothing is wider than the screen, with every box and tab open', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const errors = watchErrors(page);
  const w = await open(page);
  await w.getByTestId('ds-cusp').click();
  expect(await val(w, 'ds-measured')).toBeCloseTo(0.45, 3);
  // open every Go-deeper box and every depth tab
  for (const d of await page.locator('details').all()) await d.evaluate((el) => ((el as HTMLDetailsElement).open = true));
  const tabs = page.getByRole('tab');
  for (let i = 0; i < (await tabs.count()); i++) {
    await tabs.nth(i).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});
