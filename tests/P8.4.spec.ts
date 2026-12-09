import { test, expect, type Page, type Locator } from '@playwright/test';
import { ToyGan, X_LO, X_HI, realPdf } from '../src/widgets/generative/ganToyFns';
import { PHONE_MS } from './phone-budget';

const URL = '/generative/gans/';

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
  const w = page.locator('[data-testid="gt-root"]');
  await ready(w);
  return w;
}

function stats(g: ToyGan) {
  const s = g.samples();
  let mean = 0;
  for (const v of s) mean += v;
  mean /= s.length;
  let v2 = 0, off = 0, left = 0, inside = 0;
  for (const v of s) {
    v2 += (v - mean) ** 2;
    if (v < X_LO || v > X_HI) off++;
    else { inside++; if (v < 0) left++; }
  }
  return { sd: Math.sqrt(v2 / s.length), off: off / s.length, left: inside ? left / inside : 0, mean };
}
const run = (g: ToyGan, n: number) => { for (let i = 0; i < n; i++) g.iterate(); };

test('P8.4: the engine is deterministic and the real density is a proper mixture', () => {
  const a = new ToyGan({ lrD: 0.003, lrG: 0.003, k: 1, saturating: false, seed: 1 });
  const b = new ToyGan({ lrD: 0.003, lrG: 0.003, k: 1, saturating: false, seed: 1 });
  run(a, 50); run(b, 50);
  expect(Array.from(a.samples())).toEqual(Array.from(b.samples()));
  const c = new ToyGan({ lrD: 0.003, lrG: 0.003, k: 1, saturating: false, seed: 2 });
  run(c, 50);
  expect(Array.from(c.samples())).not.toEqual(Array.from(a.samples()));
  let area = 0;
  for (let x = -6; x < 6; x += 0.001) area += realPdf(x) * 0.001;
  expect(area).toBeCloseTo(1, 3);
  const g = new ToyGan({ lrD: 0.003, lrG: 0.003, k: 1, saturating: false, seed: 1 });
  expect(g.last.dLoss).toBeCloseTo(2 * Math.LN2, 6); // the stored start value is 2 ln 2
});

test('P8.4: the three presets do what the lesson says', () => {
  // works: both peaks, about half on each side, D close to 0.5
  const w = new ToyGan({ lrD: 0.003, lrG: 0.003, k: 1, saturating: false, seed: 1 });
  run(w, 1000);
  const sw = stats(w);
  expect(sw.sd).toBeGreaterThan(1.3);
  expect(sw.sd).toBeLessThan(1.8);
  expect(sw.left).toBeGreaterThan(0.4);
  expect(sw.left).toBeLessThan(0.6);
  expect(w.means().dReal).toBeGreaterThan(0.45);
  expect(w.means().dReal).toBeLessThan(0.55);
  expect(w.means().dFake).toBeGreaterThan(0.45);
  expect(w.means().dFake).toBeLessThan(0.55);
  // mode collapse: one narrow spike, then a recovery when D learns faster
  const c = new ToyGan({ lrD: 0.0005, lrG: 0.01, k: 1, saturating: false, seed: 2 });
  run(c, 50);
  expect(stats(c).sd).toBeLessThan(0.3);
  run(c, 950);
  expect(stats(c).sd).toBeLessThan(0.1);
  c.s.lrD = 0.005;
  run(c, 500);
  const rc = stats(c);
  expect(rc.sd).toBeGreaterThan(1.2);
  expect(rc.left).toBeGreaterThan(0.3);
  expect(rc.left).toBeLessThan(0.7);
  // rates too large: at some step in the first 400 most samples are off the plot, and later G is back
  const r = new ToyGan({ lrD: 0.1, lrG: 0.1, k: 1, saturating: false, seed: 6 });
  let worst = 0;
  for (let i = 0; i < 400; i++) { r.iterate(); if (i % 10 === 9) worst = Math.max(worst, stats(r).off); }
  expect(worst).toBeGreaterThan(0.8);
  run(r, 200);
  expect(stats(r).off).toBeLessThan(0.1);
});

test('P8.4: the text quotes the numbers of the lesson', async ({ page }) => {
  await page.goto(URL);
  const body = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  for (const s of ['0.3368', '0.1114', '−0.7126', '−1.1635', '−1.3863', '1.645', '0.976', '1.026', '0.018', '0.119', '0.881', '0.982', '−0.2249', '−0.3285', '99', '−4.595']) {
    expect(body, s).toContain(s);
  }
  expect(body).toContain('Helvetica scenario');
  expect(body).toContain('toy, trained live');
});

