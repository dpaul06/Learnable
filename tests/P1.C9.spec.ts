import { test, expect, type Page, type Locator } from '@playwright/test';

// P1.C9 Integrals as accumulation: the rectangles widget, the accumulation widget and the lesson's code cells.
const URL = '/math/calculus/integrals-as-accumulation/';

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

const PRESETS = ['sq', 'speed', 'sin', 'cross', 'exp', 'inv'];
const RULES = ['L', 'R', 'M', 'T'];
// the sliders of the rectangles widget: n (0), a (1), b (2); n is an index into this list
const N_LIST = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 150, 200, 300];

const num = async (loc: Locator) => {
  const t = (await loc.locator('b').first().textContent()) ?? '';
  return parseFloat(t.replace('−', '-'));
};

test('P1.C9 rectangles widget: x² on [0,1] with n = 4 gives the lesson numbers for all four rules', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.rs-widget');
  await ready(w);
  await expect(w.getByTestId('rs-fn')).toHaveText('f(x) = x²');
  await expect(w).toHaveAttribute('data-n', '4');
  await expect(w.getByTestId('rs-sum')).toContainText('0.21875');
  await expect(w.getByTestId('rs-exact')).toContainText('0.33333333');
  await expect(w.getByTestId('rs-status')).toHaveAttribute('data-state', 'under');
  await expect(w.getByTestId('rs-status')).toContainText('below the exact integral');
  await expect(w.getByTestId('rs-shape')).toHaveCount(4);
  await w.getByTestId('rs-rule-R').click();
  await expect(w.getByTestId('rs-sum')).toContainText('0.46875');
  await expect(w.getByTestId('rs-status')).toHaveAttribute('data-state', 'over');
  await expect(w.getByTestId('rs-status')).toContainText('above the exact integral');
  await w.getByTestId('rs-rule-M').click();
  await expect(w.getByTestId('rs-sum')).toContainText('0.328125');
  await w.getByTestId('rs-rule-T').click();
  await expect(w.getByTestId('rs-sum')).toContainText('0.34375');
  // more strips: n = 1000 is not offered, 300 is the largest; the midpoint error then is 1/(12 n²)
  await w.getByTestId('rs-rule-M').click();
  await w.getByRole('slider').nth(0).fill(String(N_LIST.length - 1));
  await expect(w).toHaveAttribute('data-n', '300');
  await expect(w.getByTestId('rs-error')).toContainText('×10⁻');
  expect(errors).toEqual([]);
});

test('P1.C9 rectangles widget: the strips, the curve and the exact value are clearly visible at the default', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('.rs-widget');
  await ready(w);
  const curve = await w.getByTestId('rs-curve').boundingBox();
  expect(curve!.width).toBeGreaterThan(150);
  expect(curve!.height).toBeGreaterThan(60);
  const strips = w.getByTestId('rs-shape');
  for (let i = 0; i < 4; i++) {
    const bb = await strips.nth(i).boundingBox();
    expect(bb!.width, `strip ${i} width`).toBeGreaterThan(20);
  }
  // the last strip (x from 0.75 to 1) is the tallest
  const first = await strips.nth(0).boundingBox();
  const last = await strips.nth(3).boundingBox();
  expect(last!.height).toBeGreaterThan(first!.height);
});

test('P1.C9 rectangles widget: speed 2t is exact for midpoint and trapezoid, and left and right are 9 ∓ 9/n', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('.rs-widget');
  await ready(w);
  await w.getByTestId('rs-p-speed').click();
  await w.getByRole('slider').nth(0).fill('2'); // n = 3
  await expect(w).toHaveAttribute('data-n', '3');
  await expect(w.getByTestId('rs-sum')).toContainText('= 6'); // left
  await expect(w.getByTestId('rs-exact')).toContainText('= 9');
  await w.getByTestId('rs-rule-R').click();
  await expect(w.getByTestId('rs-sum')).toContainText('= 12');
  for (const r of ['M', 'T']) {
    await w.getByTestId(`rs-rule-${r}`).click();
    await expect(w.getByTestId('rs-sum')).toContainText('= 9');
    await expect(w.getByTestId('rs-status')).toHaveAttribute('data-state', 'exact');
  }
  await w.getByRole('slider').nth(0).fill('17'); // n = 100
  await expect(w.getByTestId('rs-status')).toHaveAttribute('data-state', 'exact');
});

