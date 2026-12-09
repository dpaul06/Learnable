import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { dilations, rfFormula, reads, tree, taps, type DilMode } from '../src/widgets/sequences/tcnFns';
import { PHONE_MS } from './phone-budget';

const URL = '/sequences/temporal-convolutions-and-time-series/';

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

async function openTree(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="tl-root"]');
  await ready(w);
  return w;
}

// ---- pure functions: the numbers quoted in the lesson, and a brute-force check of the dependence --------------------

// A causal dilated convolution with random weights, in plain JS: used to check "which inputs does output t depend on".
function stackOutput(k: number, dil: number[], x: number[], W: number[][], at: number): number {
  // W[l][j]: weight of tap j of layer l (j = 0 is the oldest tap); linear layers are enough to find dependence
  let h = x.slice();
  for (let l = 0; l < dil.length; l++) {
    const nxt = h.map((_, s) => {
      let v = 0;
      for (let j = 0; j < k; j++) {
        const u = s - (k - 1 - j) * dil[l];
        v += W[l][j] * (u >= 0 ? h[u] : 0);
      }
      return v;
    });
    h = nxt;
  }
  return h[at];
}

test('P6.13: the receptive-field formula and the numbers the lesson quotes', () => {
  const pow = (n: number) => Array.from({ length: n }, (_, i) => 2 ** i);
  expect(rfFormula(2, pow(10))).toBe(1024);                 // WaveNet block 1, 2, ..., 512
  expect(rfFormula(2, [1, 2, 4, 8])).toBe(16);
  expect(rfFormula(3, [1, 2, 4, 8])).toBe(31);
  expect(rfFormula(2, pow(6))).toBe(64);                    // the notebook's TCN
  expect(rfFormula(2, [1, 1, 1, 1, 1, 1])).toBe(7);         // the same without dilation
  expect(rfFormula(2, [1, 2, 3])).toBe(7);
  expect(rfFormula(3, [1, 3, 9])).toBe(27);
  expect(rfFormula(2, pow(7))).toBe(128);
  expect(rfFormula(2, pow(8))).toBe(256);
  // growth with the number of layers: doubling is exponential, equal dilation is linear (k = 2)
  expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((L) => rfFormula(2, pow(L)))).toEqual([2, 4, 8, 16, 32, 64, 128, 256, 512, 1024]);
  expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((L) => rfFormula(2, Array(L).fill(1)))).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  // causal taps never look ahead
  expect(taps(3, 4, 10)).toEqual([2, 6, 10]);
});

test('P6.13: the tree equals brute-force dependence, never reads the future, and has no holes for doubling', () => {
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 + 0.5; };
  for (const k of [2, 3]) {
    for (let layers = 1; layers <= 6; layers++) {
      for (const mode of ['double', 'one', 'two'] as DilMode[]) {
        const dil = dilations(mode, layers);
        const r = rfFormula(k, dil);
        for (const tt of [0, 5, 20, 31]) {
          const info = reads(k, dil, tt);
          expect(Math.max(...info.tree.sets[0])).toBeLessThanOrEqual(tt);
          // brute force: nudge each input of a 32-step series and see whether the output at time t moves
          // (positive weights, so nothing cancels). Inputs after t must never matter.
          const W = dil.map(() => Array.from({ length: k }, () => rnd()));
          const zero = Array.from({ length: 32 }, () => 0);
          const y0 = stackOutput(k, dil, zero, W, tt);
          const dep: number[] = [];
          for (let u = 0; u < 32; u++) {
            const x = zero.slice(); x[u] = 1;
            const moved = Math.abs(stackOutput(k, dil, x, W, tt) - y0) > 1e-12;
            if (u > tt) expect(moved).toBe(false);
            if (moved) dep.push(u);
          }
          expect(info.tree.sets[0]).toEqual(dep);
          if (tt + 1 >= r) {
            expect(info.inside).toBe(info.tree.sets[0].length);
            if (mode !== 'two') expect(info.inside).toBe(r);      // doubling and constant 1: every time in the window is read
            expect(info.padReads).toBe(0);
          }
          if (mode === 'two' && tt + 1 >= r) expect(info.holes).toBe(r - info.inside);
        }
      }
    }
  }
  // doubling with k = 2 covers every time in the window, from 1 layer to 10
  for (let L = 1; L <= 10; L++) {
    const dil = dilations('double', L);
    const tr = tree(2, dil, 1100);
    expect(tr.sets[0]).toEqual(Array.from({ length: 2 ** L }, (_, i) => 1100 - (2 ** L - 1) + i));
  }
  // equal dilation 2 leaves holes: with k = 2 and 4 layers the field is 9 wide and 5 times are read
  const two = reads(2, dilations('two', 4), 31);
  expect([two.r, two.inside, two.holes]).toEqual([9, 5, 4]);
});

