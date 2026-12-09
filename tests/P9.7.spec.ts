import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { runAc, AC_DEFAULTS, vStarStart } from '../src/widgets/rl/acFns';
import { lClip, slope, region, gae } from '../src/widgets/rl/ppoFns';
import { PHONE_MS } from './phone-budget';

const URL = '/rl/actor-critic-and-ppo/';
const REF = JSON.parse(readFileSync('tests/data/P9.7-reference.json', 'utf8'));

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
const ppo = (page: Page) => page.locator('[data-testid="ppo-root"]');
const acw = (page: Page) => page.locator('[data-testid="ac-root"]');
const setRange = (w: Locator, n: number, v: number) => w.locator('input[type="range"]').nth(n).fill(String(v));

test('P9.7: the actor-critic and REINFORCE agents match the NumPy reference', () => {
  for (const [key, r] of Object.entries(REF.traces) as [string, any][]) {
    const got = runAc(r.algo, r.seed, { ...AC_DEFAULTS, alphaTheta: r.alphaTheta, alphaW: r.alphaW, slip: r.slip }, r.episodes);
    expect(got.length).toBe(r.returns.length);
    got.forEach((g, i) => expect(g, `${key} episode ${i}`).toBeCloseTo(r.returns[i], 10));
  }
  // the 20-seed summary of the widget defaults
  const ref = REF.summaries['slip0.2_aw0.1_ath0.5'];
  for (const algo of ['reinforce', 'ac'] as const) {
    const per = Array.from({ length: 20 }, (_, k) => {
      const x = runAc(algo, k + 1, AC_DEFAULTS);
      return x.slice(-50).reduce((a, b) => a + b, 0) / 50;
    });
    expect(per.reduce((a, b) => a + b, 0) / 20).toBeCloseTo(ref[algo].last, 8);
  }
  expect(vStarStart(0, 0.9)).toBeCloseTo(REF.vstar.slip0, 10);
  expect(vStarStart(0.2, 0.9)).toBeCloseTo(REF.vstar['slip0.2'], 10);
});

test('P9.7: the clipped objective, its slope and GAE', () => {
  for (const [k, v] of Object.entries(REF.clip) as [string, number][]) {
    const [r, A] = k.split('_').map(Number);
    expect(lClip(r, A, 0.2)).toBeCloseTo(v, 12);
  }
  expect(lClip(1.5, 2, 0.2)).toBeCloseTo(2.4, 12);
  expect(slope(1.5, 2, 0.2)).toBe(0);
  expect(slope(0.5, 2, 0.2)).toBe(2);
  expect(slope(0.5, -2, 0.2)).toBe(0);
  expect(slope(1.5, -2, 0.2)).toBe(-2);
  expect(region(1.5, -2, 0.2)).toBe('undo');
  expect(region(1.5, 2, 0.2)).toBe('flat');
  expect(region(1.1, 2, 0.2)).toBe('inside');
  const g1 = gae([0, 0, 0, 1], [0.5, 0.7, 0.8, 0.9], 0, 0.9, 1).adv;
  [0.229, 0.11, 0.1, 0.1].forEach((x, i) => expect(g1[i]).toBeCloseTo(x, 12));
  const g5 = gae([0, 0, 0, 1], [0.5, 0.7, 0.8, 0.9], 0, 0.9, 0.5).adv;
  [0.15, 0.045, 0.055, 0.1].forEach((x, i) => expect(g5[i]).toBeCloseTo(x, 2));
  const g0 = gae([1, 0, 2], [1, 0.5, 1], 0, 0.9, 1).adv;
  expect(g0[0]).toBeCloseTo(1.62, 12);
});

test('P9.7: the clip plot shows the flat regions and the gradient step stops at the edge', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = ppo(page);
  await ready(w);
  await expect(w).toHaveAttribute('data-region', 'inside');
  await expect(t(w, 'ppo-slope')).toHaveText('1');
  for (let i = 0; i < 12; i++) await t(w, 'ppo-step').click();
  const r = +((await w.getAttribute('data-r')) as string);
  expect(r).toBeGreaterThan(1.2);
  expect(r).toBeLessThan(1.31);
  await expect(w).toHaveAttribute('data-slope', '0.000000');
  await expect(w).toHaveAttribute('data-region', 'flat');
  await expect(t(w, 'ppo-status')).toContainText('slope is 0');
  await expect(t(w, 'ppo-band')).toBeVisible();
  // negative advantage: the same r is now on the "undo" side and the gradient flows
  await setRange(w, 0, -1);
  await expect(w).toHaveAttribute('data-region', 'undo');
  await expect(w).toHaveAttribute('data-slope', '-1.000000');
  await expect(t(w, 'ppo-status')).toContainText('pushes r back down');
  for (let i = 0; i < 40; i++) await t(w, 'ppo-step').click();
  const r2 = +((await w.getAttribute('data-r')) as string);
  expect(r2).toBeLessThan(0.8);
  expect(r2).toBeGreaterThan(0.69);
  await expect(w).toHaveAttribute('data-region', 'flat');
  // epsilon moves the band; reset
  await setRange(w, 1, 0.5);
  await expect(w).toHaveAttribute('data-eps', '0.5');
  await t(w, 'ppo-reset').click();
  await expect(w).toHaveAttribute('data-r', '1.000000');
  // advantage 0 is flat everywhere, no NaN
  await setRange(w, 0, 0);
  await expect(t(w, 'ppo-status')).toContainText('advantage is 0');
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P9.7: the race fills in seed by seed and matches the reference', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = acw(page);
  await ready(w);
  await expect(w).toHaveAttribute('data-done', '20', { timeout: 30_000 });
  const ref = REF.summaries['slip0.2_aw0.1_ath0.5'];
  expect(+((await w.getAttribute('data-last-a')) as string)).toBeCloseTo(ref.ac.last, 5);
  expect(+((await w.getAttribute('data-last-r')) as string)).toBeCloseTo(ref.reinforce.last, 5);
  expect(+((await w.getAttribute('data-first-a')) as string)).toBeCloseTo(ref.ac.first, 5);
  await expect(t(w, 'ac-last-a')).toContainText('0.398 ± 0.005');
  await expect(t(w, 'ac-last-r')).toContainText('0.357 ± 0.013');
  // slip off and a slow critic: the numbers of the text
  await t(w, 'ac-slip').click();
  await setRange(w, 0, 0.5);
  await setRange(w, 1, 0.5);
  await expect(w).toHaveAttribute('data-done', '20', { timeout: 30_000 });
  const r2 = REF.summaries['slip0.0_aw0.5_ath0.5'];
  expect(+((await w.getAttribute('data-first-a')) as string)).toBeCloseTo(r2.ac.first, 5);
  expect(+((await w.getAttribute('data-first-r')) as string)).toBeCloseTo(r2.reinforce.first, 5);
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P9.7: widgets fit a phone and use no animation', async ({ page }, info) => {
  await page.goto(URL);
  for (const w of [ppo(page), acw(page)]) {
    await ready(w);
    const box = await w.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  }
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
  // Lite Mode: nothing to switch off, the widgets still work
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
  await t(ppo(page), 'ppo-step').click();
  await expect(ppo(page)).toHaveAttribute('data-r', '1.100000');
  if (info.project.name === 'phone') {
    const svgW = await t(acw(page), 'ac-chart').evaluate((e) => e.getBoundingClientRect().width);
    expect(svgW).toBeLessThanOrEqual(360);
  }
});

