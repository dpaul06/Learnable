import { test, expect, type Page, type Locator } from '@playwright/test';
import {
  T_KEYS, D_VALUES, makeDraw, scores, softmax, jacobian, jacobianSize, jacobianMax, largest, averages, normals,
} from '../src/widgets/transformers/scaledAttnFns';
import { PHONE_MS } from './phone-budget';

const URL = '/transformers/scaled-dot-product-attention/';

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
const r = (v: number, n = 3) => +v.toFixed(n);

async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="sat-root"]');
  await ready(w);
  return w;
}

test('P7.4: the numbers the lesson quotes', () => {
  // the hand example
  const a = softmax([8, 0, 0]);
  expect(a.map((v) => r(v, 4))).toEqual([0.9993, 0.0003, 0.0003]);
  const b = softmax([1, 0, 0]);
  expect(b.map((v) => r(v, 4))).toEqual([0.5761, 0.2119, 0.2119]);
  expect(Math.exp(8)).toBeCloseTo(2980.96, 2);
  expect(r(jacobianSize(a), 4)).toBe(0.0027);
  expect(r(jacobianSize(b), 4)).toBe(1.1565);
  expect(r(Math.max(...jacobian(a).flat().map(Math.abs)), 4)).toBe(0.0007);
  expect(r(Math.max(...jacobian(b).flat().map(Math.abs)), 3)).toBe(0.244);
  expect(jacobianSize(b) / jacobianSize(a)).toBeGreaterThan(400);
  // the size formula equals the sum of the absolute entries
  for (const u of [[8, 0, 0], [1, 0, 0], [0.3, -1, 2, 0.5], [0, 0]]) {
    const p = softmax(u);
    const sum = jacobian(p).flat().reduce((s, v) => s + Math.abs(v), 0);
    expect(jacobianSize(p)).toBeCloseTo(sum, 12);
    for (const row of jacobian(p)) expect(row.reduce((s, v) => s + v, 0)).toBeCloseTo(0, 12);
  }
  expect(jacobianMax(6)).toBeCloseTo(1.6667, 4);
  expect(jacobianSize([1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6, 1 / 6])).toBeCloseTo(jacobianMax(6), 12);
  // the bank row of P7.3 with and without the division by sqrt(2)
  expect(softmax([3.5, 8, 7]).map((v) => r(v))).toEqual([0.008, 0.725, 0.267]);
  expect(softmax([3.5, 8, 7].map((v) => v / Math.SQRT2)).map((v) => r(v))).toEqual([0.027, 0.652, 0.321]);
  // exercise 2
  expect(softmax([4, 0]).map((v) => r(v))).toEqual([0.982, 0.018]);
  expect(r(softmax([4, 0])[0] * softmax([4, 0])[1], 4)).toBe(0.0177);
  expect(softmax([1, 0]).map((v) => r(v))).toEqual([0.731, 0.269]);
  expect(r(softmax([1, 0])[0] * softmax([1, 0])[1], 3)).toBe(0.197);
  // exact enumeration with +-1 entries: variance d_k
  for (const d of [2, 3]) {
    const vals: number[] = [];
    for (let q = 0; q < 2 ** d; q++) for (let k = 0; k < 2 ** d; k++) {
      let s = 0;
      for (let i = 0; i < d; i++) s += (((q >> i) & 1) ? 1 : -1) * (((k >> i) & 1) ? 1 : -1);
      vals.push(s);
    }
    const mean = vals.reduce((x, y) => x + y, 0) / vals.length;
    expect(mean).toBe(0);
    expect(vals.reduce((x, y) => x + (y - mean) ** 2, 0) / vals.length).toBe(d);
  }
  // the divisor d_k: variance 1/d_k, std 0.125 at d_k = 64; and exercise 3 / 4 arithmetic
  expect(1 / Math.sqrt(64)).toBe(0.125);
  expect(Math.sqrt(16 * 16)).toBe(16);
  expect(16 / Math.sqrt(16)).toBe(4);
  expect(1 / Math.sqrt(256)).toBe(0.0625);
});

test('P7.4: the random draws follow the assumptions, and scaling holds the spread near 1', () => {
  const g = normals(5, 20000);
  const mean = g.reduce((x, y) => x + y, 0) / g.length;
  const variance = g.reduce((x, y) => x + (y - mean) ** 2, 0) / g.length;
  expect(Math.abs(mean)).toBeLessThan(0.03);
  expect(variance).toBeGreaterThan(0.95);
  expect(variance).toBeLessThan(1.05);
  // second moment of the scores over many draws: d_k without scaling, about 1 with scaling
  const draws = Array.from({ length: 400 }, (_, i) => makeDraw(2000 + i));
  for (const d of [4, 64, 512]) {
    const raw = draws.flatMap((dr) => scores(dr, d, false));
    const sc = draws.flatMap((dr) => scores(dr, d, true));
    const m2 = (xs: number[]) => xs.reduce((s, v) => s + v * v, 0) / xs.length;
    expect(m2(raw) / d).toBeGreaterThan(0.9);
    expect(m2(raw) / d).toBeLessThan(1.1);
    expect(m2(sc)).toBeGreaterThan(0.9);
    expect(m2(sc)).toBeLessThan(1.1);
  }
  // the pool is shared: the first entries of the vectors do not change with d_k
  const dr = makeDraw(3);
  expect(dr.q.length).toBe(512);
  expect(dr.keys.length).toBe(T_KEYS);
  expect(makeDraw(3).q).toEqual(dr.q);
  expect(makeDraw(4).q).not.toEqual(dr.q);
});

