import { test, expect, type Page, type Locator } from '@playwright/test';
import {
  allowedMatrix, countCells, fullCells, reachByLayer, countTrue, rowCount, type Params, type Pattern,
} from '../src/widgets/transformers/efficientFns';

const URL = '/transformers/efficient-attention-variants/';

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
const base: Params = { T: 16, causal: true, w: 4, s: 2, l: 4, g: 1, r: 2, seed: 0 };
const cells = (p: Pattern, o: Partial<Params> = {}) => countCells(allowedMatrix(p, { ...base, ...o }));

test('P7.13: the patterns give the numbers of the lesson', () => {
  // the counts of the first NumPy cell (T = 16, causal)
  expect(fullCells(16, true)).toBe(136);
  expect(cells('window')).toBe(58);
  expect(cells('dilated')).toBe(52);
  expect(cells('strided')).toBe(82);
  expect(cells('fixed')).toBe(64);
  expect(cells('global')).toBe(70);
  // window formula w T - w (w - 1) / 2 and the exercise
  const win = (T: number, w: number) => countCells(allowedMatrix('window', { ...base, T, w }));
  expect(win(16, 4)).toBe(4 * 16 - 6);
  expect(win(64, 8)).toBe(8 * 64 - 28);
  expect(1024 * 8192 - (1024 * 1023) / 2).toBe(7_864_832);
  expect(fullCells(8192, true)).toBe(33_558_528);
  // bigger window than the text: all causal cells
  expect(win(16, 16)).toBe(136);
  // non-causal window of 5: 2 * floor(5/2) + 1 keys in the middle
  const nc = allowedMatrix('window', { ...base, causal: false, w: 5 });
  expect(rowCount(nc, 8)).toBe(5);
  expect(rowCount(nc, 0)).toBe(3);
  // even w, non-causal: w + 1 keys (the widget label says so)
  expect(rowCount(allowedMatrix('window', { ...base, causal: false, w: 4 }), 8)).toBe(5);
  // quiz 4: window of 5, T = 100, global token at 50: 2 layers; the window alone needs 50
  const T100 = 100;
  const win5 = Array.from({ length: T100 }, (_, i) => Array.from({ length: T100 }, (_, j) => Math.abs(i - j) <= 2));
  const withG = win5.map((r, i) => r.map((v, j) => v || i === 50 || j === 50));
  const first = (A: boolean[][]) => reachByLayer(A, 99, 60).findIndex((r) => r[0]) + 1;
  expect(first(withG)).toBe(2);
  expect(first(win5)).toBe(50);
  // exercise 2: window 5 with 2 global tokens (first two positions) on 100 tokens
  expect(countCells(win5)).toBe(494);
  expect(countCells(allowedMatrix('global', { ...base, T: 100, causal: false, w: 5, g: 2 }))).toBe(880);
  // every row has its own cell (never an empty row), for every pattern and both causal settings
  for (const p of ['full', 'window', 'dilated', 'strided', 'fixed', 'global', 'bigbird'] as Pattern[]) {
    for (const causal of [true, false]) {
      for (const T of [16, 24, 32]) {
        const A = allowedMatrix(p, { ...base, T, causal, l: 5, r: 3 });
        for (let i = 0; i < T; i++) {
          expect(A[i][i], `${p} ${causal} ${T} ${i}`).toBe(true);
          if (causal) for (let j = i + 1; j < T; j++) expect(A[i][j]).toBe(false);
        }
      }
    }
  }
  // reach of the last token (second NumPy cell)
  const reach = (p: Pattern, o: Partial<Params> = {}) => reachByLayer(allowedMatrix(p, { ...base, ...o }), 15, 4).map(countTrue);
  expect(reach('window')).toEqual([4, 7, 10, 13]);
  expect(reach('dilated')).toEqual([4, 7, 8, 8]);
  expect(reach('strided')).toEqual([7, 16, 16, 16]);
  // L (w - 1) + 1
  for (const L of [1, 2, 3]) expect(reach('window')[L - 1]).toBe(L * 3 + 1);
  // window reaches token 0 after 5 layers
  expect(reachByLayer(allowedMatrix('window', base), 15, 5)[4][0]).toBe(true);
  expect(reachByLayer(allowedMatrix('window', base), 15, 4)[3][0]).toBe(false);
  // global token, bidirectional: every query reaches everything after 2 layers
  const g2 = reachByLayer(allowedMatrix('global', { ...base, causal: false }), 7, 2).map(countTrue);
  expect(g2[1]).toBe(16);
  // challenge: fixed pattern with c = 2 is not in the widget; the lesson numbers are in the python cell
  // lesson numbers at T = 4096 and 32768 (d = 768)
  const count = (T: number, l: number, w: number) => {
    let win2 = 0;
    for (let i = 0; i < T; i++) win2 += Math.min(i + 1, w);
    let st = 0;
    for (let i = 0; i < T; i++) {
      const s = new Set<number>();
      for (let j = Math.max(0, i - l); j <= i; j++) s.add(j);
      for (let j = i % l; j <= i; j += l) s.add(j);
      st += s.size;
    }
    return { win2, st };
  };
  const a = count(4096, 64, 512);
  expect(a.win2).toBe(1_966_336);
  expect(a.st).toBe(389_152);
  expect(4 * a.win2 * 768).toBeCloseTo(6.04e9, -7);
  const b = count(32768, 181, 512);
  expect(b.win2).toBe(16_646_400);
  expect(b.st).toBe(8_864_475);
  expect(4 * 4096 * 64 * 768).toBeCloseTo(8.05e8, -6);
  // seeds change the random keys, the same seed repeats
  const r1 = JSON.stringify(allowedMatrix('bigbird', { ...base, seed: 1 }));
  const r2 = JSON.stringify(allowedMatrix('bigbird', { ...base, seed: 2 }));
  expect(r1).not.toBe(r2);
  expect(r1).toBe(JSON.stringify(allowedMatrix('bigbird', { ...base, seed: 1 })));
});

