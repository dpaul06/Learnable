import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { evaluate, generate, frechet, toyInception, precisionRecall, TEST, TRAIN, flags, medianNearest, type Setting } from '../src/widgets/generative/metricsFns';
import { PHONE_MS } from './phone-budget';

const URL = '/generative/evaluating-generative-models/';
const REF = JSON.parse(readFileSync('tests/data/P8.15-reference.json', 'utf8'));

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
const num = async (w: Locator, attr: string) => Number(await w.getAttribute(attr));

async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="me-root"]');
  await ready(w);
  return w;
}

test('P8.15: the TypeScript metrics equal NumPy for every reference setting', () => {
  for (const [name, r] of Object.entries(REF) as [string, any][]) {
    if (name.startsWith('_')) continue;
    const m = evaluate(generate(r.setting as Setting));
    expect(m.fd, `${name} fd`).toBeCloseTo(r.fd, 6);
    expect(m.precision, `${name} precision`).toBeCloseTo(r.prec, 9);
    expect(m.recall, `${name} recall`).toBeCloseTo(r.rec, 9);
    expect(m.is, `${name} is`).toBeCloseTo(r.IS, 6);
    expect(m.bpd, `${name} bpd`).toBeCloseTo(r.bpd, 6);
    expect(m.nn, `${name} nn`).toBeCloseTo(r.nn, 9);
  }
  expect(medianNearest(TEST, TRAIN)).toBeCloseTo(REF._nn_test, 9);
});

test('P8.15: the closed-form Fréchet distance and the toy examples of the lesson', () => {
  expect(frechet([0, 0], [[1, 0], [0, 1]], [3, 4], [[4, 0], [0, 1]])).toBeCloseTo(26, 9);
  expect(frechet([0, 0], [[2, 1], [1, 2]], [1, 2], [[1, 0], [0, 1]])).toBeCloseTo(5 + 6 - 2 * (1 + Math.sqrt(3)), 9);
  expect(frechet([1, 2], [[2, 1], [1, 2]], [1, 2], [[2, 1], [1, 2]])).toBeCloseTo(0, 9);
  // precision and recall are 1 for a set against itself with k = 3 (every point is in its own ball)
  const pr = precisionRecall(TEST, TEST);
  expect(pr.precision).toBe(1);
  expect(pr.recall).toBe(1);
  // the toy Inception score never exceeds the number of clusters
  expect(toyInception(TEST)).toBeLessThanOrEqual(3);
  expect(toyInception(TEST)).toBeGreaterThan(2.9);
});

test('P8.15: each preset marks the scores the lesson says it moves', () => {
  const keys = (s: Setting) => flags(evaluate(generate(s))).map((f) => f.key).sort();
  const H = { modes: 3, spread: 1, shift: 0, copy: false };
  expect(keys(H)).toEqual([]);
  expect(keys({ ...H, copy: true })).toEqual(['nn']);
  expect(keys({ ...H, shift: 1.5 })).toEqual(expect.arrayContaining(['fd', 'precision', 'bpd']));
  const narrow = keys({ ...H, spread: 0.25 });
  expect(narrow).toContain('recall');
  expect(narrow).not.toContain('fd');
  expect(narrow).not.toContain('precision');
  const dropped = keys({ ...H, modes: 2 });
  expect(dropped).toEqual(expect.arrayContaining(['fd', 'recall', 'is', 'bpd']));
  expect(dropped).not.toContain('precision');
  expect(keys({ ...H, spread: 1.8 })).toContain('precision');
});

test('P8.15: the text quotes the numbers of the lesson', async ({ page }) => {
  await page.goto(URL);
  const body = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  for (const s of ['11,366', '11,520', '0.0022', '1.445', '5.536', '26', '0.368', '0.015', '0.36', '3.00', '7.97', '78.7%', '71.4%', '2.5', '0.104', '0.065', '4.61']) {
    expect(body, s).toContain(s);
  }
});