test('P7.4: the numbers quoted for the widget (draws 3 and 7, averages)', () => {
  const d3 = makeDraw(3);
  const raw = softmax(scores(d3, 64, false));
  const sc = softmax(scores(d3, 64, true));
  expect(raw.indexOf(largest(raw))).toBe(3);
  expect(r(largest(raw))).toBe(0.936);
  expect(r(jacobianSize(raw))).toBe(0.243);
  expect(r(largest(sc))).toBe(0.387);
  expect(r(jacobianSize(sc))).toBe(1.44);
  const d7 = makeDraw(7);
  expect(r(largest(softmax(scores(d7, 64, false))))).toBe(0.357);
  const off = averages(D_VALUES, false);
  const on = averages(D_VALUES, true);
  const at = (rows: { d: number; maxWeight: number; jac: number }[], d: number) => rows.find((x) => x.d === d)!;
  expect(r(at(off, 64).maxWeight, 2)).toBe(0.89);
  expect(r(at(on, 64).maxWeight, 2)).toBe(0.42);
  expect(r(at(off, 512).maxWeight, 2)).toBe(0.95);
  expect(r(at(on, 512).maxWeight, 2)).toBe(0.41);
  expect(at(off, 2).maxWeight).toBeLessThan(0.5);
  for (let i = 1; i < off.length; i++) expect(off[i].maxWeight).toBeGreaterThan(off[i - 1].maxWeight);
  for (const row of on) {
    expect(row.maxWeight).toBeGreaterThan(0.35);
    expect(row.maxWeight).toBeLessThan(0.45);
  }
  // no NaN or infinity anywhere, for every d_k, both modes, 60 draws
  for (let s = 1; s <= 60; s++) for (const d of D_VALUES) for (const sca of [false, true]) {
    const a = softmax(scores(makeDraw(s), d, sca));
    expect(a.every((v) => Number.isFinite(v) && v >= 0)).toBe(true);
    expect(a.reduce((x, y) => x + y, 0)).toBeCloseTo(1, 12);
    expect(Number.isFinite(jacobianSize(a))).toBe(true);
  }
});

test('P7.4: the widget starts at the lesson draw, toggles, slider by keyboard, new draw', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(w).toHaveAttribute('data-d', '64');
  await expect(w).toHaveAttribute('data-scaled', 'false');
  await expect(w).toHaveAttribute('data-seed', '3');
  await expect(t(w, 'sat-maxw')).toHaveText('0.936');
  await expect(t(w, 'sat-jac')).toHaveText('0.243');
  await expect(t(w, 'sat-status')).toContainText('Saturated');
  await expect(t(w, 'sat-status')).toContainText('Key 4 gets 93.6 %');
  await expect(t(w, 'sat-typical')).toContainText('√64 = 8');
  await expect(t(w, 'sat-off')).toHaveAttribute('aria-pressed', 'true');
  await t(w, 'sat-on').click();
  await expect(w).toHaveAttribute('data-scaled', 'true');
  await expect(t(w, 'sat-on')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'sat-off')).toHaveAttribute('aria-pressed', 'false');
  await expect(t(w, 'sat-maxw')).toHaveText('0.387');
  await expect(t(w, 'sat-jac')).toHaveText('1.440');
  await expect(t(w, 'sat-typical')).toHaveText('1');
  await expect(t(w, 'sat-status')).toContainText('In between');
  await expect(t(w, 'sat-on')).toBeFocused();
  // slider by keyboard: ArrowRight goes to 128, Home to 2, End to 512
  await t(w, 'sat-slider').focus();
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-d', '128');
  await expect(t(w, 'sat-dk')).toHaveText('128');
  await page.keyboard.press('Home');
  await expect(w).toHaveAttribute('data-d', '2');
  await page.keyboard.press('End');
  await expect(w).toHaveAttribute('data-d', '512');
  // no scaling at 512: saturated, gradient near zero, and the text has no NaN or Infinity
  await t(w, 'sat-off').click();
  expect(Number(await w.getAttribute('data-maxw'))).toBeGreaterThan(0.9);
  const txt = (await w.innerText()).replace(/\s+/g, ' ');
  expect(txt).not.toMatch(/NaN|Infinity|undefined/);
  // new draw changes the seed and the numbers, and keeps focus on the button
  const before = await t(w, 'sat-score-0').innerText();
  await t(w, 'sat-new').click();
  await expect(w).toHaveAttribute('data-seed', '4');
  await expect(t(w, 'sat-new')).toBeFocused();
  expect(await t(w, 'sat-score-0').innerText()).not.toBe(before);
  // draw 7 at d_k = 64 without scaling is the example of a mild draw
  for (let i = 0; i < 3; i++) await t(w, 'sat-new').click();
  await expect(w).toHaveAttribute('data-seed', '7');
  await t(w, 'sat-slider').focus();
  await page.keyboard.press('Home');
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-d', '64');
  await expect(t(w, 'sat-maxw')).toHaveText('0.357');
  await expect(t(w, 'sat-status')).toContainText('In between');
  expect(errors).toEqual([]);
});

