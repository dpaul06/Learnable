import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';

const URL = '/llm/efficiency-and-deployment/quantization/';
const LESSON = 'src/content/lessons/llm/efficiency-and-deployment/quantization/index.mdx';
const RUN = JSON.parse(readFileSync('src/widgets/llm/quantRun.json', 'utf8'));
const SLICE = JSON.parse(readFileSync('src/widgets/llm/quantSlice.json', 'utf8'));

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
const qh = (page: Page) => page.locator('[data-testid="qh-root"]');
const qt = (page: Page) => page.locator('[data-testid="qt-root"]');
const num = async (l: Locator) => parseFloat(((await l.textContent()) ?? '').replace(/[^0-9.\-eE]/g, ''));
const setBits = (page: Page, v: number) => page.evaluate((x) => {
  const el = document.querySelector('[data-testid="qh-slider"]') as HTMLInputElement;
  el.value = String(x);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}, v);
const findRun = (bits: number, g: string) => RUN.results.find((r: any) => r.method === 'rtn_sym' && r.bits === bits && r.granularity === g);

test.describe('P10.F1 arithmetic', () => {
  test('the numbers of the lesson', () => {
    const s = 0.9 / 127;
    expect(s.toFixed(6)).toBe('0.007087');
    expect([-0.62, 0.05, 0.31, 0.9].map((w) => Math.round(w / s))).toEqual([-87, 7, 44, 127]);
    expect([-0.62, 0.05, 0.31, 0.9].map((w) => +(Math.round(w / s) * s - w).toFixed(4))).toEqual([0.0035, -0.0004, 0.0018, 0]);
    const s2 = 100 / 127;
    expect(s2.toFixed(3)).toBe('0.787');
    expect([-0.62, 0.05, 0.31, 0.9].map((w) => Math.round(w / s2) + 0)).toEqual([-1, 0, 0, 1]);
    expect(4 + 16 / 128).toBe(4.125);
    expect([32, 64, 128, 256].map((g) => 4 + 16 / g)).toEqual([4.5, 4.25, 4.125, 4.0625]);
    expect([32, 64, 128, 256].map((g) => 4 + 20 / g)).toEqual([4.625, 4.3125, 4.15625, 4.078125]);
    expect(+(7.24e9 * 16 / 8 / 1e9).toFixed(2)).toBe(14.48);
    expect(+(7.24e9 * 4.125 / 8 / 1e9).toFixed(2)).toBe(3.73);
    expect(+(14.48 / 1000 * 1000).toFixed(1)).toBe(14.5);
    expect(+(70e9 * 4.125 / 8 / 1e9).toFixed(1)).toBe(36.1);
    expect(8 / 64 + 32 / (64 * 256)).toBeCloseTo(0.1270, 3);
    expect(0.5 - (8 / 64 + 32 / (64 * 256))).toBeCloseTo(0.373, 3);
    expect((2 * 16 + 12 * 8 + 128 * 8) / 256).toBe(4.5);
    expect((32 * 8 + 16) / 32).toBe(8.5);
    expect((16 * 8 + 16) / 32).toBe(4.5);
    expect((8 + 32 * 4) / 32).toBe(4.25);
    expect((4 * 8 + 32 * 8) / 64).toBe(4.5);
    expect(30 * (331776 * 2 + 110592 * 2 + 2654208) === 106168320).toBe(true);
    expect(49152 * 576).toBe(28311552);
    expect(106168320 + 28311552 + 576 * 61).toBe(134515008);
    expect(Math.round((28311552 / 134515008) * 100)).toBe(21);
    expect(128 * 2048).toBe(262144);
    expect(32 * 512).toBe(16384);
    // the two-weight GPTQ example
    const H = [[2 * (1 + 4 + 9 + 16), 2 * (1 + 4 + 9 + 20)], [2 * (1 + 4 + 9 + 20), 2 * (1 + 4 + 9 + 25)]];
    expect(H).toEqual([[60, 68], [68, 78]]);
    const det = H[0][0] * H[1][1] - H[0][1] * H[1][0];
    const inv = [[H[1][1] / det, -H[0][1] / det], [-H[1][0] / det, H[0][0] / det]];
    const e = 0.34 - 0.3;
    const w2 = 0.34 - (e / inv[0][0]) * inv[1][0];
    expect(w2.toFixed(4)).toBe('0.3749');
    const X = [[1, 2, 3, 4], [1, 2, 3, 5]];
    const sq = (a: number[]) => [0, 1, 2, 3].reduce((acc, j) => acc + ((a[0] - 0.34) * X[0][j] + (a[1] - 0.34) * X[1][j]) ** 2, 0);
    expect(sq([0.3, 0.3]).toFixed(4)).toBe('0.2192');
    expect(sq([0.3, 0.4]).toFixed(4)).toBe('0.0252');
    expect(Math.round(0.3749 / 0.1) * 0.1).toBeCloseTo(0.4, 6);
    // clipping example in exercise 2
    expect((2 / 7).toFixed(4)).toBe('0.2857');
    expect(Math.round(0.05 / (2 / 7))).toBe(0);
    expect((13e9 * 2 / 1e9)).toBe(26);
    expect((13e9 * 4.125 / 8 / 1e9).toFixed(1)).toBe('6.7');
    expect([1000 / 26, 1000 / 6.703].map((x) => Math.round(x))).toEqual([38, 149]);
    expect(+(0.537 / 2).toFixed(2)).toBe(0.27);
    expect(2 * 32 * 8 * 128 * 2 * 4096 / 1e9).toBeCloseTo(0.537, 3);
  });
});

