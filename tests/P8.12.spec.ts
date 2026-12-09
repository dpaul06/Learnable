import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import {
  velocityFlow, scoreDiff, driftPf, run, Study, slicedW1, onMode, straightness, normals, sampleData, abar, N_PROJ, STEP_CHOICES,
} from '../src/widgets/generative/flowMatchingFns';
import { mulberry32 } from '../src/widgets/probability/dice';
import { PHONE_MS } from './phone-budget';

const URL = '/generative/diffusion-transformers-and-flow-matching/';
const REF = JSON.parse(readFileSync('tests/data/P8.12-reference.json', 'utf8'));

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
  const w = page.locator('[data-testid="fm-root"]');
  await ready(w);
  return w;
}
const near = (a: number[] | Float64Array, b: number[], tol = 1e-9) => { for (let i = 0; i < b.length; i++) expect(Math.abs(a[i] - b[i])).toBeLessThan(tol); };

test('P8.12: the TypeScript fields match the NumPy reference', () => {
  for (const f of REF.fields) {
    near(velocityFlow(f.x[0], f.x[1], f.t) as Float64Array, f.flow);
    near(scoreDiff(f.x[0], f.x[1], f.u) as Float64Array, f.score, 1e-8);
    near(driftPf(f.x[0], f.x[1], f.u) as Float64Array, f.drift, 1e-8);
  }
  expect(abar(1)).toBeCloseTo(4.3e-5, 6);
  // the same start points as the Python mulberry32 + Box-Muller
  const st = normals(mulberry32(1 * 7919 + 13), 2 * 240);
  near(st.slice(0, 6), REF.start_seed1_first3.flat());
  near(sampleData(3, 4), REF.data_sample.flat());
  // Euler runs from five start points
  const st5 = Float64Array.from(REF.start5.flat());
  for (const m of ['pf', 'ddim', 'flow'] as const) {
    for (const n of [1, 2, 4, 8, 32]) {
      const r = run(m, st5, n);
      near(r.xs[n], REF.runs[m][String(n)].flat(), 1e-7);
    }
    expect(Math.abs(straightness(run(m, st5, 200)) - REF.straight5[m])).toBeLessThan(1e-6);
  }
  // metrics on a stored sample
  const ref = Float64Array.from(REF.metric.ref.flat());
  const rs: Float64Array[] = [];
  for (let j = 0; j < N_PROJ; j++) {
    const th = (Math.PI * j) / N_PROJ, c = Math.cos(th), s = Math.sin(th);
    const p = new Float64Array(ref.length / 2);
    for (let i = 0; i < p.length; i++) p[i] = ref[2 * i] * c + ref[2 * i + 1] * s;
    rs.push(p.sort());
  }
  const g = Float64Array.from(REF.metric.gen.flat());
  expect(Math.abs(slicedW1(g, rs) - REF.metric.sw)).toBeLessThan(1e-9);
  expect(onMode(g)).toBeCloseTo(REF.metric.onMode, 9);
});

test('P8.12: the numbers quoted on the page are what the engine and the Python reference compute', () => {
  const st = new Study(1);
  const r = st.runs(4);
  const pg = REF.page['1'];
  for (const m of ['pf', 'ddim', 'flow'] as const) {
    expect(Math.abs(slicedW1(r[m].xs[4]) - pg.n['4'][m].sw)).toBeLessThan(1e-6);
    expect(Math.abs(st.straight[m] - pg.straight[m])).toBeLessThan(1e-6);
  }
  const pct = (n: number, m: 'pf' | 'ddim' | 'flow') => Math.round(100 * onMode(st.runs(n)[m].xs[n]));
  expect([pct(1, 'flow'), pct(1, 'ddim'), pct(1, 'pf')]).toEqual([0, 0, 5]);
  expect([pct(2, 'flow'), pct(2, 'pf'), pct(2, 'ddim')]).toEqual([50, 13, 5]);
  expect([pct(4, 'flow'), pct(4, 'pf'), pct(4, 'ddim')]).toEqual([97, 52, 69]);
  expect(slicedW1(r.flow.xs[4])).toBeCloseTo(0.208, 3);
  expect(slicedW1(r.pf.xs[4])).toBeCloseTo(0.292, 3);
  expect(slicedW1(r.ddim.xs[4])).toBeCloseTo(0.287, 3);
  expect(st.straight.flow).toBeCloseTo(0.79, 2);
  // path length over straight distance, averaged over the 60 points of the 200-step solutions (quoted on the page)
  const ratio = (m: 'pf' | 'ddim' | 'flow') => {
    const xs = st.fine[m].xs, n = xs[0].length / 2;
    let tot = 0;
    for (let p = 0; p < n; p++) {
      let L = 0;
      for (let j = 0; j < 200; j++) L += Math.hypot(xs[j + 1][2 * p] - xs[j][2 * p], xs[j + 1][2 * p + 1] - xs[j][2 * p + 1]);
      tot += L / Math.hypot(xs[200][2 * p] - xs[0][2 * p], xs[200][2 * p + 1] - xs[0][2 * p + 1]);
    }
    return tot / n;
  };
  expect(ratio('flow')).toBeCloseTo(1.315, 3);
  expect(ratio('pf')).toBeCloseTo(1.225, 3);
  expect(ratio('ddim')).toBeCloseTo(1.232, 3);
  expect(st.straight.pf).toBeCloseTo(1.82, 2);
  for (const m of ['pf', 'ddim', 'flow'] as const) expect(pct(8, m)).toBeGreaterThanOrEqual(97);
  // one step of flow matching puts every point at the data mean (0.4 * -2.2 + 0.6 * 1.5, 0.3 * 1.8 - 0.3 * 1.8)
  const one = run('flow', st.start, 1).xs[1];
  expect(one[0]).toBeCloseTo(0.4 * -2.2 + 0.6 * 1.5, 9);
  expect(one[1]).toBeCloseTo(0, 9);
});

