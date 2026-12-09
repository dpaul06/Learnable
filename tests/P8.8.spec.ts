import { test, expect, type Page, type Locator } from '@playwright/test';
import { REFS, netEps, exactEps, Sampler, samplerStats, forwardChain, forwardStats, abar, ABAR_T, T } from '../src/widgets/generative/ddpmFns';
import { PHONE_MS } from './phone-budget';

const URL = '/generative/ddpm-the-math/';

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
  const w = page.locator('[data-testid="dp-root"]');
  await ready(w);
  return w;
}

test('P8.8: the TypeScript predictors match the stored PyTorch and NumPy references', () => {
  for (const r of REFS) {
    const n = netEps(r.x[0], r.x[1], r.t) as Float64Array;
    const e = exactEps(r.x[0], r.x[1], r.t) as Float64Array;
    for (let c = 0; c < 2; c++) {
      expect(Math.abs(n[c] - r.net[c])).toBeLessThan(2e-6);
      expect(Math.abs(e[c] - r.exact[c])).toBeLessThan(2e-6);
    }
  }
  expect(ABAR_T).toBeCloseTo(2.04e-5, 7);
  expect(abar(50)).toBeCloseTo(0.0742, 4);
});

test('P8.8: the page quotes what the engine computes', () => {
  const st = forwardChain(7);
  for (let k = 0; k <= T; k += 10) {
    const f = forwardStats(st, k);
    expect(Math.abs(f.meanSq - f.meanSqData)).toBeLessThan(0.1);
    if (k > 0) expect(Math.abs(f.spread - f.sqrtOneMinus)).toBeLessThan(0.06);
  }
  const run = (den: 'exact' | 'network', noise: boolean) => {
    const s = new Sampler(1); s.denoiser = den; s.noise = noise;
    while (s.step());
    return samplerStats(s.x);
  };
  const ex = run('exact', true), nw = run('network', true);
  expect(ex.nearest).toBeCloseTo(0.016, 3);
  expect(nw.nearest).toBeCloseTo(0.064, 3);
  expect(ex.spread).toBeGreaterThan(0.9);
  expect(run('exact', false).spread).toBeCloseTo(0.048, 2);
  expect(run('network', false).spread).toBeCloseTo(0.016, 2);
  const a = new Sampler(1), b = new Sampler(1);
  for (let i = 0; i < 20; i++) { a.step(); b.step(); }
  expect(Array.from(a.x)).toEqual(Array.from(b.x));
});

test('P8.8: the text quotes the numbers of the lesson', async ({ page }) => {
  await page.goto(URL);
  const body = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  for (const s of ['11.05', '0.8374', '0.0714', '1.1131', '1.0332', '0.2112', '0.1934', '0.4464', '0.6077', '1.1136', '181.7', '3.17', '9.46', '13.51', '7.67', '17 seconds']) {
    expect(body, s).toContain(s);
  }
});

test('P8.8: forward and reverse views, controls and readouts', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(w).toHaveAttribute('data-mode', 'forward');
  await expect(w).toHaveAttribute('data-t', '0');
  await ready(w);
  await t(w, 'dp-fstep').click();
  await expect(w).toHaveAttribute('data-t', '1');
  await w.getByLabel('Step t').fill('50');
  await expect(w).toHaveAttribute('data-t', '50');
  await expect(t(w, 'dp-sa')).toHaveText('0.272');
  const f = forwardStats(forwardChain(7), 50);
  await expect(t(w, 'dp-measured')).toHaveText(f.spread.toFixed(3));
  await w.getByLabel('Step t').fill('100');
  await expect(t(w, 'dp-status')).toContainText('only noise is left');
  await t(w, 'dp-freset').click();
  await expect(w).toHaveAttribute('data-t', '0');

  await t(w, 'dp-mode-reverse').click();
  await expect(w).toHaveAttribute('data-mode', 'reverse');
  await expect(t(w, 'dp-mode-reverse')).toHaveAttribute('aria-pressed', 'true');
  await expect(w).toHaveAttribute('data-t', '100');
  await ready(w);
  await t(w, 'dp-step').click();
  await expect(w).toHaveAttribute('data-t', '99');
  await t(w, 'dp-step5').click();
  await expect(w).toHaveAttribute('data-t', '94');
  await t(w, 'dp-reset').click();
  await expect(w).toHaveAttribute('data-t', '100');
  // 100 steps by clicking Step x5 twenty times (the engine's numbers appear on the page)
  await page.evaluate(() => { const b = document.querySelector('[data-testid="dp-step5"]') as HTMLButtonElement; for (let i = 0; i < 20; i++) b.click(); });
  await expect(w).toHaveAttribute('data-t', '0');
  const s = new Sampler(1);
  while (s.step());
  const e = samplerStats(s.x);
  await expect(t(w, 'dp-nearest')).toHaveText(e.nearest.toFixed(3));
  await expect(t(w, 'dp-status')).toContainText('sit on the 200 training points');
  // trained network
  await t(w, 'dp-reset').click();
  await t(w, 'dp-den-network').click();
  await expect(w).toHaveAttribute('data-denoiser', 'network');
  await page.evaluate(() => { const b = document.querySelector('[data-testid="dp-step5"]') as HTMLButtonElement; for (let i = 0; i < 20; i++) b.click(); });
  await expect(t(w, 'dp-status')).toContainText('smoothed between them');
  // fresh noise off
  await t(w, 'dp-reset').click();
  await t(w, 'dp-noise-off').click();
  await expect(w).toHaveAttribute('data-noise', 'false');
  await page.evaluate(() => { const b = document.querySelector('[data-testid="dp-step5"]') as HTMLButtonElement; for (let i = 0; i < 20; i++) b.click(); });
  await expect(t(w, 'dp-status')).toContainText('collapsed');
  expect(await num(w, 'data-spread')).toBeLessThan(0.1);
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity|∞/);
  expect(errors).toEqual([]);
});

