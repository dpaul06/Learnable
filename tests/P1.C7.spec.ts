import { test, expect, type Page, type Locator } from '@playwright/test';
import { MAPS, numJac, det2, measure } from '../src/widgets/calculus/jacobianFns';

const URL = '/math/calculus/vector-functions-and-the-jacobian/';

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
const map = (k: string) => MAPS.find((m) => m.key === k)!;

test('P1.C7 maths: analytic Jacobians equal central differences, determinants and gaps behave', () => {
  for (const m of MAPS) {
    for (let i = 0; i < 60; i++) {
      const a = m.lo[0] + ((i * 0.6180339887) % 1) * (m.xr[1] - m.lo[0]);
      const b = m.lo[1] + ((i * 0.7548776662) % 1) * (m.yr[1] - m.lo[1]);
      const A = m.jac(a, b), B = numJac(m.f, a, b);
      for (let k = 0; k < 4; k++) expect(Math.abs(A[k] - B[k]), `${m.key} entry ${k}`).toBeLessThan(1e-7);
    }
    // the quadratic law: halving h divides the gap by about 4 (not for the linear map, whose gap is 0)
    const p = { x: m.p0[0], y: m.p0[1] };
    const g1 = measure(m, p, 0.08).gap, g2 = measure(m, p, 0.04).gap;
    if (m.linear) expect(g1).toBeLessThan(1e-12);
    else expect(g1 / g2, m.key).toBeGreaterThan(3.7), expect(g1 / g2, m.key).toBeLessThan(4.3);
  }
  // polar: det = r, area ratio = r + h/2, columns at (2, pi/6)
  const polar = map('polar');
  const J = polar.jac(2, Math.PI / 6);
  expect(J[0]).toBeCloseTo(0.866025, 5); expect(J[1]).toBeCloseTo(-1, 6); expect(J[2]).toBeCloseTo(0.5, 6); expect(J[3]).toBeCloseTo(1.732051, 5);
  expect(det2(J)).toBeCloseTo(2, 9);
  for (const h of [0.3, 0.15, 0.075]) expect(measure(polar, { x: 2, y: Math.PI / 6 }, h).areaRatio).toBeCloseTo(2 + h / 2, 3);
  const m3 = [0.3, 0.15, 0.075].map((h) => measure(polar, { x: 2, y: Math.PI / 6 }, h).gap);
  expect(m3[0]).toBeCloseTo(0.13002, 4); expect(m3[1]).toBeCloseTo(0.03219, 4); expect(m3[2]).toBeCloseTo(0.008003, 5);
  // swirl keeps area everywhere
  for (let i = 0; i < 100; i++) expect(Math.abs(det2(map('swirl').jac(-2 + ((i * 0.618) % 1) * 4, -2 + ((i * 0.755) % 1) * 4)) - 1)).toBeLessThan(1e-12);
  // the numbers quoted in the lesson
  expect(det2(map('wobble').jac(0.3, 0.3))).toBeCloseTo(0.7718, 3);
  expect(det2(map('wobble').jac(1.5, 1.5))).toBeCloseTo(0.9987, 3);
  const L = map('layer');
  expect(det2(L.jac(0.5, 0.5))).toBeCloseTo(0.231023, 5);
  expect(det2(L.jac(1.5, 1))).toBeGreaterThan(0.024);
  expect(det2(L.jac(1.5, 1))).toBeLessThan(0.025);
  expect(det2(map('linear').jac(0, 0))).toBe(5);
});

test('P1.C7 loads without errors and the widget is present', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL, { waitUntil: 'networkidle' });
  await ready(page.locator('.ts-widget'));
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('P1.C7 tiny square: defaults of every preset', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.ts-widget');
  await ready(w);
  const t = (id: string) => w.getByTestId(id);
  // polar
  await expect(t('ts-point')).toHaveText('(2, 0.524)');
  await expect(t('ts-fp')).toHaveText('(1.732, 1)');
  await expect(t('ts-j11')).toHaveText('0.866');
  await expect(t('ts-j12')).toHaveText('−1');
  await expect(t('ts-j21')).toHaveText('0.5');
  await expect(t('ts-j22')).toHaveText('1.732');
  await expect(t('ts-det')).toContainText('= 2');
  await expect(t('ts-area')).toContainText('2.15');
  await expect(t('ts-gap')).toContainText('0.13');
  await expect(t('ts-status')).toHaveAttribute('data-state', 'big');
  // every preset: the key shapes are drawn with real extent, readouts are numbers
  const expected: Record<string, { det: number; state: string }> = {
    polar: { det: 2, state: 'big' }, swirl: { det: 1, state: 'big' }, wobble: { det: 0.772, state: 'big' }, layer: { det: 0.231, state: 'big' }, linear: { det: 5, state: 'linear' },
  };
  for (const [k, e] of Object.entries(expected)) {
    await t(`ts-${k}`).click();
    await expect(t('ts-status')).toHaveAttribute('data-state', e.state);
    const detText = (await t('ts-det').locator('b').textContent()) ?? '';
    expect(num(detText)).toBeCloseTo(e.det, 2);
    for (const id of ['ts-true', 'ts-par']) {
      const bb = await t(id).boundingBox();
      expect(bb!.width, `${k} ${id} width`).toBeGreaterThan(40);
      expect(bb!.height, `${k} ${id} height`).toBeGreaterThan(40);
    }
    // the left square is visible too
    const sq = await t('ts-square').boundingBox();
    expect(sq!.width, `${k} square`).toBeGreaterThan(12);
  }
});