test('P8.12: the text quotes the numbers of the lesson', async ({ page }) => {
  await page.goto(URL);
  const body = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  for (const s of ['118.64', '29.05', '7.39', '2.27', '9.62', '3.22', '137.6', '268,435,456', '0.360', '0.690', '1.099', '0.055', '1.302', '0.840', '0.113', '0.208', '0.79', '1.82', '1.315', '1.225', '35.24', '19.47', '118.38']) {
    expect(body, s).toContain(s);
  }
});

test('P8.12: methods, steps, Step, Reset, New noise and the table', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(w).toHaveAttribute('data-method', 'flow');
  await expect(w).toHaveAttribute('data-n', '4');
  await expect(w).toHaveAttribute('data-j', '4');
  const st = new Study(1);
  const r4 = st.runs(4);
  await expect(t(w, 'fm-sw-flow')).toHaveText(slicedW1(r4.flow.xs[4]).toFixed(3));
  await expect(t(w, 'fm-on-pf')).toHaveText(`${Math.round(100 * onMode(r4.pf.xs[4]))}%`);
  await expect(t(w, 'fm-s-flow')).toHaveText(st.straight.flow.toFixed(2));
  await ready(w);
  await t(w, 'fm-m-pf').click();
  await expect(w).toHaveAttribute('data-method', 'pf');
  await expect(t(w, 'fm-m-pf')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'fm-m-flow')).toHaveAttribute('aria-pressed', 'false');
  await expect(w).toHaveAttribute('data-straight', st.straight.pf.toFixed(3));
  // steps slider
  await w.getByLabel('Euler steps').fill('0');
  await expect(w).toHaveAttribute('data-n', String(STEP_CHOICES[0]));
  await expect(w).toHaveAttribute('data-j', '1');
  await expect(t(w, 'fm-status')).toContainText('1 step');
  await w.getByLabel('Euler steps').fill('3');
  await expect(w).toHaveAttribute('data-n', '8');
  await t(w, 'fm-reset').click();
  await expect(w).toHaveAttribute('data-j', '0');
  await t(w, 'fm-step').click();
  await expect(w).toHaveAttribute('data-j', '1');
  await expect(t(w, 'fm-status')).toContainText('step 1 of 8');
  for (let i = 0; i < 7; i++) await t(w, 'fm-step').click();
  await expect(w).toHaveAttribute('data-j', '8');
  await expect(t(w, 'fm-status')).toContainText('Enough steps');
  // few steps: the status says so
  await w.getByLabel('Euler steps').fill('1');
  await expect(t(w, 'fm-status')).toContainText('too big for this path');
  await t(w, 'fm-m-flow').click();
  await w.getByLabel('Euler steps').fill('1');
  await expect(t(w, 'fm-status')).toContainText('Too few steps');
  await t(w, 'fm-new').click();
  await expect(w).toHaveAttribute('data-seed', '2');
  const st2 = new Study(2);
  await expect(t(w, 'fm-sw-flow')).toHaveText(slicedW1(st2.runs(2).flow.xs[2]).toFixed(3));
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity|∞/);
  expect(errors).toEqual([]);
});

test('P8.12: Play works and Lite Mode has no Play', async ({ page }) => {
  const w = await open(page);
  await ready(w);
  await w.getByLabel('Euler steps').fill('3');
  await t(w, 'fm-reset').click();
  await t(w, 'fm-play').click();
  await expect(w).toHaveAttribute('data-playing', 'true');
  await expect.poll(async () => num(w, 'data-j')).toBeGreaterThan(1);
  await t(w, 'fm-play').click();
  const j0 = await num(w, 'data-j');
  await page.waitForTimeout(600);
  expect(await num(w, 'data-j')).toBe(j0);
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
  await expect(t(w, 'fm-play')).toBeDisabled();
  await t(w, 'fm-reset').click();
  await t(w, 'fm-step').click();
  await expect(w).toHaveAttribute('data-j', '1');
  await expect(w).toContainText('no Play');
});

