import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';

const URL = '/sequences/gru/';
// NumPy reference (tests/data/P6.8-expected.json): state, gates, candidate, gradient column and readout of every widget setting.
const EXP: any[] = JSON.parse(readFileSync('tests/data/P6.8-expected.json', 'utf8'));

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
  const w = page.locator('[data-testid="gr-root"]');
  await ready(w);
  return w;
}
async function stepAll(w: Locator) {
  await t(w, 'gr-reset').click();
  const n = Number(await w.getAttribute('data-n'));
  for (let i = 0; i < n; i++) await t(w, 'gr-step').click();
}
const ZS = [null, 1, 0.9, 0.5, 0];
const RS = [null, 0, 1];

test('P6.8: the widget equals the NumPy cell at all 60 settings', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  for (const first of ['A', 'B']) {
    await t(w, `gr-first-${first}`).click();
    for (const n of [5, 10]) {
      await t(w, `gr-fill-${n}`).click();
      for (let k = 0; k < ZS.length; k++) {
        await t(w, `gr-z-${k}`).click();
        for (let m = 0; m < RS.length; m++) {
          await t(w, `gr-r-${m}`).click();
          const e = EXP.find((x) => x.first === first && x.fillers === n && String(x.z) === (ZS[k] === null ? 'own' : String(ZS[k])) && String(x.r) === (RS[m] === null ? 'own' : String(RS[m])));
          expect(e, `${first} ${n} ${k} ${m}`).toBeTruthy();
          const get = async (a: string) => JSON.parse((await w.getAttribute(a))!) as number[];
          const h = await get('data-h'), zs = await get('data-zs'), rs = await get('data-rs'), ns = await get('data-ns'), g = await get('data-grad');
          expect(h.length).toBe(n + 2);
          h.forEach((v, i) => expect(Math.abs(v - e.h[i])).toBeLessThan(1e-9));
          zs.forEach((v, i) => expect(Math.abs(v - e.zs[i])).toBeLessThan(1e-9));
          rs.forEach((v, i) => expect(Math.abs(v - e.rs[i])).toBeLessThan(1e-9));
          ns.forEach((v, i) => expect(Math.abs(v - e.n[i])).toBeLessThan(1e-9));
          g.forEach((v, i) => expect(Math.abs(v - e.grad[i])).toBeLessThan(1e-6));
          expect(Math.abs(Number(await w.getAttribute('data-y')) - e.y)).toBeLessThan(1e-9);
        }
      }
    }
  }
  expect(errors).toEqual([]);
});

test('P6.8: stepping reveals rows, the numbers used in the text and the verdicts', async ({ page }) => {
  const w = await open(page);
  await expect(w).toHaveAttribute('data-t', '0');
  await expect(t(w, 'gr-h').first()).toHaveText('·');
  await t(w, 'gr-step').click();
  await expect(t(w, 'gr-r').first()).toHaveText('0.50');
  await expect(t(w, 'gr-z').first()).toHaveText('0.01');
  await expect(t(w, 'gr-n').first()).toHaveText('1.00');
  await expect(t(w, 'gr-hnow')).toHaveText('0.99');
  await expect(t(w, 'gr-grad').first()).toHaveText('·');
  await t(w, 'gr-back').click();
  await expect(w).toHaveAttribute('data-t', '0');
  await stepAll(w);
  await expect(t(w, 'gr-final')).toContainText('3.87');
  await expect(t(w, 'gr-final')).toContainText('the first token was A');
  await expect(t(w, 'gr-h').nth(1)).toHaveText('0.98');
  await expect(t(w, 'gr-h').last()).toHaveText('0.97');
  await expect(t(w, 'gr-grad').first()).toHaveText('0.976');
  await expect(t(w, 'gr-grad').last()).toHaveText('1.000');
  await t(w, 'gr-first-B').click();
  await stepAll(w);
  await expect(t(w, 'gr-final')).toContainText('the first token was B');
  await t(w, 'gr-first-A').click();
  await stepAll(w);
  // hold z at 0.9 (from step 2), 0.5 and 0
  await t(w, 'gr-z-2').click();
  await expect(t(w, 'gr-final')).toContainText('2.85');
  await expect(t(w, 'gr-final')).toContainText('the first token was A');
  await t(w, 'gr-z-3').click();
  await expect(t(w, 'gr-final')).toContainText('0.67');
  await expect(t(w, 'gr-final')).toContainText('no answer');
  await expect(t(w, 'gr-h').last()).toHaveText('0.17');
  await t(w, 'gr-r-1').click();
  await expect(t(w, 'gr-h').last()).toHaveText('0.02');
  await expect(t(w, 'gr-grad').first()).toHaveText('0.016');
  await t(w, 'gr-r-2').click();
  await expect(t(w, 'gr-h').last()).toHaveText('0.59');
  await t(w, 'gr-r-0').click();
  await expect(t(w, 'gr-grad').first()).toHaveText('0.152');
  await t(w, 'gr-z-4').click();
  await expect(t(w, 'gr-h').last()).toHaveText('0.01');
  await t(w, 'gr-z-1').click();
  await expect(t(w, 'gr-h').last()).toHaveText('0.99');
  // 10 fillers, z held at 0.9, r held at 0
  await t(w, 'gr-fill-10').click();
  await stepAll(w);
  await t(w, 'gr-z-2').click();
  await t(w, 'gr-r-1').click();
  await expect(t(w, 'gr-h').last()).toHaveText('0.31');
  await expect(t(w, 'gr-final')).toContainText('1.24');
  // keyboard: the step button keeps focus after choosing a gate value
  await expect(t(w, 'gr-step')).toBeFocused();
  await t(w, 'gr-z-1').click();
  await expect(t(w, 'gr-z-1')).toHaveAttribute('aria-pressed', 'true');
});

test('P6.8: Lite Mode shows the whole table', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const w = await open(page);
  await expect(w).toHaveAttribute('data-t', '7');
  await expect(t(w, 'gr-grad').first()).toHaveText('0.976');
  await expect(t(w, 'gr-final')).toBeVisible();
});

test('P6.8: the three cell diagrams are labelled and fit a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(URL);
  const root = page.locator('[data-testid="gd-root"]');
  await ready(root);
  for (const id of ['gd-rnn', 'gd-lstm', 'gd-gru']) {
    const fig = root.locator(`[data-testid="${id}"]`);
    await expect(fig.locator('svg title')).toHaveCount(1);
    await expect(fig.locator('svg desc')).toHaveCount(1);
    const box = await fig.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(360);
  }
  await expect(root.getByText('88,320')).toBeVisible();
  // on a phone the diagrams are stacked
  const ys = await root.locator('figure').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(ys).size).toBe(3);
});

test('P6.8: phone width, no horizontal overflow, dark mode too', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const dark of [false, true]) {
    await page.addInitScript((d) => localStorage.setItem('lml-theme', d ? 'dark' : 'light'), dark);
    const w = await open(page);
    await t(w, 'gr-fill-10').click();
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
    const clipped = await w.evaluate((el) => [...el.querySelectorAll('table.lgrid td, table.lgrid th')].filter((c) => c.scrollWidth > c.clientWidth + 1).map((c) => c.textContent));
    expect(clipped).toEqual([]);
  }
});

test('P6.8: Python cell reproduces the worked example', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  const out = runners.nth(0).locator('.runner-out');
  await expect(out).toContainText('29440 88320 117760', { timeout: 90_000 });
  await expect(out).toContainText('0.9 0.5314');
  await expect(out).toContainText('0.5 0.0156');
  await expect(out).toContainText('h 0.1171');
  await expect(out).toContainText('h -0.3657');
});