test('P8.4: presets, steps and readouts', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(w).toHaveAttribute('data-step', '0');
  await expect(t(w, 'gt-preset-works')).toHaveAttribute('aria-pressed', 'true');
  await ready(w);
  await t(w, 'gt-step').click();
  await expect(w).toHaveAttribute('data-step', '1');
  await t(w, 'gt-100').click();
  await expect(w).toHaveAttribute('data-step', '101');
  await t(w, 'gt-100').click();
  await expect(w).toHaveAttribute('data-step', '201');
  await t(w, 'gt-100').click();
  await expect(w).toHaveAttribute('data-step', '301');
  // the page's numbers equal the engine's numbers for the same settings
  const g = new ToyGan({ lrD: 0.003, lrG: 0.003, k: 1, saturating: false, seed: 1 });
  run(g, 301);
  expect(await num(w, 'data-sd')).toBeCloseTo(stats(g).sd, 2);
  expect(await num(w, 'data-dreal')).toBeCloseTo(g.means().dReal, 2);
  await expect(t(w, 'gt-sd')).toHaveText(stats(g).sd.toFixed(2));

  await ready(w);
  await t(w, 'gt-preset-collapse').click();
  await expect(t(w, 'gt-preset-collapse')).toHaveAttribute('aria-pressed', 'true');
  await expect(w).toHaveAttribute('data-step', '0');
  await expect(w).toHaveAttribute('data-lrd', '0.0005');
  await expect(w).toHaveAttribute('data-lrg', '0.01');
  await expect(w).toHaveAttribute('data-seed', '2');
  await t(w, 'gt-100').click();
  await expect(w).toHaveAttribute('data-step', '100');
  expect(await num(w, 'data-sd')).toBeLessThan(0.3);
  await expect(t(w, 'gt-status')).toContainText('Mode collapse');
  // changing a slider keeps the step count and clears the preset highlight
  await w.getByLabel('D learning rate').fill('8');
  await expect(w).toHaveAttribute('data-lrd', '0.05');
  await expect(w).toHaveAttribute('data-step', '100');
  await expect(t(w, 'gt-preset-collapse')).toHaveAttribute('aria-pressed', 'false');
  await t(w, 'gt-k-5').click();
  await expect(w).toHaveAttribute('data-k', '5');
  await t(w, 'gt-reset').click();
  await expect(w).toHaveAttribute('data-step', '0');

  await ready(w);
  await t(w, 'gt-preset-wild').click();
  for (let i = 1; i <= 3; i++) { await t(w, 'gt-100').click(); await expect(w).toHaveAttribute('data-step', String(100 * i)); }
  await page.evaluate(() => { const b = document.querySelector('[data-testid="gt-step"]') as HTMLButtonElement; for (let i = 0; i < 80; i++) b.click(); });
  await expect(w).toHaveAttribute('data-step', '380');
  expect(await num(w, 'data-off')).toBeGreaterThan(0.8);
  await expect(t(w, 'gt-sd')).toHaveText('n/a'); // more than half of the samples are off the plot, so no spread is shown
  await expect(t(w, 'gt-status')).toContainText('outside the plot');
  expect(errors).toEqual([]);
});

test('P8.4: play and pause, and Lite Mode has no autoplay', async ({ page }) => {
  const w = await open(page);
  await ready(w);
  await t(w, 'gt-play').click();
  await expect(w).toHaveAttribute('data-playing', 'true');
  await expect.poll(async () => num(w, 'data-step')).toBeGreaterThan(20);
  await t(w, 'gt-play').click();
  await expect(w).toHaveAttribute('data-playing', 'false');
  const s0 = await num(w, 'data-step');
  await page.waitForTimeout(150);
  expect(await num(w, 'data-step')).toBe(s0);
  await page.evaluate(() => {
    document.documentElement.dataset.lite = 'true';
    window.dispatchEvent(new Event('lml-lite-change'));
  });
  await expect(t(w, 'gt-play')).toBeDisabled();
  await t(w, 'gt-step').click();
  await expect(w).toHaveAttribute('data-step', String(s0 + 1));
  await expect(w).toContainText('no autoplay');
});

