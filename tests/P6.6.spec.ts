import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/sequences/backprop-through-time/';
// NumPy reference (tests/data/P6.6-expected.json): gradient length at distance k = 0..30 for the settings of the widget.
const EXP: { s: number; u: number; grad: number[] }[] = JSON.parse(readFileSync('tests/data/P6.6-expected.json', 'utf8'));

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

async function openGrad(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="bg-root"]');
  await ready(w);
  return w;
}
async function openTrunc(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="tm-root"]');
  await ready(w);
  return w;
}
async function setRange(w: Locator, idx: number, v: number) {
  await w.locator('input[type=range]').nth(idx).evaluate((el, val) => {
    (el as HTMLInputElement).value = String(val);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, v);
}

test('P6.6: the gradient widget matches NumPy at 9 settings', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await openGrad(page);
  for (const e of EXP) {
    await setRange(w, 0, e.s);
    await setRange(w, 1, e.u);
    await expect(w).toHaveAttribute('data-s', String(e.s));
    await expect(w).toHaveAttribute('data-u', String(e.u));
    const got: number[] = JSON.parse((await w.getAttribute('data-grad'))!);
    expect(got.length).toBe(31);
    got.forEach((v, k) => {
      const ref = e.grad[k];
      expect(Math.abs(v - ref) <= 1e-6 * Math.abs(ref) + 1e-12, `s=${e.s} u=${e.u} k=${k}: ${v} vs ${ref}`).toBe(true);
    });
  }
  expect(errors).toEqual([]);
});

test('P6.6: presets, readouts, table and verdict', async ({ page }) => {
  const w = await openGrad(page);
  // default = shrink preset
  await expect(t(w, 'bg-p-shrink')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'bg-g10')).toHaveText('0.0247');
  await expect(t(w, 'bg-lin10')).toHaveText('0.0282');
  await expect(t(w, 'bg-per')).toHaveText('×0.687');
  await expect(t(w, 'bg-verdict')).toContainText('fades');
  await t(w, 'bg-p-grow').click();
  await expect(t(w, 'bg-g10')).toHaveText('57.7');
  await expect(t(w, 'bg-g30')).toContainText('1.92e5');
  await expect(t(w, 'bg-verdict')).toContainText('blows up');
  await expect(t(w, 'bg-slope')).toHaveText('1');
  await t(w, 'bg-p-edge').click();
  await expect(t(w, 'bg-g30')).toHaveText('1');
  await expect(t(w, 'bg-verdict')).toContainText('usable size');
  await t(w, 'bg-p-sat').click();
  await expect(t(w, 'bg-g10')).toHaveText('0.0444');
  await expect(t(w, 'bg-slope')).toHaveText('0.392');
  await expect(t(w, 'bg-p-sat')).toHaveAttribute('aria-pressed', 'true');
  // keyboard on the scale slider
  const sl = w.locator('input[type=range]').first();
  await sl.focus();
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-s', '1.55');
  await w.locator('details.tbl-wrap summary').click();
  await expect(t(w, 'bg-t-0')).toHaveText('1');
});

test('P6.6: no NaN or infinity at the extremes', async ({ page }) => {
  const w = await openGrad(page);
  for (const [s, u] of [[2, 0], [0.4, 1], [2, 1], [0.4, 0]]) {
    await setRange(w, 0, s);
    await setRange(w, 1, u);
    await expect(w).toHaveAttribute('data-s', String(s));
    const text = await w.innerText();
    expect(text).not.toMatch(/NaN|Infinity|∞/);
  }
});

test('P6.6: the truncation map counts cells and reach', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await openTrunc(page);
  await setRange(w, 0, 16);
  await setRange(w, 1, 3);
  await expect(t(w, 'tm-pairs')).toHaveText('136 of 136');
  await expect(t(w, 'tm-kept')).toHaveText('16 of 16');
  await expect(t(w, 'tm-atd')).toHaveText('13 of 13');
  await setRange(w, 0, 4);
  await setRange(w, 1, 6);
  await expect(t(w, 'tm-pairs')).toHaveText('40 of 136');
  await expect(t(w, 'tm-long')).toHaveText('3 steps');
  await expect(t(w, 'tm-atd')).toHaveText('0 of 10');
  await expect(t(w, 'tm-verdict')).toContainText('too short');
  await setRange(w, 1, 3);
  await expect(t(w, 'tm-atd')).toHaveText('4 of 13');
  await setRange(w, 0, 8);
  await expect(t(w, 'tm-atd')).toHaveText('10 of 13');
  await expect(t(w, 'tm-pairs')).toHaveText('72 of 136');
  expect(errors).toEqual([]);
});

test('P6.6: phone width, no horizontal overflow in either widget', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const id of ['bg-root', 'tm-root']) {
    await page.goto(URL);
    const w = page.locator(`[data-testid="${id}"]`);
    await ready(w);
    if (id === 'bg-root') await w.locator('details.tbl-wrap summary').click();
    const over = await w.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const bad: string[] = [];
      el.querySelectorAll('*').forEach((c) => {
        const b = c.getBoundingClientRect();
        if (b.width > 0 && (b.right > r.right + 1 || b.left < r.left - 1)) bad.push(c.tagName + ':' + (c.textContent ?? '').slice(0, 20));
      });
      return bad;
    });
    expect(over, id).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  }
});

test('P6.6: Lite Mode keeps both widgets working', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const w = await openGrad(page);
  await expect(t(w, 'bg-g10')).toHaveText('0.0247');
  const m = await openTrunc(page);
  await expect(t(m, 'tm-pairs')).toHaveText('40 of 136');
});

test('P6.6: the code cell runs and prints the lesson numbers', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  await expect(runners.nth(0).locator('.runner-out')).toContainText('finite difference -1.4103', { timeout: 90_000 });
  await expect(runners.nth(0).locator('.runner-out')).toContainText('global norm 3.874');
});