test('P7.4: the chart and the rows exist and say what they show', async ({ page }) => {
  const w = await open(page);
  await expect(t(w, 'sat-chart')).toHaveAttribute('aria-label', /Average largest weight over 300 draws/);
  await expect(t(w, 'sat-chart')).toHaveAttribute('aria-label', /Equal weights would be 0\.17/);
  for (let j = 0; j < T_KEYS; j++) await expect(t(w, `sat-row-${j}`)).toBeVisible();
  // the six weights add up to 1
  const ws = await Promise.all(Array.from({ length: T_KEYS }, (_, j) => t(w, `sat-w-${j}`).innerText()));
  const nums = ws.map((x) => (x.startsWith('<') ? 0.0005 : x.startsWith('>') ? 0.9995 : Number(x.replace(/[^0-9.]/g, ''))));
  expect(nums.reduce((s, v) => s + v, 0)).toBeGreaterThan(0.99);
  expect(nums.reduce((s, v) => s + v, 0)).toBeLessThan(1.01);
});

test('P7.4: on a phone nothing sticks out, light and dark, and updates are fast', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const dark of [false, true]) {
    await page.addInitScript((d) => localStorage.setItem('lml-theme', d ? 'dark' : 'light'), dark);
    const w = await open(page);
    for (const [mode, idx] of [['sat-off', 8], ['sat-on', 8], ['sat-off', 0], ['sat-on', 5]] as const) {
      await t(w, mode).click();
      await t(w, 'sat-slider').evaluate((el, v) => {
        const input = el as HTMLInputElement;
        input.value = String(v);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }, idx);
      const bad = await w.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const out: string[] = [];
        el.querySelectorAll('*').forEach((c) => {
          const b = c.getBoundingClientRect();
          if (b.width > 0 && (b.right > box.right + 1 || b.left < box.left - 1)) out.push(c.tagName + ':' + (c.textContent ?? '').slice(0, 20));
        });
        return out;
      });
      expect(bad, `${mode} idx ${idx} dark=${dark}`).toEqual([]);
    }
  }
  const w = page.locator('[data-testid="sat-root"]');
  const client = await page.context().newCDPSession(page);
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ms = await page.evaluate(async () => {
    let best = 1e9;
    for (let i = 0; i < 3; i++) {
      const btn = document.querySelector(`[data-testid="${i % 2 ? 'sat-on' : 'sat-off'}"]`) as HTMLButtonElement;
      const t0 = performance.now();
      btn.click();
      await new Promise((r2) => requestAnimationFrame(() => requestAnimationFrame(r2)));
      best = Math.min(best, performance.now() - t0);
    }
    return best;
  });
  await client.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log('P7.4 toggle update, 4x throttled: ' + ms.toFixed(0) + ' ms');
  expect(ms).toBeLessThan(PHONE_MS);
  await expect(w).toHaveAttribute('data-seed', '3');
});

test('P7.4: Lite Mode keeps the widget working and nothing animates', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const w = await open(page);
  await t(w, 'sat-on').click();
  await expect(w).toHaveAttribute('data-scaled', 'true');
  const anim = await t(w, 'sat-maxw').evaluate((e) => getComputedStyle(e).animationName);
  expect(anim).toBe('none');
});

test('P7.4: the page states the assumptions, the paper and the PyTorch default', async ({ page }) => {
  await page.goto(URL);
  const body = page.locator('article, main').first();
  await expect(body).toContainText('We suspect that for large values of');
  await expect(body).toContainText('1 / math.sqrt(query.size(-1))');
  await expect(body).toContainText('What the argument needs');
  await expect(body).toContainText('The division fixes the starting point');
});

test('P7.4: Python cells print the numbers of the lesson', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  const out0 = runners.nth(0).locator('.runner-out');
  await expect(out0).toContainText('d_k = 2  mean 0.0  var 2.0', { timeout: 90_000 });
  await expect(out0).toContainText('d_k = 3  mean 0.0  var 3.0');
  await expect(out0).toContainText('64     63.27     0.989');
  await ready(runners.nth(1));
  await runners.nth(1).getByRole('button', { name: /Run/ }).click();
  const out1 = runners.nth(1).locator('.runner-out');
  await expect(out1).toContainText('[8.0, 0, 0] -> [0.9993 0.0003 0.0003]', { timeout: 90_000 });
  await expect(out1).toContainText('gradient size 0.0027');
  await expect(out1).toContainText('gradient size 1.1565');
  await expect(out1).toContainText('64 | 0.888 0.315 | 0.421 1.418');
  await expect(out1).toContainText('64 | 0.222 0.666 | 1.748 0.659');
});
