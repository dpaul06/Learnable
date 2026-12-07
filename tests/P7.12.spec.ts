import { test, expect, type Page, type Locator } from '@playwright/test';
import {
  flopsLinear, flopsPairs, pairShare, crossoverT, weightBytes, oneTableBytes, savedTableBytes, savedOtherBytes, totalBytes,
  oneTableEntries, tableOvertakesOther, tableOvertakesWeights, fmtBytes, fmtFlops, fits, headOptions, T_STOPS,
  positionsNoCache, pairsNoCache, pairsWithCache, type Cfg,
} from '../src/widgets/transformers/costFns';

const URL = '/transformers/the-cost-of-attention/';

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
const gpt2 = (T: number, extra: Partial<Cfg> = {}): Cfg => ({ T, d: 768, h: 12, L: 12, N: 1, b: 2, dropout: false, ...extra });

test('P7.12: the formulas give the numbers of the lesson', () => {
  const c = gpt2(4096);
  // FLOPs of one block: 24 T d^2 and 4 T^2 d
  expect(flopsLinear({ ...c, L: 1 })).toBe(24 * 4096 * 768 * 768);
  expect(flopsPairs({ ...c, L: 1 })).toBe(4 * 4096 * 4096 * 768);
  expect(crossoverT(768)).toBe(4608);
  expect(crossoverT(512)).toBe(3072);
  const share = (T: number) => Math.round(pairShare(gpt2(T)) * 100);
  expect([197, 577, 1024, 4097, 32768].map(share)).toEqual([4, 11, 18, 47, 88]);
  // the two pair products of one head at T = 1000, d_k = 64 (P1.G4)
  expect(2 * 2 * 1000 * 1000 * 64).toBe(256_000_000);
  // equal parts at T = 6d
  const eq = { ...gpt2(4608), L: 1 };
  expect(flopsLinear(eq)).toBe(flopsPairs(eq));
  // entries and bytes of the table (h = 12)
  expect(oneTableEntries(gpt2(1024))).toBe(12_582_912);
  expect(oneTableEntries(gpt2(4096))).toBe(201_326_592);
  expect(oneTableEntries(gpt2(32768))).toBe(12_884_901_888);
  expect(fmtBytes(oneTableBytes(gpt2(1024)))).toBe('25.2 MB');
  expect(fmtBytes(oneTableBytes(gpt2(1024, { b: 4 })))).toBe('50.3 MB');
  expect(fmtBytes(oneTableBytes(gpt2(4096)))).toBe('403 MB');
  expect(fmtBytes(oneTableBytes(gpt2(4096, { b: 4 })))).toBe('805 MB');
  expect(fmtBytes(oneTableBytes(gpt2(32768)))).toBe('25.8 GB');
  expect(fmtBytes(oneTableBytes(gpt2(32768, { b: 4 })))).toBe('51.5 GB');
  expect(fmtBytes(oneTableBytes({ ...gpt2(32768), h: 1 }))).toBe('2.15 GB'); // one head, 2.1 GB in P1.G4
  expect(fmtBytes(oneTableBytes({ ...gpt2(4096), h: 1 }))).toBe('33.6 MB'); // 34 MB in P1.G4
  // the step at T = 4096 (N = 1, 16-bit, no dropout)
  expect(fmtBytes(weightBytes(c))).toBe('170 MB');
  expect(fmtBytes(savedTableBytes(c))).toBe('4.83 GB');
  expect(fmtBytes(savedOtherBytes(c))).toBe('1.21 GB');
  expect(totalBytes(c)).toBeCloseTo(84_934_656 * 2 + 12 * 12 * 4096 ** 2 * 2 + 12 * 4096 * 768 * 32, 0);
  expect([4, 16, 80].map((g) => fits(c, g))).toEqual([false, true, true]);
  expect(fits(gpt2(2048), 4)).toBe(true);
  expect(fmtBytes(totalBytes(gpt2(2048)))).toBe('1.98 GB');
  expect(fmtBytes(savedTableBytes(gpt2(8192)))).toBe('19.3 GB');
  expect([4, 16, 80].map((g) => fits(gpt2(8192), g))).toEqual([false, false, true]);
  expect(fmtBytes(savedTableBytes(gpt2(32768)))).toBe('309 GB');
  expect(fits(gpt2(32768), 80)).toBe(false);
  // dropout: 2b + 1 bytes per entry and 2 more bytes per (token, width) entry
  const dp = gpt2(1024, { dropout: true });
  expect(savedTableBytes(dp)).toBe(12 * 12 * 1024 ** 2 * 5);
  expect(savedTableBytes(gpt2(1024, { b: 4, dropout: true }))).toBe(12 * 12 * 1024 ** 2 * 9);
  expect(savedOtherBytes(dp)).toBe(12 * 1024 * 768 * 34);
  // thresholds: tables = other kept at 16 d_k; tables = weights at d sqrt(12 / (N h))
  expect(tableOvertakesOther(gpt2(1))).toBe(1024);
  expect(tableOvertakesWeights(gpt2(1))).toBe(768);
  expect(Math.round(tableOvertakesWeights({ ...gpt2(1), d: 1024, h: 8, N: 2 }))).toBe(887);
  // P7.11's GPT: N = 64, T = 64, h = 4, d = 48, fp32
  const g = { T: 64, d: 48, h: 4, L: 2, N: 64, b: 4, dropout: false };
  expect(oneTableBytes(g)).toBe(4_194_304);
  expect(weightBytes(g)).toBe(221_184);
  // the other FLOP examples
  expect(flopsLinear({ T: 2048, d: 512, h: 8, L: 1, N: 1, b: 2, dropout: false })).toBe(12_884_901_888);
  expect(flopsPairs({ T: 2048, d: 512, h: 8, L: 1, N: 1, b: 2, dropout: false })).toBe(8_589_934_592);
  // writing without and with a cache
  expect([positionsNoCache(1000), pairsNoCache(1000), pairsWithCache(1000)]).toEqual([500_500, 333_833_500, 500_500]);
  expect([positionsNoCache(200), pairsNoCache(200)]).toEqual([20_100, 2_686_700]);
  expect(2 * 24 * 4096 * 1024 * 2).toBe(402_653_184);
  // formatting never shows NaN or Infinity
  expect(fmtBytes(Infinity)).toBe('0 B');
  expect(fmtFlops(NaN)).toBe('0 FLOPs');
  expect(headOptions(768)).toContain(12);
  expect(headOptions(48)).toEqual([1, 2, 4]);
  expect(T_STOPS[0]).toBe(128);
  expect(T_STOPS[T_STOPS.length - 1]).toBe(131072);
});