test('P1.C9 rectangles widget: signed area, sin x on [0, π] and [0, 2π], x² − 1 on [0, 2]', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.rs-widget');
  await ready(w);
  await w.getByTestId('rs-p-sin').click();
  await expect(w).toHaveAttribute('data-b', String(Math.PI));
  await expect(w.getByTestId('rs-exact')).toContainText('= 2');
  await expect(w.getByTestId('rs-width')).toContainText('(π − 0) / 4');
  // no strip is below the axis
  await expect(w.locator('polygon.neg')).toHaveCount(0);
  await w.getByRole('slider').nth(2).fill('8'); // b = 2π
  await expect(w).toHaveAttribute('data-b', String(2 * Math.PI));
  await expect(w.getByTestId('rs-exact')).toContainText('= 0');
  expect(await w.locator('polygon.neg').count()).toBeGreaterThan(0);
  await expect(w.getByTestId('rs-status')).toContainText('Strips below the axis count as negative');
  // midpoint with n = 8 on [0, 2π] adds up to 0 (symmetry)
  await w.getByTestId('rs-rule-M').click();
  await w.getByRole('slider').nth(0).fill('6'); // n = 8
  await expect(w.getByTestId('rs-status')).toHaveAttribute('data-state', 'exact');
  // x² − 1 on [0, 2]: exact 2/3; left n = 4 is −0.25 (1 strip below the axis is counted negative)
  await w.getByTestId('rs-p-cross').click();
  await w.getByTestId('rs-rule-L').click();
  await w.getByRole('slider').nth(0).fill('3'); // n = 4
  await expect(w.getByTestId('rs-exact')).toContainText('0.66666667');
  await expect(w.getByTestId('rs-sum')).toContainText('−0.25');
  await expect(w.getByTestId('rs-sum')).toContainText('above the axis');
  expect(errors).toEqual([]);
});

test('P1.C9 rectangles widget: e⁻ˣ area creeps up to 1, 1/x gives ln 4', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('.rs-widget');
  await ready(w);
  await w.getByTestId('rs-p-exp').click();
  await w.getByRole('slider').nth(2).fill('16'); // b = 8
  await w.getByTestId('rs-rule-M').click();
  await expect(w.getByTestId('rs-exact')).toContainText('0.99966');
  await w.getByTestId('rs-p-inv').click();
  await expect(w.getByTestId('rs-exact')).toContainText('1.386294');
  await w.getByRole('slider').nth(0).fill('17'); // n = 100
  await expect(w.getByTestId('rs-sum')).toContainText('1.38625');
});

test('P1.C9 rectangles widget: every function, rule and extreme n gives finite numbers, a correct status and no overflow', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.rs-widget');
  await ready(w);
  for (const p of PRESETS) {
    await w.getByTestId(`rs-p-${p}`).click();
    for (const r of RULES) {
      await w.getByTestId(`rs-rule-${r}`).click();
      for (const ni of [0, 3, 20]) {
        await w.getByRole('slider').nth(0).fill(String(ni));
        const n = N_LIST[ni];
        const text = (await w.getByTestId('rs-readouts').textContent()) ?? '';
        expect(text, `${p} ${r} ${n}`).not.toMatch(/NaN|undefined|Infinity/);
        const state = await w.getByTestId('rs-status').getAttribute('data-state');
        const err = await num(w.getByTestId('rs-error'));
        const status = (await w.getByTestId('rs-status').textContent()) ?? '';
        if (state === 'under') { expect(err, `${p} ${r} ${n}`).toBeLessThan(0); expect(status).toContain('below the exact'); }
        else if (state === 'over') { expect(err, `${p} ${r} ${n}`).toBeGreaterThan(0); expect(status).toContain('above the exact'); }
        else { expect(state).toBe('exact'); expect(status).toContain('matches the exact'); }
        const shapes = await w.getByTestId('rs-shape').count();
        if (r === 'T') expect(shapes).toBeGreaterThanOrEqual(n); else expect(shapes).toBe(n);
        // the widget never grows wider than the screen
        const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(over).toBeLessThanOrEqual(0);
      }
    }
  }
  expect(errors).toEqual([]);
});

test('P1.C9 rectangles widget: a < b always, keyboard control of the sliders', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('.rs-widget');
  await ready(w);
  const sl = w.getByRole('slider');
  await sl.nth(2).fill('1'); // b = 0.25
  await expect(w).toHaveAttribute('data-b', '0.25');
  await expect(w).toHaveAttribute('data-a', '0');
  expect(await sl.nth(1).getAttribute('max')).toBe('0');
  await sl.nth(1).fill('0');
  await sl.nth(2).fill('12'); // b = 3
  await sl.nth(1).focus();
  await page.keyboard.press('End');
  await expect(w).toHaveAttribute('data-a', '2.75');
  expect(await sl.nth(2).getAttribute('min')).toBe('12');
  await w.getByTestId('rs-reset').click();
  await expect(w).toHaveAttribute('data-a', '0');
  await expect(w).toHaveAttribute('data-b', '1');
  await expect(w).toHaveAttribute('data-n', '4');
  await expect(w).toHaveAttribute('data-rule', 'L');
});