test('P8.12: the patch widget does the arithmetic', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('[data-testid="dpf-root"]');
  await ready(w);
  await expect(t(w, 'dpf-tokens')).toHaveText('64');
  for (const [p, tokens, numbers, attn, gf] of [[2, '256', '16', '65,536', '118.64'], [4, '64', '64', '4,096', '29.05'], [8, '16', '256', '256', '7.39']] as const) {
    await t(w, `dpf-p-${p}`).click();
    await expect(t(w, `dpf-p-${p}`)).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'dpf-tokens')).toHaveText(tokens);
    await expect(t(w, 'dpf-numbers')).toHaveText(numbers);
    await expect(t(w, 'dpf-attn')).toHaveText(attn);
    await expect(t(w, 'dpf-gflops')).toContainText(gf);
    await expect(w.locator('svg rect.patch')).toHaveCount(Number(tokens));
  }
});

test('P8.12: widgets fit at 360 px, keyboard works, labels do not overlap, code blocks fit', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  const box = await w.locator('svg[role="img"]').first().boundingBox();
  expect(box!.width).toBeLessThanOrEqual(326);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await ready(w);
  await t(w, 'fm-m-ddim').focus();
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-method', 'ddim');
  await t(w, 'fm-reset').focus();
  await page.keyboard.press('Enter');
  await t(w, 'fm-step').focus();
  await page.keyboard.press('Space');
  await expect(w).toHaveAttribute('data-j', '1');
  // the table fits
  const tb = await t(w, 'fm-table').boundingBox();
  expect(tb!.width).toBeLessThanOrEqual(326);
  expect(await t(w, 'fm-table').evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  for (const theme of ['light', 'dark']) {
    await page.evaluate((th) => { document.documentElement.dataset.theme = th; }, theme);
    for (const root of ['[data-testid="fm-root"]', '[data-testid="dpf-root"]', 'svg[aria-label^="One DiT block"]', 'svg[aria-label^="One noise point"]']) {
      const loc = page.locator(root).first();
      await loc.scrollIntoViewIfNeeded();
      const boxes = await loc.locator('svg text, text').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, s: e.textContent }; }));
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        expect(ox > 0.5 && oy > 0.5, `${a.s} / ${b.s}`).toBe(false);
      }
    }
  }
  // text of the block diagram stays inside its boxes
  const dia = page.locator('svg[aria-label^="One DiT block"]');
  const sv = await dia.boundingBox();
  for (const b of await dia.locator('text').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, s: e.textContent }; }))) {
    expect(b.l, b.s ?? '').toBeGreaterThanOrEqual(sv!.x - 1);
    expect(b.r, b.s ?? '').toBeLessThanOrEqual(sv!.x + sv!.width + 1);
  }
  await page.getByRole('tab', { name: 'Code' }).first().click();
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
  for (const pr of await page.locator('pre').all()) {
    await pr.scrollIntoViewIfNeeded();
    const ok = await pr.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
    expect(ok, (await pr.innerText()).slice(0, 40)).toBe(true);
  }
});

test('P8.12: Python cells print the numbers of the lesson', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  const runCell = async (i: number) => {
    await ready(runners.nth(i));
    await runners.nth(i).getByRole('button', { name: /Run/ }).click();
    return runners.nth(i).locator('.runner-out');
  };
  await expect(await runCell(0)).toContainText('p=2: 118.38 (paper 118.64)', { timeout: 90_000 });
  await expect(await runCell(1)).toContainText('1  0.840 1.00 | 0.561 0.51', { timeout: 90_000 });
});

test('P8.12: update time of the widget under 4x CPU throttling', async ({ page }) => {
  const w = await open(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await ready(w);
  const ms = await page.evaluate(async () => {
    const out: number[] = [];
    const root = document.querySelector('[data-testid="fm-root"]')!;
    const click = async (el: Element) => {
      const t0 = performance.now();
      (el as HTMLButtonElement).click();
      await new Promise((res) => requestAnimationFrame(res));
      out.push(performance.now() - t0);
    };
    const slider = root.querySelector('input[type="range"]') as HTMLInputElement;
    const setSteps = async (v: number) => {
      const t0 = performance.now();
      slider.value = String(v);
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((res) => requestAnimationFrame(res));
      out.push(performance.now() - t0);
    };
    await setSteps(5); // 100 steps, the slowest case
    await click(root.querySelector('[data-testid="fm-m-pf"]')!);
    await click(root.querySelector('[data-testid="fm-m-ddim"]')!);
    await click(root.querySelector('[data-testid="fm-new"]')!); // new seed: fine solutions of 3 methods
    await click(root.querySelector('[data-testid="fm-reset"]')!);
    await click(root.querySelector('[data-testid="fm-step"]')!);
    await setSteps(0);
    return out;
  });
  console.log('P8.12 update times (ms, 4x throttle):', ms.map((x) => Math.round(x)).join(' '));
  expect(Math.max(...ms)).toBeLessThan(PHONE_MS);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});