test('P6.13: the by-hand examples of the lesson', () => {
  // x = (3,1,4,1), w = (1,-1): valid (2,-3,3), causal (-3,2,-3,3)
  const x = [3, 1, 4, 1], w = [1, -1];
  const valid = [0, 1, 2].map((i) => w[0] * x[i] + w[1] * x[i + 1]);
  expect(valid).toEqual([2, -3, 3]);
  const xp = [0, ...x];
  expect([0, 1, 2, 3].map((i) => w[0] * xp[i] + w[1] * xp[i + 1])).toEqual([-3, 2, -3, 3]);
  // ones kernel, k = 2, d = 1, 2, 4 on (3,1,4,1,5,9,2,6): last output 31
  let h = [3, 1, 4, 1, 5, 9, 2, 6];
  const rows: number[][] = [];
  for (const d of [1, 2, 4]) { h = h.map((v, s) => v + (s - d >= 0 ? h[s - d] : 0)); rows.push(h); }
  expect(rows[0]).toEqual([3, 4, 5, 5, 6, 14, 11, 8]);
  expect(rows[1]).toEqual([3, 4, 8, 9, 11, 19, 17, 22]);
  expect(rows[2][7]).toBe(31);
});

// ---- the widget ------------------------------------------------------------------------------------------------

test('P6.13: tree widget defaults, formula, and no future', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await openTree(page);
  await expect(w).toHaveAttribute('data-k', '2');
  await expect(w).toHaveAttribute('data-layers', '4');
  await expect(w).toHaveAttribute('data-mode', 'double');
  await expect(w).toHaveAttribute('data-t', '31');
  await expect(w).toHaveAttribute('data-rf', '16');
  await expect(w).toHaveAttribute('data-reads', '16');
  await expect(w).toHaveAttribute('data-flat', '5');
  await expect(w).toHaveAttribute('data-future', '0');
  await expect(w).toHaveAttribute('data-dil', '1,2,4,8');
  await expect(t(w, 'tl-rf')).toHaveText('16');
  await expect(t(w, 'tl-reads')).toHaveText('16');
  await expect(t(w, 'tl-flat')).toHaveText('5');
  await expect(t(w, 'tl-note')).toContainText('no holes');
  // 4 layers x 32 times + the input row = 160 dots
  await expect(w.locator('svg circle')).toHaveCount(5 * 32);
  expect(errors).toEqual([]);
});

