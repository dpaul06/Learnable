import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/sequences/lstm/';
// NumPy reference (tests/data/P6.7-expected.json): c, h, forget gate, gradient column and readout of every widget setting.
const EXP: any[] = JSON.parse(readFileSync('tests/data/P6.7-expected.json', 'utf8'));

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

async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="lg-root"]');
  await ready(w);
  return w;
}
async function stepAll(w: Locator) {
  await t(w, 'lg-reset').click();
  const n = Number(await w.getAttribute('data-n'));
  for (let i = 0; i < n; i++) await t(w, 'lg-step').click();
}
const OVS = [null, 1, 0.9, 0.5, 0];

test('P6.7: the widget equals the NumPy cell at all 20 settings', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  for (const first of ['A', 'B']) {
    await t(w, `lg-first-${first}`).click();
    for (const n of [5, 10]) {
      await t(w, `lg-fill-${n}`).click();
      for (let k = 0; k < OVS.length; k++) {
        await t(w, `lg-ov-${k}`).click();
        const e = EXP.find((x) => x.first === first && x.fillers === n && String(x.ov) === (OVS[k] === null ? 'own' : String(OVS[k])));
        expect(e, `${first} ${n} ${k}`).toBeTruthy();
        const get = async (a: string) => JSON.parse((await w.getAttribute(a))!) as number[];
        const c = await get('data-c'), h = await get('data-h'), f = await get('data-f'), g = await get('data-grad');
        expect(c.length).toBe(n + 2);
        c.forEach((v, i) => expect(Math.abs(v - e.c[i])).toBeLessThan(1e-9));
        h.forEach((v, i) => expect(Math.abs(v - e.h[i])).toBeLessThan(1e-9));
        f.forEach((v, i) => expect(Math.abs(v - e.f[i])).toBeLessThan(1e-9));
        g.forEach((v, i) => expect(Math.abs(v - e.grad[i])).toBeLessThan(1e-9));
        expect(Math.abs(Number(await w.getAttribute('data-y')) - e.y)).toBeLessThan(1e-9);
      }
    }
  }
  expect(errors).toEqual([]);
});

test('P6.7: stepping reveals rows, the text numbers and the verdicts', async ({ page }) => {
  const w = await open(page);
  await expect(w).toHaveAttribute('data-t', '0');
  await expect(t(w, 'lg-c').first()).toHaveText('·');
  await t(w, 'lg-step').click();
  await expect(t(w, 'lg-f').first()).toHaveText('0.99');
  await expect(t(w, 'lg-i').first()).toHaveText('0.99');
  await expect(t(w, 'lg-o').first()).toHaveText('0.01');
  await expect(t(w, 'lg-cnow')).toHaveText('0.99');
  await expect(t(w, 'lg-grad').first()).toHaveText('·');
  await t(w, 'lg-back').click();
  await expect(w).toHaveAttribute('data-t', '0');
  await stepAll(w);
  await expect(t(w, 'lg-final')).toContainText('2.94');
  await expect(t(w, 'lg-final')).toContainText('the first token was A');
  await expect(t(w, 'lg-grad').first()).toHaveText('0.961');
  await expect(t(w, 'lg-grad').last()).toHaveText('1.000');
  await t(w, 'lg-first-B').click();
  await stepAll(w);
  await expect(t(w, 'lg-final')).toContainText('the first token was B');
  await t(w, 'lg-ov-3').click();
  await expect(t(w, 'lg-final')).toContainText('no answer');
  await expect(t(w, 'lg-grad').first()).toHaveText('0.016');
  await t(w, 'lg-ov-2').click();
  await expect(t(w, 'lg-final')).toContainText('1.91');
  // keyboard: the step button keeps focus after choosing a gate value
  await expect(t(w, 'lg-step')).toBeFocused();
  await t(w, 'lg-ov-1').click();
  await expect(t(w, 'lg-ov-1')).toHaveAttribute('aria-pressed', 'true');
});

test('P6.7: Lite Mode shows the whole table', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const w = await open(page);
  await expect(w).toHaveAttribute('data-t', '7');
  await expect(t(w, 'lg-grad').first()).toHaveText('0.961');
  await expect(t(w, 'lg-final')).toBeVisible();
});

test('P6.7: phone width, no horizontal overflow, dark mode too', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const dark of [false, true]) {
    await page.addInitScript((d) => localStorage.setItem('lml-theme', d ? 'dark' : 'light'), dark);
    const w = await open(page);
    await t(w, 'lg-fill-10').click();
    await stepAll(w);
    const over = await w.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const bad: string[] = [];
      el.querySelectorAll('*').forEach((c) => {
        const b = c.getBoundingClientRect();
        if (b.width > 0 && (b.right > r.right + 1 || b.left < r.left - 1)) bad.push(c.tagName + ':' + (c.textContent ?? '').slice(0, 20));
      });
      return bad;
    });
    expect(over).toEqual([]);
    // every cell text fits its cell
    const clipped = await w.evaluate((el) => [...el.querySelectorAll('table.lgrid td, table.lgrid th')].filter((c) => c.scrollWidth > c.clientWidth + 1).map((c) => c.textContent));
    expect(clipped).toEqual([]);
  }
});

test('P6.7: Python cell reproduces the worked example', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  const out = runners.nth(0).locator('.runner-out');
  await expect(out).toContainText('117760 29440', { timeout: 90_000 });
  await expect(out).toContainText('0.5314 0.0156');
  await expect(out).toContainText('c, h 0.7048 0.444');
});