test.describe('P10.F1 histogram widget', () => {
  test('starts at 4 bits, one scale per tensor, and shows the collapse of the ordinary rows', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = qh(page);
    await ready(w);
    await expect(t(w, 'qh-bits')).toHaveText('4');
    await expect(t(w, 'qh-g-tensor')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'qh-levels')).toContainText('15 (1 scale)');
    expect(await num(t(w, 'qh-step'))).toBeCloseTo(1.33, 2);
    expect(await num(t(w, 'qh-mse-typ'))).toBeCloseTo(0.033, 3);
    expect(await num(t(w, 'qh-mse-out'))).toBeCloseTo(0.131, 2);
    await expect(t(w, 'qh-rel')).toHaveText('45.3%');
    await expect(t(w, 'qh-clipped')).toHaveText('0 of 6144');
    await expect(t(w, 'qh-bpw')).toHaveText('4.000');
    await expect(t(w, 'qh-ppl')).toContainText('2.4e6');
    await expect(t(w, 'qh-ppl')).toContainText(`16-bit: ${RUN.results[0].ppl.toFixed(2)}`);
    expect(errors).toEqual([]);
  });

  test('granularity: one scale per row saves the ordinary rows and not the loud one; groups give 4.135 bits', async ({ page }) => {
    await page.goto(URL);
    const w = qh(page);
    await ready(w);
    await t(w, 'qh-g-channel').click();
    await expect(t(w, 'qh-levels')).toContainText('15 (24 scales');
    expect(await num(t(w, 'qh-mse-typ'))).toBeCloseTo(0.00057, 5);
    expect(await num(t(w, 'qh-mse-out'))).toBeCloseTo(0.131, 2);
    await expect(t(w, 'qh-bpw')).toHaveText('4.023');
    await t(w, 'qh-g-group').click();
    expect(await num(t(w, 'qh-mse-typ'))).toBeCloseTo(0.00049, 5);
    await expect(t(w, 'qh-bpw')).toHaveText('4.135');
    await expect(t(w, 'qh-ppl')).toContainText(findRun(4, 'group').ppl.toFixed(2));
  });

  test('bit width: keyboard on the slider, levels 2^b - 1, unmeasured widths say so, clipping counts clipped weights', async ({ page }) => {
    await page.goto(URL);
    const w = qh(page);
    await ready(w);
    const s = t(w, 'qh-slider');
    await s.focus();
    await page.keyboard.press('Home');
    await expect(t(w, 'qh-bits')).toHaveText('2');
    await expect(t(w, 'qh-levels')).toContainText('3 (1 scale)');
    await page.keyboard.press('End');
    await expect(t(w, 'qh-bits')).toHaveText('8');
    await expect(t(w, 'qh-levels')).toContainText('255');
    await page.keyboard.press('ArrowLeft');
    await expect(t(w, 'qh-bits')).toHaveText('7');
    await expect(t(w, 'qh-ppl')).toContainText('not measured');
    await setBits(page, 4);
    await t(w, 'qh-clip').click();
    await expect(t(w, 'qh-clipped')).toHaveText('15 of 6144');
    expect(await num(t(w, 'qh-mse-typ'))).toBeCloseTo(0.0022, 3);
    expect(await num(t(w, 'qh-mse-out'))).toBeCloseTo(0.622, 2);
    await expect(t(w, 'qh-clipnote')).toContainText('no clipping');
    await expect(t(w, 'qh-ppl')).toContainText('2.4e6');
  });

  test('the slice is the stored real one: the loud row holds the largest weights', () => {
    expect(SLICE.rows * SLICE.cols).toBe(6144);
    expect(SLICE.bits.length).toBe(6144);
    expect(SLICE.outlierRow).toBe(7);
    expect(SLICE.whole.absmax).toBe(9.3125);
    expect(SLICE.whole.n_over_5).toBe(4);
    expect(+SLICE.whole.row903_over_median.toFixed(1)).toBe(16.7);
    expect(+SLICE.whole.median_row_absmax.toFixed(3)).toBe(0.559);
  });

  test('every setting of the figure and the table of the run agree: 8-bit costs under 1.1 perplexity with one scale per row', () => {
    const base = RUN.results[0].ppl;
    expect(Math.abs(findRun(8, 'channel').ppl - base)).toBeLessThan(0.1);
    expect(findRun(6, 'tensor').ppl / base).toBeGreaterThan(2);
  });

  test('nothing is wider than the widget at the phone width, and updates take under the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const w = qh(page);
    await ready(w);
    const wide = () => page.evaluate(() => {
      const r0 = document.querySelector('[data-testid="qh-root"]') as HTMLElement;
      const box = r0.getBoundingClientRect();
      const out: string[] = [];
      for (const el of r0.querySelectorAll<HTMLElement>('*')) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(String(el.className?.baseVal ?? el.className ?? el.tagName));
      }
      return out;
    });
    for (const [b, g] of [[2, 'group'], [8, 'tensor'], [4, 'channel'], [3, 'group']] as [number, string][]) {
      await setBits(page, b);
      await t(w, `qh-g-${g}`).click();
      await t(w, 'qh-zoom').click();
      expect(await wide(), `${b} ${g}`).toEqual([]);
      await t(w, 'qh-zoom').click();
    }
    await t(w, 'qh-outgrid').click();
    expect(await wide()).toEqual([]);
    await t(w, 'qh-outgrid').click();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const time = (id: string) => page.evaluate(async (tid) => {
      const t0 = performance.now();
      (document.querySelector(`[data-testid="${tid}"]`) as HTMLElement).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, id);
    const dt1 = await time('qh-g-group');
    const dt2 = await time('qh-g-channel');
    const dt3 = await time('qh-zoom');
    const dt4 = await time('qh-clip');
    const dt5 = await page.evaluate(async () => {
      const el = document.querySelector('[data-testid="qh-slider"]') as HTMLInputElement;
      const t0 = performance.now();
      el.value = '8';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P10.F1 histogram: group ${dt1.toFixed(1)} ms, row ${dt2.toFixed(1)} ms, zoom ${dt3.toFixed(1)} ms, clip ${dt4.toFixed(1)} ms, slider ${dt5.toFixed(1)} ms at 4x slowdown`);
    for (const d of [dt1, dt2, dt3, dt4, dt5]) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P10.F1 trade-off chart', () => {
  test('toggles show and hide families, the list holds the numbers of the run, and nothing overflows at 360 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = qt(page);
    await ready(w);
    for (const f of ['tensor', 'channel', 'group', 'nf4', 'gptq']) await expect(t(w, `qt-fam-${f}`)).toHaveAttribute('aria-pressed', 'true');
    await t(w, 'qt-list-btn').click();
    const rows = await t(w, 'qt-table').locator('tbody tr').count();
    expect(rows).toBe(RUN.results.length - 1);
    await t(w, 'qt-fam-tensor').click();
    await t(w, 'qt-fam-channel').click();
    await t(w, 'qt-fam-group').click();
    await t(w, 'qt-fam-gptq').click();
    await expect(t(w, 'qt-table').locator('tbody tr')).toHaveCount(2);
    await expect(t(w, 'qt-table')).toContainText('NF4 block64 double-quant');
    await expect(t(w, 'qt-table')).toContainText('4.127');
    const over = await page.evaluate(() => {
      const r0 = document.querySelector('[data-testid="qt-root"]') as HTMLElement;
      const box = r0.getBoundingClientRect();
      const out: string[] = [];
      for (const el of r0.querySelectorAll<HTMLElement>('*')) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(String(el.className?.baseVal ?? el.className ?? el.tagName));
      }
      return out;
    });
    expect(over).toEqual([]);
    expect(errors).toEqual([]);
  });
});

test.describe('P10.F1 cells and page', () => {
  test('Cells 1 to 3 print the numbers of the lesson', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runners = page.locator('.runner');
    for (const [k, exp] of [
      [0, ['32 4.5 4.625', '128 4.125 4.15625', '64 4.25 4.3125', '16 14.48 GB', '14.5 ms', '4.125 3.73 GB', '3.7 ms']],
      [1, ['scale 0.007087', 'q [-87   7  44 127]', 'error [ 0.0035 -0.0004  0.0018  0.    ]', 'with outlier [ -1   0   0   1 127]', 'sym. step 0.01496', 'zero point -14', 'codes [  0  43  57 255]', 'sym err 0.0063', 'zp err 0.0024']],
      [2, ['outlier 3.87', 'plain var 0.0378', 'tensor 0.0232', 'row 0.0058', 'group 0.0016']],
    ] as [number, string[]][]) {
      const r = runners.nth(k);
      await ready(r);
      await r.getByRole('button', { name: /Run/ }).click();
      for (const e of exp) await expect(r.locator('.runner-out')).toContainText(e, { timeout: 90_000 });
    }
  });

  test('no code line in a runnable cell is longer than 36 characters, and every cell keeps its indentation', async ({ page }) => {
    await page.goto(URL);
    const info = await page.evaluate(() => {
      const out: { max: number; indented: boolean }[] = [];
      for (const ta of document.querySelectorAll('textarea')) {
        const lines = ta.value.split('\n');
        out.push({ max: Math.max(...lines.map((l) => l.length)), indented: lines.some((l) => /^ {2}\S/.test(l)) });
      }
      return out;
    });
    expect(info.length).toBe(3);
    for (const i of info) expect(i.max).toBeLessThanOrEqual(36);
    expect(info[0].indented).toBe(true);
    expect(info[2].indented).toBe(true);
  });

  test('every static code line fits (38 outside tabs, 33 inside)', async ({ page }) => {
    await page.goto(URL);
    const tab = page.getByRole('tab', { name: 'Code' });
    await tab.scrollIntoViewIfNeeded();
    await tab.click();
    const lens = await page.evaluate(() => Array.from(document.querySelectorAll('pre code')).map((c) => Math.max(...(c.textContent ?? '').split('\n').map((l) => l.length))));
    for (const l of lens) expect(l).toBeLessThanOrEqual(38);
    const inTab = await page.evaluate(() => Array.from(document.querySelectorAll('[role="tabpanel"] pre code')).map((c) => Math.max(...(c.textContent ?? '').split('\n').map((l) => l.length))));
    for (const l of inTab) expect(l).toBeLessThanOrEqual(33);
  });

  test('numbers, names and quotations in the text match the plan', async ({ page }) => {
    await page.goto(URL);
    const text = ((await page.locator('main').textContent()) ?? '').replace(/−/g, '-').replace(/\s+/g, ' ');
    for (const s of ['7.24 billion', '14.48', '14.5 ms', '3.7 ms', '36.1 GB', '0.007087', '-0.6165', '0.0496', '0.3118', '0.787', '0.01496', '0.00706', '0.0063', '0.0024',
      '4.125', '4.0625', '1,536', '9.31', '16.7', '0.559', '99.7%', '0.00057', '0.0232', '0.0378', '0.0058', '0.0016',
      '4.06', '4.07', '4.36', '4.52',
      'LLM.int8()', 'SmoothQuant', 'GPTQ', 'AWQ', 'NF4', 'GGUF', 'Q4_K_M', 'Q8_0', 'Q4_0', 'Q4_K', 'Q6_K', '4.8944', '4.58 GiB', '14.96 GiB', '16.0005', '8.5008', '6.5633', '3.1593',
      '6.0', '150,000', '600', '19.08', '14.59', '12.45', '13.94',
      '4.2 hours', '3.8 hours', '128 random segments', '10.54', '8.37', '8.68', '8.45', '8.34', '7.3',
      '11.39', '23.54', '22.37', '24.23', '10.86', '11.92', '12.36',
      '0.373', '0.127', '4.127', '34.34', '31.07', '29.48', '27.41',
      '0.2192', '0.0252', '0.3749', '262,144', '16,384', '32,768', '106,168,320', '134,515,008', '28,311,552', '269 MB', '112 MB',
      'P10.C2', 'P10.B4', 'P10.B5', 'P10.F2', 'P10.F3', 'P10.F4', 'P10.E3', 'P10.G1', 'P1.G1', 'Frantar', 'Lin et al.', 'Xiao', 'Dettmers']) {
      expect(text, s).toContain(s);
    }
  });

  test('tables and code never make the lesson body scroll sideways at 360 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const over = await page.evaluate(() => {
      const out: string[] = [];
      const vw = document.documentElement.clientWidth;
      for (const el of document.querySelectorAll<HTMLElement>('main table, main pre, main .runner')) {
        const r = el.getBoundingClientRect();
        if (r.right > vw + 0.5 || el.scrollWidth > el.clientWidth + 1) out.push(el.tagName + ' ' + el.className + ' ' + Math.round(r.right) + ' ' + el.scrollWidth + '/' + el.clientWidth);
      }
      return out;
    });
    expect(over).toEqual([]);
  });

  test('quiz options: the correct option is neither the longest (ties count) nor the shortest, and no explanation uses a position word', () => {
    const src = readFileSync(LESSON, 'utf8');
    const quiz = src.slice(src.indexOf('<Quiz'), src.indexOf(']} />'));
    const blocks = quiz.split('options: [').slice(1);
    expect(blocks.length).toBe(3);
    for (const blk of blocks) {
      const opts = [...blk.split('],')[0].matchAll(/^\s+"(.*)",\s*$/gm)].map((m) => m[1].length);
      expect(opts.length).toBe(4);
      const c = opts[0];
      expect(c).toBeLessThan(Math.max(...opts));
      expect(c).toBeGreaterThan(Math.min(...opts));
      expect(opts.filter((x) => x === c).length).toBe(1);
    }
    expect(quiz).not.toMatch(/\b(first|second|third|fourth|last) option\b/i);
    expect(quiz).not.toMatch(/\b(both|all of the above)\b/i);
  });
});