test('P9.7: widget updates stay under 300 ms at 4x CPU throttling', async ({ page }) => {
  await page.goto(URL);
  const w = ppo(page);
  await ready(w);
  await ready(acw(page));
  await expect(acw(page)).toHaveAttribute('data-done', '20', { timeout: 30_000 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const worst = await page.evaluate(async () => {
    const root = document.querySelector('[data-testid="ppo-root"]') as HTMLElement;
    const btn = root.querySelector('[data-testid="ppo-step"]') as HTMLButtonElement;
    let worstMs = 0;
    for (let i = 0; i < 10; i++) {
      const t0 = performance.now();
      btn.click();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      worstMs = Math.max(worstMs, performance.now() - t0);
    }
    return worstMs;
  });
  console.log('P9.7 clip plot step at 4x throttle:', Math.round(worst), 'ms');
  expect(worst).toBeLessThan(PHONE_MS);
  // the race: longest frame gap while the 20 seeds run again
  const gap = await page.evaluate(async () => {
    const root = document.querySelector('[data-testid="ac-root"]') as HTMLElement;
    (root.querySelector('[data-testid="ac-run"]') as HTMLButtonElement).click();
    const gaps: number[] = [];
    let last = performance.now();
    await new Promise<void>((res) => {
      const f = () => {
        const n = performance.now(); gaps.push(n - last); last = n;
        if (root.getAttribute('data-done') !== '20' || gaps.length < 5) requestAnimationFrame(f); else res();
      };
      requestAnimationFrame(f);
    });
    return { max: Math.max(...gaps.slice(1)), n: gaps.length, total: gaps.reduce((a, b) => a + b, 0) };
  });
  console.log('P9.7 race at 4x throttle: longest frame gap', Math.round(gap.max), 'ms, all 20 seeds in', Math.round(gap.total), 'ms');
  expect(gap.max).toBeLessThan(PHONE_MS);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});

test('P9.7: the Python cells give the outputs shown on the page', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide and NumPy from a CDN; set NETWORK_TESTS=1 to run.');
  test.setTimeout(300_000);
  await page.goto(URL);
  const runners = page.locator('[data-testid="rl-runner"]');
  await expect(runners).toHaveCount(3);
  for (let i = 0; i < 3; i++) {
    const r = runners.nth(i);
    await ready(r);
    const expected = ((await r.locator('.expected-out').textContent()) ?? '').trim();
    const t0 = Date.now();
    await r.getByRole('button', { name: /Run/ }).click();
    await expect(r.locator('.runner-out')).toContainText(expected.split('\n')[0], { timeout: 180_000 });
    await expect(r.getByRole('button', { name: /Run/ })).toBeEnabled({ timeout: 180_000 });
    const got = ((await r.locator('.runner-out').textContent()) ?? '').trim();
    console.log(`P9.7 cell ${i + 1} ran in ${Date.now() - t0} ms`);
    expect(got).toBe(expected);
  }
});

test('P9.7: the stored cell outputs equal the reference run, and the text promises are on the page', async ({ page }) => {
  await page.goto(URL);
  const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  for (const k of ['gae', 'bv', 'ppo']) {
    const firstLine = REF.cells[k].split('\n')[0].trim();
    expect(text).toContain(firstLine.replace(/\s+/g, ' '));
  }
  for (const s of ['TD error', 'advantage', 'GAE', 'A2C', 'A3C', 'entropy', 'clipped', 'Algorithm 1', 'P9.9', 'P9.11']) expect(text).toContain(s);
  await expect(page.locator('details', { hasText: 'Proof that the TD error estimates the advantage' })).toHaveCount(1);
  await expect(page.locator('details', { hasText: 'GAE as a weighted average' })).toHaveCount(1);
  await expect(page.locator('details', { hasText: 'TRPO' })).toHaveCount(1);
  await expect(page.locator('details', { hasText: 'off-policy actor-critics' })).toHaveCount(1);
});