test('P7.13: the widget counts cells and follows a query, by mouse and keyboard', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="ap-root"]');
  await ready(w);
  // start: window, causal, T = 16, w = 4, last query, 3 layers
  await expect(w).toHaveAttribute('data-pattern', 'window');
  await expect(w).toHaveAttribute('data-cells', '58');
  await expect(w).toHaveAttribute('data-full', '136');
  await expect(w).toHaveAttribute('data-reach', '4,7,10,13');
  await expect(t(w, 'ap-status')).toContainText('58 of 256 cells');
  await expect(t(w, 'ap-status')).toContainText('Query 15 reads 4 keys');
  await expect(t(w, 'ap-status')).toContainText('10 of 16');
  // hatched cells are blocked cells
  await expect(t(w, 'ap-cell-0-5')).toHaveAttribute('data-blocked', 'true');
  await expect(t(w, 'ap-cell-5-5')).toHaveAttribute('data-blocked', 'false');
  expect(await w.locator('[data-blocked="true"]').count()).toBe(256 - 58);
  // switch the patterns
  const expected: Record<string, string> = { full: '136', dilated: '52', strided: '82', fixed: '64', global: '70' };
  for (const [id, n] of Object.entries(expected)) {
    await t(w, `ap-pat-${id}`).click();
    await expect(w).toHaveAttribute('data-cells', n);
    await expect(t(w, `ap-pat-${id}`)).toHaveAttribute('aria-pressed', 'true');
  }
  await t(w, 'ap-pat-bigbird').click();
  const nb = Number(await w.getAttribute('data-cells'));
  expect(nb).toBeGreaterThan(70);
  expect(nb).toBeLessThanOrEqual(70 + 2 * 16);
  // causal off: full table is T x T
  await t(w, 'ap-pat-full').click();
  await t(w, 'ap-causal').click();
  await expect(w).toHaveAttribute('data-cells', '256');
  await expect(w).toHaveAttribute('data-full', '256');
  // global + window, not causal, query in the middle: all tokens after 2 layers
  await t(w, 'ap-pat-global').click();
  await t(w, 'ap-up').click();
  await expect(w).toHaveAttribute('data-query', '14');
  const reach = (await w.getAttribute('data-reach'))!.split(',').map(Number);
  expect(reach[1]).toBe(16);
  // keyboard: the focused table moves the query
  await t(w, 'ap-board').focus();
  await page.keyboard.press('Home');
  await expect(w).toHaveAttribute('data-query', '0');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(w).toHaveAttribute('data-query', '2');
  await page.keyboard.press('End');
  await expect(w).toHaveAttribute('data-query', '15');
  await page.keyboard.press('ArrowDown');
  await expect(w).toHaveAttribute('data-query', '15');
  // T buttons keep the query inside the table
  await t(w, 'ap-T-32').click();
  await expect(w).toHaveAttribute('data-t', '32');
  await t(w, 'ap-board').focus();
  await page.keyboard.press('End');
  await expect(w).toHaveAttribute('data-query', '31');
  await t(w, 'ap-T-16').click();
  await expect(w).toHaveAttribute('data-query', '15');
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P7.13: widget stays inside a 360 px phone, labels do not overlap, updates quickly', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(URL);
  const w = page.locator('[data-testid="ap-root"]');
  await ready(w);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(360);
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  for (const id of ['bigbird', 'strided', 'window']) {
    await t(w, `ap-pat-${id}`).click();
    await t(w, 'ap-T-32').click();
    const overlaps = await w.evaluate((root) => {
      const out: string[] = [];
      const items = Array.from(root.querySelectorAll('svg text')).map((e) => ({ s: e.textContent ?? '', r: e.getBoundingClientRect() }));
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i].r, b = items[j].r;
          if (a.width === 0 || b.width === 0) continue;
          const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
          const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (ox > 0.5 && oy > 0.5) out.push(`${items[i].s} / ${items[j].s}`);
        }
      }
      return out;
    });
    expect(overlaps).toEqual([]);
  }
  // update time: change the pattern and the query many times
  const ms = await w.evaluate(async (el) => {
    const btn = (id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
    const ids = ['ap-pat-full', 'ap-pat-window', 'ap-pat-strided', 'ap-pat-bigbird', 'ap-pat-global', 'ap-down', 'ap-up'];
    const t0 = performance.now();
    for (let i = 0; i < 14; i++) {
      btn(ids[i % ids.length]).click();
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    }
    return (performance.now() - t0) / 14;
  });
  console.log('P7.13 mean update ms (no throttling)', ms.toFixed(1));
  expect(ms).toBeLessThan(300);
});