test('P1.C7 tiny square: halving the size shrinks the gap about four times, and the status follows', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.ts-widget');
  await ready(w);
  const t = (id: string) => w.getByTestId(id);
  const gap = async () => num(await t('ts-gap').locator('b').first().textContent());
  const g0 = await gap();
  await t('ts-halve').click();
  const g1 = await gap();
  await t('ts-halve').click();
  const g2 = await gap();
  expect(g0).toBeCloseTo(0.13, 2); expect(g1).toBeCloseTo(0.0322, 3); expect(g2).toBeCloseTo(0.008, 3);
  expect(g0 / g1).toBeGreaterThan(3.7); expect(g1 / g2).toBeGreaterThan(3.7);
  await expect(t('ts-area')).toContainText('2.037');
  await expect(t('ts-status')).toHaveAttribute('data-state', 'ok');
  await expect(t('ts-status')).toContainText('hugs');
  // the linear map: gap 0 at every size, area ratio 5
  await t('ts-linear').click();
  await expect(t('ts-gap')).toContainText('= 0;');
  await expect(t('ts-area')).toContainText('5');
  await t('ts-halve').click();
  await expect(t('ts-status')).toHaveAttribute('data-state', 'linear');
  await expect(t('ts-j11')).toHaveText('2');
  // reset restores the preset
  await t('ts-polar').click();
  await t('ts-halve').click();
  await t('ts-reset').click();
  await expect(t('ts-status')).toHaveAttribute('data-state', 'big');
  await expect(t('ts-gap')).toContainText('0.13');
});

test('P1.C7 tiny square: keyboard and pointer move the point; r = 0 is singular; toggles', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.ts-widget');
  await ready(w);
  const t = (id: string) => w.getByTestId(id);
  const h = t('ts-handle');
  await h.focus();
  await page.keyboard.press('ArrowRight');
  await expect(t('ts-point')).toHaveText('(2.1, 0.524)');
  await expect(t('ts-det')).toContainText('= 2.1');
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('Shift+ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(t('ts-point')).toHaveText('(0, 0.524)');
  await expect(t('ts-status')).toHaveAttribute('data-state', 'singular');
  await expect(t('ts-det')).toContainText('= 0');
  // pointer drag
  await t('ts-reset').click();
  await h.scrollIntoViewIfNeeded();
  const bb = (await h.boundingBox())!;
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await page.mouse.down();
  await page.mouse.move(bb.x + bb.width / 2 + 60, bb.y + bb.height / 2 - 30, { steps: 5 });
  await page.mouse.up();
  const px = num((await t('ts-point').textContent())!.replace(/[()]/g, '').split(',')[0]);
  expect(px).toBeGreaterThan(2.3);
  // toggles
  await t('ts-showpar').uncheck();
  await expect(t('ts-par')).toHaveCount(0);
  await expect(t('ts-label-col1')).toHaveCount(0);
  await t('ts-showpar').check();
  await t('ts-showinner').uncheck();
  await expect(t('ts-inner')).toHaveCount(0);
});

test('P1.C7 tiny square: labels stay inside the plots and do not overlap', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.ts-widget');
  await ready(w);
  const t = (id: string) => w.getByTestId(id);
  for (const k of ['polar', 'swirl', 'wobble', 'layer', 'linear']) {
    await t(`ts-${k}`).click();
    for (const step of [0, 1, 2]) {
      if (step) await t('ts-halve').click();
      const svgs = await w.locator('svg[role="img"]').all();
      const boxes: { id: string; x: number; y: number; w: number; h: number }[] = [];
      for (const id of ['ts-label-p', 'ts-label-col1', 'ts-label-col2', 'ts-label-fp']) {
        const el = t(id);
        if (!(await el.count())) continue;
        const b = (await el.boundingBox())!;
        boxes.push({ id, x: b.x, y: b.y, w: b.width, h: b.height });
        const host = id === 'ts-label-p' ? svgs[0] : svgs[1];
        const sb = (await host.boundingBox())!;
        expect(b.x, `${k} ${id} left`).toBeGreaterThanOrEqual(sb.x - 1);
        expect(b.x + b.width, `${k} ${id} right`).toBeLessThanOrEqual(sb.x + sb.width + 1);
        expect(b.y, `${k} ${id} top`).toBeGreaterThanOrEqual(sb.y - 1);
        expect(b.y + b.height, `${k} ${id} bottom`).toBeLessThanOrEqual(sb.y + sb.height + 1);
      }
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], c = boxes[j];
        const overlap = a.x < c.x + c.w && a.x + a.w > c.x && a.y < c.y + c.h && a.y + a.h > c.y;
        expect(overlap, `${k} ${a.id} vs ${c.id}`).toBe(false);
      }
    }
  }
});

test('P1.C7 widget fits at the page width inside the lesson, Lite Mode included', async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('lml-lite', 'on'); } catch { /* ignore */ } });
  await page.goto(URL, { waitUntil: 'networkidle' });
  const w = page.locator('.ts-widget');
  await ready(w);
  const bb = (await w.boundingBox())!;
  const vw = page.viewportSize()!.width;
  expect(bb.x).toBeGreaterThanOrEqual(0);
  expect(bb.x + bb.width).toBeLessThanOrEqual(vw + 1);
  for (const k of ['polar', 'swirl', 'wobble', 'layer', 'linear']) {
    await w.getByTestId(`ts-${k}`).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }
});