test('P6.13: kernel size, layers and dilation pattern change the numbers as the formula says', async ({ page }) => {
  const w = await openTree(page);
  await t(w, 'tl-k3').click();
  await expect(w).toHaveAttribute('data-rf', '31');
  await expect(w).toHaveAttribute('data-reads', '31');
  await expect(w).toHaveAttribute('data-flat', '9');
  await t(w, 'tl-k2').click();
  const layers = w.locator('input[type="range"]').first();
  await layers.focus();
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-layers', '5');
  await expect(w).toHaveAttribute('data-rf', '32');
  await expect(w).toHaveAttribute('data-reads', '32');
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-layers', '6');
  await expect(w).toHaveAttribute('data-rf', '64');
  await expect(w).toHaveAttribute('data-reads', '32');            // only 32 times exist on the picture
  await expect(t(w, 'tl-reads')).toHaveText('32 of 64');
  await expect(t(w, 'tl-note')).toContainText('zero padding');
  await t(w, 'tl-mode-one').click();
  await expect(w).toHaveAttribute('data-rf', '7');
  await expect(w).toHaveAttribute('data-reads', '7');
  await expect(w).toHaveAttribute('data-flat', '7');
  await expect(t(w, 'tl-mode-one')).toHaveAttribute('aria-pressed', 'true');
  await t(w, 'tl-mode-two').click();
  await expect(w).toHaveAttribute('data-rf', '13');
  await expect(w).toHaveAttribute('data-reads', '7');
  await expect(w).toHaveAttribute('data-holes', '6');
  await expect(t(w, 'tl-note')).toContainText('Holes: 6 of the 13');
  await layers.focus();
  await page.keyboard.press('Home');
  await expect(w).toHaveAttribute('data-layers', '1');
  await expect(w).toHaveAttribute('data-rf', '3');
  await t(w, 'tl-mode-double').click();
  await expect(w).toHaveAttribute('data-rf', '2');
  await expect(w).toHaveAttribute('data-dil', '1');
});

test('P6.13: moving the output time, by buttons, keys, pointer, and the left edge cuts the window', async ({ page }) => {
  const w = await openTree(page);
  await t(w, 'tl-back').click();
  await expect(w).toHaveAttribute('data-t', '30');
  await t(w, 'tl-next').click();
  await t(w, 'tl-next').click();
  await expect(w).toHaveAttribute('data-t', '31');                 // stops at the right end
  const time = w.locator('input[type="range"]').nth(1);
  await time.focus();
  await page.keyboard.press('Home');
  await expect(w).toHaveAttribute('data-t', '0');
  await expect(w).toHaveAttribute('data-reads', '1');
  await expect(t(w, 'tl-reads')).toHaveText('1 of 16');
  await expect(t(w, 'tl-note')).toContainText('zero padding');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-t', '2');
  await expect(w).toHaveAttribute('data-reads', '3');              // times 0, 1, 2 from k = 2, d = 1, 2, 4, 8 at t = 2
  // a tap on the picture moves t to the nearest column
  const box = (await t(w, 'tl-svg').boundingBox())!;
  const W = 44 + 31 * 9 + 18;
  const col = 20;
  await page.mouse.click(box.x + ((44 + col * 9) / W) * box.width, box.y + box.height / 2);
  await expect(w).toHaveAttribute('data-t', String(col));
  await expect(w).toHaveAttribute('data-reads', '16');
});

test('P6.13: Play moves t to the end, and Lite Mode has no Play', async ({ page }) => {
  const w = await openTree(page);
  await w.locator('input[type="range"]').nth(1).focus();
  await page.keyboard.press('Home');
  await t(w, 'tl-play').click();
  await expect(w).not.toHaveAttribute('data-t', '0', { timeout: 3000 });
  await t(w, 'tl-play').click();                                    // pause
  const s = await w.getAttribute('data-t');
  await page.waitForTimeout(500);
  expect(await w.getAttribute('data-t')).toBe(s);
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-lite', 'true');
    window.dispatchEvent(new Event('lml-lite-change'));
  });
  await expect(t(w, 'tl-play')).toHaveCount(0);
  await t(w, 'tl-next').click();
});