test('P7.12: the widget shows the formulas, by mouse and keyboard', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="coa-root"]');
  await ready(w);
  // start: GPT-2 small shape, T = 4,096
  await expect(w).toHaveAttribute('data-t', '4096');
  await expect(t(w, 'coa-val-weights')).toHaveText('170 MB');
  await expect(t(w, 'coa-val-table1')).toHaveText('403 MB');
  await expect(t(w, 'coa-val-tables')).toHaveText('4.83 GB');
  await expect(t(w, 'coa-val-other')).toHaveText('1.21 GB');
  await expect(t(w, 'coa-val-total')).toHaveText(fmtBytes(totalBytes(gpt2(4096))));
  await expect(t(w, 'coa-fit').locator('li')).toHaveCount(3);
  await expect(t(w, 'coa-fit').locator('[data-gb="4"]')).toHaveAttribute('data-fits', 'false');
  await expect(t(w, 'coa-fit').locator('[data-gb="16"]')).toHaveAttribute('data-fits', 'true');
  await expect(t(w, 'coa-fit').locator('[data-gb="4"]')).toContainText('Over 4 GB');
  await expect(t(w, 'coa-fit').locator('[data-gb="16"]')).toContainText('Under 16 GB');
  await expect(t(w, 'coa-flin')).toHaveText(fmtFlops(flopsLinear(gpt2(4096))));
  await expect(t(w, 'coa-fpair')).toHaveText(fmtFlops(flopsPairs(gpt2(4096))));
  await expect(t(w, 'coa-share')).toHaveText('47%');
  await expect(t(w, 'coa-cross-lab')).toContainText('4,608');
  await expect(t(w, 'coa-over-other')).toHaveText('1,024');
  await expect(t(w, 'coa-over-weights')).toHaveText('768');
  // keyboard on the slider: End = 131,072 tokens, Home = 128, ArrowLeft steps down by a power of two
  const slider = t(w, 'coa-t');
  await slider.focus();
  await page.keyboard.press('End');
  await expect(w).toHaveAttribute('data-t', '131072');
  await expect(t(w, 'coa-t-out')).toHaveText('131,072 tokens');
  await page.keyboard.press('Home');
  await expect(w).toHaveAttribute('data-t', '128');
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-t', '4096');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-t', '16384');
  // T = 8,192 and 32,768: the numbers of the Try it paragraph
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(w).toHaveAttribute('data-t', '2048');
  await expect(t(w, 'coa-fit').locator('[data-gb="4"]')).toHaveAttribute('data-fits', 'true');
  await expect(t(w, 'coa-val-total')).toHaveText('1.98 GB');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-t', '8192');
  await expect(t(w, 'coa-val-tables')).toHaveText('19.3 GB');
  await expect(t(w, 'coa-fit').locator('[data-gb="16"]')).toHaveAttribute('data-fits', 'false');
  await expect(t(w, 'coa-fit').locator('[data-gb="80"]')).toHaveAttribute('data-fits', 'true');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-t', '32768');
  await expect(t(w, 'coa-val-tables')).toHaveText('309 GB');
  await expect(t(w, 'coa-fit').locator('[data-gb="80"]')).toHaveAttribute('data-fits', 'false');
  await expect(t(w, 'coa-share')).toHaveText('88%');
  // dropout on and 4 bytes
  await t(w, 'coa-do-on').click();
  await expect(w).toHaveAttribute('data-dropout', 'true');
  await expect(t(w, 'coa-val-tables')).toHaveText(fmtBytes(savedTableBytes(gpt2(32768, { dropout: true }))));
  await t(w, 'coa-b4').click();
  await expect(t(w, 'coa-val-table1')).toHaveText(fmtBytes(oneTableBytes(gpt2(32768, { b: 4 }))));
  await t(w, 'coa-do-off').click();
  // presets
  await t(w, 'coa-preset-p711').click();
  await expect(w).toHaveAttribute('data-d', '48');
  await expect(w).toHaveAttribute('data-h', '4');
  await expect(w).toHaveAttribute('data-l', '2');
  await expect(w).toHaveAttribute('data-b', '4');
  await expect(t(w, 'coa-cross-lab')).toHaveCount(1);
  await expect(t(w, 'coa-cross-lab')).toContainText('288');
  await t(w, 'coa-n').selectOption('64');
  await t(w, 'coa-t').focus();
  await page.keyboard.press('Home');
  await expect(t(w, 'coa-val-table1')).toHaveText(fmtBytes(oneTableBytes({ T: 128, d: 48, h: 4, L: 2, N: 64, b: 4, dropout: false })));
  await expect(t(w, 'coa-val-table1')).toHaveText('16.8 MB');
  await expect(t(w, 'coa-val-weights')).toHaveText('221 KB');
  // a custom width changes the heads to a divisor and the crossover
  await t(w, 'coa-d').selectOption('2048');
  await expect(t(w, 'coa-cross-lab')).toContainText('12,288');
  const h = Number(await w.getAttribute('data-h'));
  expect(2048 % h).toBe(0);
  // no NaN or Infinity anywhere
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P7.12: every extreme setting is finite and the labels do not overlap', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(URL);
  const w = page.locator('[data-testid="coa-root"]');
  await ready(w);
  await t(w, 'coa-d').selectOption('4096');
  await t(w, 'coa-l').selectOption('48');
  await t(w, 'coa-n').selectOption('64');
  await t(w, 'coa-t').focus();
  await page.keyboard.press('End');
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
  await expect(t(w, 'coa-val-tables')).toContainText('off chart');
  // SVG text boxes of one chart never intersect
  const overlaps = await w.evaluate((root) => {
    const out: string[] = [];
    for (const svg of Array.from(root.querySelectorAll('svg.coa-svg'))) {
      const items = Array.from(svg.querySelectorAll('text')).map((e) => ({ s: e.textContent ?? '', r: e.getBoundingClientRect() }));
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i].r, b = items[j].r;
          if (a.width === 0 || b.width === 0) continue;
          const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (ox > 1 && oy > 1) out.push(`${items[i].s} / ${items[j].s}`);
        }
      }
    }
    return out;
  });
  expect(overlaps).toEqual([]);
  // the preset settings across all lengths too
  for (const id of ['p711', 'base', 'gpt2']) {
    await t(w, `coa-preset-${id}`).click();
    for (const key of ['Home', 'End']) {
      await t(w, 'coa-t').focus();
      await page.keyboard.press(key);
      expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
    }
  }
});