test('P8.8: Play works and Lite Mode has no Play', async ({ page }) => {
  const w = await open(page);
  await ready(w);
  await t(w, 'dp-mode-reverse').click();
  await t(w, 'dp-play').click();
  await expect(w).toHaveAttribute('data-playing', 'true');
  await expect.poll(async () => num(w, 'data-t')).toBeLessThan(95);
  await t(w, 'dp-play').click();
  const t0 = await num(w, 'data-t');
  await page.waitForTimeout(200);
  expect(await num(w, 'data-t')).toBe(t0);
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
  await expect(t(w, 'dp-play')).toBeDisabled();
  await t(w, 'dp-step').click();
  await expect(w).toHaveAttribute('data-t', String(t0 - 1));
  await expect(w).toContainText('no Play');
});

test('P8.8: widget fits at 360 px, keyboard works, labels do not overlap, code blocks fit', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  const box = await w.locator('svg[role="img"]').first().boundingBox();
  expect(box!.width).toBeLessThanOrEqual(326);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await ready(w);
  await t(w, 'dp-mode-reverse').click();
  await t(w, 'dp-step').focus();
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-t', '99');
  await page.keyboard.press('Space');
  await expect(w).toHaveAttribute('data-t', '98');
  for (const theme of ['light', 'dark']) {
    await page.evaluate((th) => { document.documentElement.dataset.theme = th; }, theme);
    const boxes = await w.locator('svg text').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, s: e.textContent }; }));
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      expect(ox > 0.5 && oy > 0.5, `${a.s} / ${b.s}`).toBe(false);
    }
  }
  const pre = page.locator('pre').filter({ hasText: 'Eq. 11 = Eq. 7' }).first();
  await page.getByRole('tab', { name: 'Code' }).first().click();
  await pre.scrollIntoViewIfNeeded();
  expect(await pre.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  for (const pr of await page.locator('pre').filter({ hasText: 'Algorithm' }).all()) {
    expect(await pr.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
});

test('P8.8: Python cells print the numbers of the lesson', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
  const runners = page.locator('.runner');
  const runCell = async (i: number) => {
    await ready(runners.nth(i));
    await runners.nth(i).getByRole('button', { name: /Run/ }).click();
    return runners.nth(i).locator('.runner-out');
  };
  await expect(await runCell(0)).toContainText('abar_T = 4.04e-05', { timeout: 90_000 });
  await expect(await runCell(1)).toContainText('grid mean 0.8374  Eq.7 0.8374', { timeout: 90_000 });
  await expect(await runCell(2)).toContainText('KL formula: 0.21124', { timeout: 90_000 });
  await expect(await runCell(3)).toContainText('t=1000: 1.006 | 0.000', { timeout: 90_000 });
});

test('P8.8: update time of the widget under 4x CPU throttling', async ({ page }) => {
  const w = await open(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await ready(w);
  const ms = await page.evaluate(async () => {
    const out: number[] = [];
    const root = document.querySelector('[data-testid="dp-root"]')!;
    const click = async (id: string) => {
      const btn = root.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
      const t0 = performance.now();
      btn.click();
      await new Promise((res) => requestAnimationFrame(res));
      out.push(performance.now() - t0);
    };
    for (const id of ['dp-fstep', 'dp-mode-reverse', 'dp-step', 'dp-step5', 'dp-den-network', 'dp-step', 'dp-step5', 'dp-noise-off', 'dp-step5', 'dp-reset']) await click(id);
    return out;
  });
  console.log('P8.8 update times (ms, 4x throttle):', ms.map((x) => Math.round(x)).join(' '));
  expect(Math.max(...ms)).toBeLessThan(PHONE_MS);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});