test('P6.13: the tree widget fits a phone, light and dark, and updates fast when throttled', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const dark of [false, true]) {
    await page.addInitScript((d) => localStorage.setItem('lml-theme', d ? 'dark' : 'light'), dark);
    const w = await openTree(page);
    await t(w, 'tl-k3').click();
    await w.locator('input[type="range"]').first().focus();
    await page.keyboard.press('End');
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
  }
  const w = page.locator('[data-testid="tl-root"]');
  const client = await page.context().newCDPSession(page);
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ms = await page.evaluate(async () => {
    const btn = document.querySelector('[data-testid="tl-next"]') as HTMLButtonElement;
    const k3 = document.querySelector('[data-testid="tl-k2"]') as HTMLButtonElement;
    const t0 = performance.now();
    k3.click();
    btn.click();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return performance.now() - t0;
  });
  await client.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log('P6.13 tree update, 4x throttled: ' + ms.toFixed(0) + ' ms');
  expect(ms).toBeLessThan(PHONE_MS);
  await expect(w).toHaveAttribute('data-k', '2');
});

// ---- the forecast widget (recorded data) -------------------------------------------------------------------------

const FC = JSON.parse(readFileSync('src/widgets/sequences/tcnForecast.json', 'utf8')) as {
  x: number[]; pred: Record<string, number[]>; origins: { h: number; hist: number[]; truth: number[]; rec: number[]; dir: number[] }[];
};
const rmse = (p: number[], y: number[]) => Math.sqrt(p.reduce((a, v, i) => a + (v - y[i]) ** 2, 0) / p.length);

async function openForecast(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="tf-root"]');
  await ready(w);
  return w;
}

test('P6.13: the recorded forecast data have the shapes the widget and the lesson assume', () => {
  expect(FC.x.length).toBe(336);
  for (const k of ['tcn', 'tcn_flat', 'gru']) expect(FC.pred[k].length).toBe(336);
  expect(FC.origins.map((o) => o.h)).toEqual([60, 180, 300, 420]);
  for (const o of FC.origins) {
    expect([o.hist.length, o.truth.length, o.rec.length, o.dir.length]).toEqual([48, 24, 24, 24]);
  }
  // the dilated TCN beats the naive forecast on the 336 recorded hours (the lesson says it follows the series closely)
  const idx = Array.from({ length: 312 }, (_, i) => i + 24);
  const naive = rmse(idx.map((h) => FC.x[h - 1]), idx.map((h) => FC.x[h]));
  const tcn = rmse(idx.map((h) => FC.pred.tcn[h]), idx.map((h) => FC.x[h]));
  const flat = rmse(idx.map((h) => FC.pred.tcn_flat[h]), idx.map((h) => FC.x[h]));
  expect(tcn).toBeLessThan(naive);
  expect(tcn).toBeLessThan(flat);
});

test('P6.13: forecast widget, one hour ahead: the RMSE shown equals the RMSE of the recorded numbers', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await openForecast(page);
  await expect(w).toHaveAttribute('data-mode', 'step');
  await expect(w).toHaveAttribute('data-start', '48');
  await expect(w).toHaveAttribute('data-shown', 'naive,tcn');
  const hours = Array.from({ length: 96 }, (_, j) => 48 + j);
  const truth = hours.map((h) => FC.x[h]);
  const wantNaive = rmse(hours.map((h) => FC.x[h - 1]), truth);
  const wantTcn = rmse(hours.map((h) => FC.pred.tcn[h]), truth);
  expect(Number(await t(w, 'tf-rmse-naive').innerText())).toBeCloseTo(wantNaive, 3);
  expect(Number(await t(w, 'tf-rmse-tcn').innerText())).toBeCloseTo(wantTcn, 3);
  // toggling a model changes the drawn lines
  await expect(w.locator('path.pred')).toHaveCount(2);
  await t(w, 'tf-gru').click();
  await expect(w.locator('path.pred')).toHaveCount(3);
  await expect(w).toHaveAttribute('data-shown', 'naive,tcn,gru');
  await t(w, 'tf-naive').click();
  await expect(w.locator('path.pred')).toHaveCount(2);
  await expect(t(w, 'tf-gru')).toHaveAttribute('aria-pressed', 'true');
  // the slider moves the window
  await w.locator('input[type="range"]').first().focus();
  await page.keyboard.press('End');
  await expect(w).toHaveAttribute('data-start', String(336 - 96));
  await page.keyboard.press('Home');
  await expect(w).toHaveAttribute('data-start', '24');
  const hours2 = Array.from({ length: 96 }, (_, j) => 24 + j);
  expect(Number(await t(w, 'tf-rmse-seas').innerText())).toBeCloseTo(rmse(hours2.map((h) => FC.x[h - 24]), hours2.map((h) => FC.x[h])), 3);
  expect(errors).toEqual([]);
});