test('P8.15: presets, sliders and the copy toggle drive the readouts', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(t(w, 'me-preset-honest')).toHaveAttribute('aria-pressed', 'true');
  const honest = evaluate(generate({ modes: 3, spread: 1, shift: 0, copy: false }));
  expect(await num(w, 'data-fd')).toBeCloseTo(honest.fd, 3);
  await expect(t(w, 'me-status')).toContainText('No score has left');
  await ready(w);
  await t(w, 'me-preset-dropped').click();
  await expect(t(w, 'me-preset-dropped')).toHaveAttribute('aria-pressed', 'true');
  await expect(w).toHaveAttribute('data-modes', '2');
  const dropped = evaluate(generate({ modes: 2, spread: 1, shift: 0, copy: false }));
  expect(await num(w, 'data-fd')).toBeCloseTo(dropped.fd, 3);
  expect(await num(w, 'data-recall')).toBeCloseTo(dropped.recall, 3);
  await expect(t(w, 'me-row-recall')).toHaveClass(/hit/);
  await expect(t(w, 'me-row-precision')).not.toHaveClass(/hit/);
  await expect(t(w, 'me-fd')).toHaveText(dropped.fd.toFixed(3));
  // a slider clears the preset highlight and changes the numbers
  await w.getByRole('slider', { name: 'Shift to the right' }).fill('1.5');
  await expect(w).toHaveAttribute('data-shift', '1.5');
  await expect(t(w, 'me-preset-dropped')).toHaveAttribute('aria-pressed', 'false');
  const odd = evaluate(generate({ modes: 2, spread: 1, shift: 1.5, copy: false }));
  expect(await num(w, 'data-fd')).toBeCloseTo(odd.fd, 3);
  // copy toggle
  await ready(w);
  await t(w, 'me-preset-copy').click();
  await expect(t(w, 'me-copy')).toBeChecked();
  expect(await num(w, 'data-nn')).toBe(0);
  await expect(t(w, 'me-status')).toContainText('sit on training points');
  await expect(t(w, 'me-status').locator('li')).toHaveCount(1);
  await t(w, 'me-copy').uncheck();
  await expect(w).toHaveAttribute('data-copy', 'false');
  expect(await num(w, 'data-nn')).toBeGreaterThan(0.05);
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity|∞/);
  expect(errors).toEqual([]);
});

test('P8.15: widget fits at 360 px, keyboard works, code block fits', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  for (const svg of await w.locator('svg[role="img"]').all()) {
    const box = await svg.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(326);
  }
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(0);
  const rows = await w.locator('[data-testid="me-rows"] li').all();
  expect(rows.length).toBe(6);
  for (const r of rows) expect(await r.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await ready(w);
  await t(w, 'me-preset-shifted').focus();
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-shift', '1.5');
  const slider = w.getByRole('slider', { name: 'Clusters covered' });
  await slider.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(w).toHaveAttribute('data-modes', '2');
  await t(w, 'me-copy').focus();
  await page.keyboard.press('Space');
  await expect(w).toHaveAttribute('data-copy', 'true');
  await page.getByRole('tab', { name: 'Code' }).first().click();
  const pre = page.locator('pre').filter({ hasText: 'linalg.sqrtm' }).first();
  await pre.scrollIntoViewIfNeeded();
  expect(await pre.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});

test('P8.15: Python cells print the numbers of the lesson', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  const runCell = async (i: number) => {
    await ready(runners.nth(i));
    await runners.nth(i).getByRole('button', { name: /Run/ }).click();
    return runners.nth(i).locator('.runner-out');
  };
  const o0 = await runCell(0);
  await expect(o0).toContainText('uniform over 256 values: 8.0 bits/dim', { timeout: 90_000 });
  await expect(o0).toContainText('s=0.001:  398.94 ->  -8.64 bits');
  await expect(o0).toContainText('s=0.001: 240038.56 bits');
  await expect(o0).toContainText('= 0.0022 bits/dim');
  const o1 = await runCell(1);
  await expect(o1).toContainText('1-D: 10.0', { timeout: 90_000 });
  await expect(o1).toContainText('axis-aligned: 26.0');
  await expect(o1).toContainText('tilted: 5.5359');
  await expect(o1).toContainText('shortcut: 5.5359');
    await expect(o1).toContainText('n=   50: mean');
  const txt = await o1.innerText();
  const vals = [...txt.matchAll(/mean ([0-9.]+)/g)].map((m) => Number(m[1]));
  expect(vals.length).toBe(3);
  expect(vals[0]).toBeGreaterThan(5 * vals[1]);
  expect(vals[1]).toBeGreaterThan(5 * vals[2]);
  const o2 = await runCell(2);
  await expect(o2).toContainText('confident and varied: 1.445', { timeout: 90_000 });
  await expect(o2).toContainText('precision: 1.0');
  await expect(o2).toContainText('recall:    0.5');
});

test('P8.15: update time of the widget under 4x CPU throttling', async ({ page }) => {
  const w = await open(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await ready(w);
  const ms = await page.evaluate(async () => {
    const out: number[] = [];
    const root = document.querySelector('[data-testid="me-root"]')!;
    const click = async (id: string) => {
      const btn = root.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
      const t0 = performance.now();
      btn.click();
      await new Promise((res) => requestAnimationFrame(res));
      out.push(performance.now() - t0);
    };
    for (const id of ['me-preset-shifted', 'me-preset-narrow', 'me-preset-dropped', 'me-preset-wide', 'me-preset-copy', 'me-preset-honest']) await click(id);
    return out;
  });
  console.log('P8.15 update times (ms, 4x throttle):', ms.map((x) => Math.round(x)).join(' '));
  expect(Math.max(...ms)).toBeLessThan(PHONE_MS);
});