test('P1.C9 accumulation widget: slope of A equals f(x), status follows the sign of f', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.ac-widget');
  await ready(w);
  const x = w.getByRole('slider');
  // t² − 1 at x = 1.5
  await expect(w.getByTestId('ac-p-quad')).toHaveAttribute('aria-pressed', 'true');
  await expect(w.getByTestId('ac-fx')).toContainText('1.25');
  await expect(w.getByTestId('ac-A')).toContainText('−0.375');
  await expect(w.getByTestId('ac-strips')).toContainText('−0.375');
  await expect(w.getByTestId('ac-slope')).toContainText('1.25');
  await expect(w.getByTestId('ac-status')).toHaveAttribute('data-state', 'rising');
  await x.fill('0.5');
  await expect(w.getByTestId('ac-fx')).toContainText('−0.75');
  await expect(w.getByTestId('ac-status')).toHaveAttribute('data-state', 'falling');
  await expect(w.getByTestId('ac-status')).toContainText('shrinking');
  expect(await w.getByTestId('ac-area-neg').count()).toBe(1);
  await x.fill('1');
  await expect(w.getByTestId('ac-status')).toHaveAttribute('data-state', 'flat');
  await expect(w.getByTestId('ac-A')).toContainText('−0.666667');
  // every preset, at several positions: slope of A matches f(x), the strips match A(x)
  for (const p of ['lin', 'cos', 'quad', 'exp']) {
    await w.getByTestId(`ac-p-${p}`).click();
    const max = parseFloat((await x.getAttribute('max'))!);
    for (const frac of [0, 0.3, 0.7, 1]) {
      await x.fill(String(Math.round((max * frac) / 0.05) * 0.05));
      const f = await num(w.getByTestId('ac-fx'));
      const s = await num(w.getByTestId('ac-slope'));
      const A = await num(w.getByTestId('ac-A'));
      const B = await num(w.getByTestId('ac-strips'));
      expect(Math.abs(f - s), `${p} ${frac}`).toBeLessThan(1e-5);
      expect(Math.abs(A - B), `${p} ${frac}`).toBeLessThan(1e-5);
      const state = await w.getByTestId('ac-status').getAttribute('data-state');
      expect(state).toBe(Math.abs(f) < 0.02 ? 'flat' : f > 0 ? 'rising' : 'falling');
    }
  }
  // the orange tangent and the solid curve are visible at the default
  await w.getByTestId('ac-p-quad').click();
  await x.fill('1.5');
  const t = await w.getByTestId('ac-tangent').boundingBox();
  expect(Math.hypot(t!.width, t!.height)).toBeGreaterThan(40);
  expect(errors).toEqual([]);
});

test('P1.C9 lesson: the cells print the error table and the probabilities', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads the Python runtime from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const a = page.locator('.runner').filter({ hasText: 'four Riemann sums' });
  await ready(a);
  await a.getByRole('button', { name: /Run/ }).click();
  await expect(a.locator('.runner-out')).toContainText('-1.302e-05', { timeout: 90_000 });
  await expect(a.locator('.runner-out')).toContainText('-4.833e-02');
  const b = page.locator('.runner').filter({ hasText: 'probabilities as areas' });
  await ready(b);
  await b.getByRole('button', { name: /Run/ }).click();
  await expect(b.locator('.runner-out')).toContainText('AUC by the trapezoid rule = 0.65625', { timeout: 90_000 });
  await expect(b.locator('.runner-out')).toContainText('sqrt(2 pi) = 2.506628');
});

test('P1.C9 lesson: fits a phone screen, math renders, widgets present', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); }
  });
  await expect(page.locator('.rs-widget')).toHaveCount(1);
  await expect(page.locator('.ac-widget')).toHaveCount(1);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(0);
  expect(await page.locator('.katex-error').count()).toBe(0);
  expect(errors).toEqual([]);
});

test('P1.C9 widgets: review fixes (slowly-changing status, whole-period note)', async ({ page }) => {
  await page.goto(URL);
  const ac = page.locator('.ac-widget');
  await ready(ac);
  await ac.getByTestId('ac-p-exp').click();
  await ac.getByRole('slider').fill('4');
  await expect(ac.getByTestId('ac-status')).toHaveAttribute('data-state', 'flat');
  await expect(ac.getByTestId('ac-status')).toContainText('very slowly');
  await ac.getByTestId('ac-p-quad').click();
  await ac.getByRole('slider').fill('1');
  await expect(ac.getByTestId('ac-status')).toContainText('flat at this instant');
  const w = page.locator('.rs-widget');
  await ready(w);
  await w.getByTestId('rs-p-sin').click();
  await expect(w.getByTestId('rs-status')).not.toContainText('whole period');
  await w.getByRole('slider').nth(2).fill('8');
  await expect(w.getByTestId('rs-status')).toContainText('whole period of sin x');
});