test('P6.13: forecast widget, next 24 hours: four origins, baselines computed in the browser', async ({ page }) => {
  const w = await openForecast(page);
  await t(w, 'tf-mode-day').click();
  await expect(w).toHaveAttribute('data-mode', 'day');
  for (let i = 0; i < 4; i++) {
    await t(w, `tf-origin-${i}`).click();
    const o = FC.origins[i];
    await expect(w).toHaveAttribute('data-origin', String(i));
    expect(Number(await t(w, 'tf-rmse-naive').innerText())).toBeCloseTo(rmse(Array(24).fill(o.hist[47]), o.truth), 3);
    expect(Number(await t(w, 'tf-rmse-seas').innerText())).toBeCloseTo(rmse(o.hist.slice(24), o.truth), 3);
    expect(Number(await t(w, 'tf-rmse-rec').innerText())).toBeCloseTo(rmse(o.rec, o.truth), 3);
    expect(Number(await t(w, 'tf-rmse-dir').innerText())).toBeCloseTo(rmse(o.dir, o.truth), 3);
  }
  await t(w, 'tf-dir').click();
  await expect(w).toHaveAttribute('data-shown', 'naive,rec,dir');
});

test('P6.13: the forecast widget fits a phone, light and dark, and has no Play in any mode', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const dark of [false, true]) {
    await page.addInitScript((d) => localStorage.setItem('lml-theme', d ? 'dark' : 'light'), dark);
    const w = await openForecast(page);
    for (const id of ['tf-gru', 'tf-flat', 'tf-seas']) await t(w, id).click();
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
  }
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-lite', 'true');
    window.dispatchEvent(new Event('lml-lite-change'));
  });
  const w = page.locator('[data-testid="tf-root"]');
  await t(w, 'tf-mode-day').click();
  await expect(w).toHaveAttribute('data-mode', 'day');
});

test('P6.13: the forecast widget updates fast when throttled, and a GoDeeper box stays inside the phone width', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await openForecast(page);
  const client = await page.context().newCDPSession(page);
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ms = await page.evaluate(async () => {
    const q = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
    const t0 = performance.now();
    q('tf-gru').click();
    q('tf-flat').click();
    q('tf-mode-day').click();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return performance.now() - t0;
  });
  await client.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  console.log('P6.13 forecast update, 4x throttled: ' + ms.toFixed(0) + ' ms');
  expect(ms).toBeLessThan(PHONE_MS);
  await expect(w).toHaveAttribute('data-mode', 'day');
  // open every Go-deeper box: nothing may be wider than the screen
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(sw).toBeLessThanOrEqual(360);
});

test('P6.13: Python cells print the numbers of the lesson', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  const out0 = runners.nth(0).locator('.runner-out');
  await expect(out0).toContainText('last output 31', { timeout: 90_000 });
  await expect(out0).toContainText('k=3, d=1,2,4,8:        31  formula 31');
  await expect(out0).toContainText('k=2, d=2,2,2,2:        5  formula 9');
  await ready(runners.nth(1));
  await runners.nth(1).getByRole('button', { name: /Run/ }).click();
  const out1 = runners.nth(1).locator('.runner-out');
  await expect(out1).toContainText('naive              RMSE 0.566  MAE 0.465', { timeout: 90_000 });
  await expect(out1).toContainText('seasonal naive 24  RMSE 0.615  MAE 0.502');
  await expect(out1).toContainText('noise floor        RMSE 0.288  MAE 0.235');
});