test('P8.4: widget fits at 360 px, keyboard works, code blocks fit', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  for (const svg of await w.locator('svg[role="img"]').all()) {
    const box = await svg.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(326);
  }
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(0);
  const scale = await w.locator('svg[role="img"]').first().evaluate((el) => (el as SVGSVGElement).getBoundingClientRect().width / 320);
  expect(scale).toBeGreaterThan(0.9);
  // keyboard: focus the Step button and press Enter and Space
  await ready(w);
  await t(w, 'gt-step').focus();
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-step', '1');
  await page.keyboard.press('Space');
  await expect(w).toHaveAttribute('data-step', '2');
  await page.getByRole('tab', { name: 'Code' }).first().click();
  const pre = page.locator('pre').filter({ hasText: 'G loss: -log D(G(z))' }).first();
  await pre.scrollIntoViewIfNeeded();
  expect(await pre.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});

test('P8.4: SVG labels do not overlap, in light and dark', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  await ready(w);
  await t(w, 'gt-100').click();
  await expect(w).toHaveAttribute('data-step', '100');
  for (const theme of ['light', 'dark']) {
    await page.evaluate((th) => { document.documentElement.dataset.theme = th; }, theme);
    const boxes = await w.locator('svg text').evaluateAll((els) =>
      els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, s: e.textContent }; }));
    expect(boxes.length).toBeGreaterThan(6);
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        expect(ox > 0.5 && oy > 0.5, `${a.s} / ${b.s}`).toBe(false);
      }
  }
});

test('P8.4: no NaN or infinity is shown, whatever the settings', async ({ page }) => {
  const w = await open(page);
  await ready(w);
  await t(w, 'gt-preset-wild').click();
  for (let i = 1; i <= 6; i++) { await t(w, 'gt-100').click(); await expect(w).toHaveAttribute('data-step', String(100 * i)); }
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity|∞/);
  const svgText = await w.locator('svg').first().innerHTML();
  expect(svgText).not.toMatch(/NaN/);
});

test('P8.4: Python cells print the numbers of the lesson', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  const runCell = async (i: number) => {
    await ready(runners.nth(i));
    await runners.nth(i).getByRole('button', { name: /Run/ }).click();
    return runners.nth(i).locator('.runner-out');
  };
  const o0 = await runCell(0);
  await expect(o0).toContainText('mean 0.0: V -0.7126 | -0.7126', { timeout: 90_000 });
  await expect(o0).toContainText('gap   4: JS = 0.6931');
  const o1 = await runCell(1);
  await expect(o1).toContainText('0.01   -0.0100    -0.9900', { timeout: 90_000 });
  await expect(o1).toContainText('ratio: 99.0');
  const o2 = await runCell(2);
  await expect(o2).toContainText('100        1.645        1.023', { timeout: 90_000 });
});

test('P8.4: update time of the widget under 4x CPU throttling', async ({ page }) => {
  const w = await open(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await ready(w);
  const ms = await page.evaluate(async () => {
    const out: number[] = [];
    const root = document.querySelector('[data-testid="gt-root"]')!;
    const click = async (id: string) => {
      const btn = root.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
      const t0 = performance.now();
      btn.click();
      await new Promise((res) => requestAnimationFrame(res)); // one frame: the click's own work and the redraw (later chunks of +100 steps come in later frames)
      out.push(performance.now() - t0);
    };
    for (const id of ['gt-step', 'gt-100', 'gt-100', 'gt-speed-20', 'gt-preset-collapse', 'gt-100', 'gt-k-5', 'gt-100', 'gt-reset']) await click(id);
    return out;
  });
  console.log('P8.4 update times (ms, 4x throttle):', ms.map((x) => Math.round(x)).join(' '));
  expect(Math.max(...ms)).toBeLessThan(PHONE_MS);
  // one animation frame of Play at 20 steps per frame
  await page.evaluate(() => (document.querySelector('[data-testid="gt-play"]') as HTMLButtonElement).click());
  const frame = await page.evaluate(async () => {
    const out: number[] = [];
    let last = performance.now();
    for (let i = 0; i < 20; i++) { await new Promise((res) => requestAnimationFrame(res)); const n = performance.now(); out.push(n - last); last = n; }
    return out;
  });
  console.log('P8.4 frame gaps during Play at 20 steps per frame (ms):', frame.map((x) => Math.round(x)).join(' '));
  expect(Math.max(...frame)).toBeLessThan(PHONE_MS);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});