test('P7.13: static code blocks fit a 360 px phone', async ({ page }) => {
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

test('P7.13: the text quotes the numbers of the lesson', async ({ page }) => {
  await page.goto(URL);
  const body = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  for (const s of ['134,217,728', '8,589,934,592', '131', '5,120', '99,840', '0.9999992', '0.760', '89.54', '2.24']) expect(body).toContain(s);
});

test('P7.13: Python cells print the numbers of the lesson', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  const run = async (i: number) => {
    await ready(runners.nth(i));
    await runners.nth(i).getByRole('button', { name: /Run/ }).click();
    return runners.nth(i).locator('.runner-out');
  };
  const o0 = await run(0);
  await expect(o0).toContainText('same numbers: True', { timeout: 90_000 });
  await expect(o0).toContainText('causal matches: True');
  await expect(o0).toContainText('state: 20 numbers');
  const o1 = await run(1);
  await expect(o1).toContainText('fixed l=4', { timeout: 90_000 });
  const txt1 = await o1.innerText();
  for (const s of ['full             136 of 256', 'window w=4       58 of 256', 'strided l=4      82 of 256', 'fixed l=4        64 of 256', 'global+window    70 of 256']) {
    expect(txt1.replace(/[ ]+/g, ' ')).toContain(s.replace(/[ ]+/g, ' '));
  }
  const o2 = await run(2);
  await expect(o2).toContainText('window reaches token 0 after 5 layers', { timeout: 90_000 });
  await expect(o2).toContainText('[4, 7, 10, 13]');
  await expect(o2).toContainText('[4, 7, 8, 8]');
  await expect(o2).toContainText('[7, 16, 16, 16]');
  const o3 = await run(3);
  await expect(o3).toContainText('4096', { timeout: 90_000 });
  console.log('timing cell output', (await o3.innerText()).replace(/\n/g, ' | '));
});