test('P7.12: widget stays inside a 360 px phone and updates quickly', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(URL);
  const w = page.locator('[data-testid="coa-root"]');
  await ready(w);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(360);
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  const ms = await w.evaluate(async (el) => {
    const s = el.querySelector('[data-testid="coa-t"]') as HTMLInputElement;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    const t0 = performance.now();
    for (let i = 0; i < 12; i++) {
      set.call(s, String(i % 11));
      s.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    }
    return (performance.now() - t0) / 12;
  });
  expect(ms).toBeLessThan(300);
});

test('P7.12: static code blocks fit a 360 px phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(URL);
  const bad = await page.evaluate(() => {
    const out: string[] = [];
    document.querySelectorAll('main pre').forEach((p, i) => {
      if (p.closest('.runner')) return;
      if (p.scrollWidth > p.clientWidth + 1) out.push(`pre ${i}: ${p.scrollWidth} > ${p.clientWidth}`);
    });
    return out;
  });
  expect(bad).toEqual([]);
});

test('P7.12: the text quotes the numbers of the lesson', async ({ page }) => {
  await page.goto(URL);
  const body = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  for (const s of ['16,777,216', '12,582,912', '201,326,592', '12,884,901,888', '84,934,656', '4,608', '3,072', '333,833,500', '500,500', '37.7 MB', '1623.2', '456.1', '4,194,304', '221,184']) expect(body).toContain(s);
});

test('P7.12: Python cells print the numbers of the lesson', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  const run = async (i: number) => {
    await ready(runners.nth(i));
    await runners.nth(i).getByRole('button', { name: /Run/ }).click();
    return runners.nth(i).locator('.runner-out');
  };
  const o0 = await run(0);
  await expect(o0).toContainText('crossover T = 6d = 4608', { timeout: 90_000 });
  await expect(o0).toContainText('pair share 47%');
  await expect(o0).toContainText('table 403 MB (fp16)');
  await expect(o0).toContainText('table 25,770 MB (fp16)');
  const o1 = await run(1);
  await expect(o1).toContainText('entries: 4x per doubling', { timeout: 90_000 });
  const ratios = (await o1.innerText()).match(/(\d+\.\d)x/g) ?? [];
  expect(ratios.length).toBe(3);
  console.log('timing ratios', ratios.join(' '));
  const o2 = await run(2);
  await expect(o2).toContainText('masked: 15 of 36', { timeout: 90_000 });
  await expect(o2).toContainText('T=100: 49.5% of the scores');
  await expect(o2).toContainText('T=1000: 50.0% of the scores');
});
