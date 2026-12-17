import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { PHONE_MS } from './phone-budget';

const URL = '/electives/pruning-and-model-compression/';
const LESSON = 'src/content/lessons/electives/pruning-and-model-compression/index.mdx';
const D = JSON.parse(readFileSync('src/widgets/electives/pruneData.json', 'utf8'));
const N: number = D.n_weights;
const NT: number = D.n_test;
const NS: number = D.n_seeds;
const ALIVE: number[] = D.alive;
type Id = 'oneshot' | 'oneshot_ft' | 'iter_ft' | 'imp' | 'reinit' | 'random';
const IDS: Id[] = ['oneshot', 'oneshot_ft', 'iter_ft', 'imp', 'reinit', 'random'];
const col = (m: string, k: number): number[] => D.acc[m].map((r: number[]) => r[k]);
const mean = (m: string, k: number) => (100 * col(m, k).reduce((a, b) => a + b, 0)) / (NS * NT);
const f1 = (x: number) => (Math.round(x * 10) / 10).toFixed(1);
const DENSE = (100 * (D.dense.test as number[]).reduce((a, b) => a + b, 0)) / (NS * NT);
const sparsity = (k: number) => 100 - (100 * ALIVE[k]) / N;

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
const pl = (page: Page) => page.locator('[data-testid="pl-root"]');
const pt = (page: Page) => page.locator('[data-testid="pt-root"]');
const wide = (page: Page, rootId: string) => page.evaluate((rid) => {
  const r0 = document.querySelector(`[data-testid="${rid}"]`) as HTMLElement;
  const box = r0.getBoundingClientRect();
  const out: string[] = [];
  for (const el of r0.querySelectorAll<HTMLElement>('*')) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(String(el.className?.baseVal ?? el.className ?? el.tagName));
    if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') out.push('text overflow: ' + String(el.className?.baseVal ?? el.className ?? el.tagName));
  }
  return out;
}, rootId);
const setRange = (loc: Locator, v: number) => loc.evaluate((el, x) => {
  const inp = el as HTMLInputElement;
  inp.value = String(x);
  inp.dispatchEvent(new Event('input', { bubbles: true }));
}, v);

test.describe('P11.8 maths', () => {
  test('the recorded data are consistent', () => {
    expect(N).toBe(6464);
    expect(D.layer_sizes).toEqual([4096, 2048, 320]);
    expect(D.layer_sizes.reduce((a: number, b: number) => a + b, 0)).toBe(N);
    expect(NS).toBe(20);
    expect(NT).toBe(270);
    expect(ALIVE.length).toBe(22);
    expect(ALIVE[0]).toBe(N);
    for (let k = 1; k < ALIVE.length; k++) expect(ALIVE[k]).toBe(ALIVE[k - 1] - Math.round(0.2 * ALIVE[k - 1]));
    for (const m of Object.keys(D.acc)) {
      expect(D.acc[m].length).toBe(NS);
      for (const row of D.acc[m]) { expect(row.length).toBe(22); for (const c of row) { expect(c).toBeGreaterThanOrEqual(0); expect(c).toBeLessThanOrEqual(NT); } }
    }
    const s0 = D.seed0;
    for (let k = 0; k < 22; k++) {
      expect(s0.layer_oneshot[k].reduce((a: number, b: number) => a + b, 0)).toBe(ALIVE[k]);
      expect(s0.layer_imp[k].reduce((a: number, b: number) => a + b, 0)).toBe(ALIVE[k]);
      // the first-layer pictures count the same weights as the layer counts; the random mask copies the ticket's layer counts
      expect(s0.px_oneshot[k].reduce((a: number, b: number) => a + b, 0)).toBe(s0.layer_oneshot[k][0]);
      expect(s0.px_imp[k].reduce((a: number, b: number) => a + b, 0)).toBe(s0.layer_imp[k][0]);
      expect(s0.px_random[k].reduce((a: number, b: number) => a + b, 0)).toBe(s0.layer_imp[k][0]);
      // the grid of the threshold widget keeps exactly the weights that the layer count says
      let kept = 0;
      for (const row of s0.dense_w1) for (const w of row) if (Math.abs(w) > s0.thr[k]) kept++;
      expect(kept, `first layer at stop ${k}`).toBe(s0.layer_oneshot[k][0]);
    }
    // every stop of the first-layer mask is nested: the ticket keeps fewer weights as k grows
    for (let k = 1; k < 22; k++) expect(s0.layer_imp[k][0]).toBeLessThanOrEqual(s0.layer_imp[k - 1][0]);
  });

  test('numbers quoted in the text (means over 20 runs, one decimal)', () => {
    expect(f1(DENSE)).toBe('98.2');
    expect(Math.min(...D.dense.test)).toBe(263);
    expect(Math.max(...D.dense.test)).toBe(267);
    const want: Record<number, Record<string, string>> = {
      3: { oneshot: '95.2', oneshot_ft: '98.4', iter_ft: '98.6', imp: '98.4', reinit: '97.7', random: '97.6' },
      5: { oneshot: '87.0' },
      7: { oneshot: '72.2', oneshot_ft: '98.0', iter_ft: '97.0', imp: '97.9', reinit: '95.8', random: '95.1' },
      10: { oneshot: '41.0', oneshot_ft: '95.1', iter_ft: '94.8', imp: '97.3', reinit: '92.5', random: '90.5' },
      14: { oneshot: '18.3', oneshot_ft: '78.0', iter_ft: '84.8', imp: '92.7', reinit: '72.4', random: '46.3' },
      21: { oneshot: '9.7', oneshot_ft: '15.3', iter_ft: '23.4', imp: '63.6', reinit: '20.8', random: '9.7' },
    };
    for (const [k, row] of Object.entries(want)) for (const [m, v] of Object.entries(row)) expect(f1(mean(m, Number(k))), `${m} at stop ${k}`).toBe(v);
    // sparsities and weights kept at the quoted stops
    expect([3, 5, 7, 8, 10, 14, 21].map((k) => f1(sparsity(k)))).toEqual(['48.8', '67.2', '79.0', '83.2', '89.3', '95.6', '99.1']);
    expect([7, 10, 14, 21].map((k) => ALIVE[k])).toEqual([1355, 694, 284, 60]);
    // the random mask over the whole network and the layer-wise one-shot cut
    expect(f1(mean('random_global', 10))).toBe('84.1');
    expect(f1(mean('oneshot_layer', 5))).toBe('78.3');
    expect(f1(mean('oneshot', 5))).toBe('87.0');
    // spreads of the 20 runs at 89.3 percent pruned, and at 99.1 percent for the ticket
    expect([Math.min(...col('imp', 10)), Math.max(...col('imp', 10))]).toEqual([259, 268]);
    expect([Math.min(...col('oneshot_ft', 10)), Math.max(...col('oneshot_ft', 10))]).toEqual([250, 262]);
    expect([Math.min(...col('imp', 21)), Math.max(...col('imp', 21))]).toEqual([140, 191]);
    // paired comparisons quoted in the text
    const wins = (a: string, b: string, k: number) => col(a, k).filter((v, i) => v > col(b, k)[i]).length;
    expect(wins('imp', 'reinit', 10)).toBe(20);
    expect(wins('imp', 'random', 10)).toBe(20);
    expect(wins('imp', 'reinit', 7)).toBe(19);
    expect(wins('iter_ft', 'oneshot_ft', 14)).toBe(20);
    expect(wins('iter_ft', 'oneshot_ft', 7)).toBe(2);
    // the "within one point of dense" stops
    const within = (m: string) => Array.from({ length: 22 }, (_, k) => k).filter((k) => mean(m, k) >= DENSE - 1).pop();
    expect(f1(sparsity(within('imp')!))).toBe('89.3');
    expect(f1(sparsity(within('oneshot_ft')!))).toBe('83.2');
    expect(f1(sparsity(within('iter_ft')!))).toBe('73.8');
    expect(f1(sparsity(within('random')!))).toBe('59.0');
    // rounds against one cut: 98.0 vs 97.0 at 79.0, 95.1 vs 94.8 at 89.3; one digit is 0.37 points; once at 83.2 is 0.98 below dense
    expect([f1(mean('oneshot_ft', 7)), f1(mean('iter_ft', 7)), f1(mean('oneshot_ft', 10)), f1(mean('iter_ft', 10))]).toEqual(['98.0', '97.0', '95.1', '94.8']);
    expect(f1(100 / 270)).toBe('0.4');
    expect((DENSE - mean('oneshot_ft', 8)).toFixed(2)).toBe('0.98');
    // all methods that train are within a point of dense at 48.8 percent (97.6 to 98.6)
    expect(Math.min(...['oneshot_ft', 'iter_ft', 'imp', 'reinit', 'random'].map((m) => mean(m, 3)))).toBeGreaterThan(DENSE - 1);
    // seed 0 numbers: the global cut of the threshold widget at 89.3 percent
    expect(D.seed0.layer_oneshot[10]).toEqual([374, 229, 91]);
    expect(D.seed0.thr[10]).toBeCloseTo(0.367032, 5);
    expect((100 * 374) / 4096).toBeCloseTo(9.13, 2);
    expect((100 * 91) / 320).toBeCloseTo(28.44, 2);
    expect([4096, 2048, 320].map((s) => Math.round((ALIVE[10] / N) * s))).toEqual([440, 220, 34]);
  });

  test('worked examples and exercises of the text', () => {
    // the 2x3 matrix
    const W = [[0.9, -0.05, 0.4], [-0.7, 0.1, 0.02]];
    const x = [1, 2, 3];
    const mv = (M: number[][]) => M.map((r) => r.reduce((a, w, j) => a + w * x[j], 0));
    expect(mv(W)[0]).toBeCloseTo(2.0, 12);
    expect(mv(W)[1]).toBeCloseTo(-0.44, 12);
    const thr = [...W.flat().map(Math.abs)].sort((a, b) => a - b)[2];
    expect(thr).toBe(0.1);
    const P = W.map((r) => r.map((w) => (Math.abs(w) > thr ? w : 0)));
    expect(P).toEqual([[0.9, 0, 0.4], [-0.7, 0, 0]]);
    expect(mv(P)[0]).toBeCloseTo(2.1, 12);
    expect(mv(P)[1]).toBeCloseTo(-0.7, 12);
    // hidden-unit removal and layer sizes
    expect(64 * 64 + 32 * 64 + 10 * 32).toBe(6464);
    expect(32 * 64 + 32 * 32 + 10 * 32).toBe(3392);
    expect(f1((100 * (6464 - 3392)) / 6464)).toBe('47.5');
    // CSR example
    const nnz = 100000;
    const dense = 1000 * 1000 * 2;
    const csr = nnz * 2 + nnz * 2 + 1001 * 4;
    expect(dense).toBe(2000000);
    expect(csr).toBe(404004);
    expect(dense / csr).toBeCloseTo(4.95, 2);
    // 2:4
    expect(2 * 16 + 2 * 2).toBe(36);
    expect((64 - 36) / 64).toBeCloseTo(0.4375, 10);
    // energy ratio and AlexNet size
    expect(640 / 3.7).toBeCloseTo(173, 0);
    expect((61e6 * 4) / 1e6).toBe(244);
    // gradual schedule
    const s = (f: number, sf: number) => sf + (0 - sf) * (1 - f) ** 3;
    expect(s(0.25, 0.9)).toBeCloseTo(0.5203125, 10);
    expect(s(0.5, 0.9)).toBeCloseTo(0.7875, 10);
    expect(s(0.75, 0.9)).toBeCloseTo(0.8859375, 10);
        // rounds
    expect(0.8 ** 10).toBeCloseTo(0.107, 3);
    expect(0.8 ** 21).toBeCloseTo(0.0092, 4);
    expect(Math.ceil(Math.log(0.05) / Math.log(0.8))).toBe(14);
    expect(0.8 ** 14).toBeCloseTo(0.044, 3);
    expect(0.8 ** 13).toBeCloseTo(0.055, 3);
    // exercise 3: CSR at 95 percent zeros
    const csr95 = 50000 * 4 + 1001 * 4;
    expect(csr95).toBe(204004);
    expect(dense / csr95).toBeCloseTo(9.8, 1);
    expect(0.05 * 1e6 * 4 + 4004).toBe(csr95);
    // exercise 1: global cut on six weights
    const all = [0.5, -0.1, 0.3, 0.05, -0.4, 0.2].map(Math.abs).sort((a, b) => a - b);
    expect(all.slice(0, 3)).toEqual([0.05, 0.1, 0.2]);
    // Wanda example
    expect([0.5 * 1, 0.2 * 10]).toEqual([0.5, 2]);
    // Try-it network: 64*32 + 32*10 weights, 32 + 10 biases; 90 percent leaves 237
    expect(64 * 32 + 32 * 10).toBe(2368);
    expect(32 + 10).toBe(42);
    expect(2368 - Math.floor(0.9 * 2368)).toBe(237);
  });
});

test.describe('P11.8 accuracy widget', () => {
  test('methods, slider and table agree with the recorded runs', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = pl(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-k', '10');
    await expect(t(w, 'pl-when')).toContainText('694 of 6,464 weights kept');
    // default: four methods on
    for (const id of ['oneshot', 'oneshot_ft', 'imp', 'random'] as Id[]) await expect(t(w, `pl-mean-${id}`)).toHaveText(`${f1(mean(id, 10))}%`);
    await expect(t(w, 'pl-mean-reinit')).toHaveCount(0);
    await expect(t(w, 'pl-mean-iter_ft')).toHaveCount(0);
    for (const id of ['reinit', 'iter_ft'] as Id[]) {
      await t(w, `pl-tog-${id}`).click();
      await expect(t(w, `pl-tog-${id}`)).toHaveAttribute('aria-pressed', 'true');
    }
    await setRange(w.locator('input[type=range]'), 14);
    await expect(w).toHaveAttribute('data-k', '14');
    await expect(t(w, 'pl-when')).toContainText('284 of 6,464 weights kept');
    for (const id of IDS) await expect(t(w, `pl-mean-${id}`)).toHaveText(`${f1(mean(id, 14))}%`);
    await expect(t(w, 'pl-mean-imp')).toHaveText('92.7%');
    await expect(t(w, 'pl-mean-iter_ft')).toHaveText('84.8%');
    await expect(t(w, 'pl-mean-reinit')).toHaveText('72.4%');
    // switching a method off removes its row
    await t(w, 'pl-tog-oneshot').click();
    await expect(t(w, 'pl-row-oneshot')).toHaveCount(0);
    await expect(t(w, 'pl-tog-oneshot')).toHaveAttribute('aria-pressed', 'false');
    // the pictures count the same weights as the data
    await setRange(w.locator('input[type=range]'), 10);
    await expect(t(w, 'pl-l1-oneshot')).toHaveText(String(D.seed0.layer_oneshot[10][0]));
    await expect(t(w, 'pl-l1-imp')).toHaveText(String(D.seed0.layer_imp[10][0]));
    await expect(t(w, 'pl-l1-random')).toHaveText(String(D.seed0.layer_imp[10][0]));
    // ends of the slider
    await setRange(w.locator('input[type=range]'), 0);
    await expect(t(w, 'pl-l1-imp')).toHaveText('4,096');
    await setRange(w.locator('input[type=range]'), 21);
    await expect(t(w, 'pl-when')).toContainText('60 of 6,464 weights kept');
    expect(errors).toEqual([]);
  });

  test('the slider works by keyboard', async ({ page }) => {
    await page.goto(URL);
    const w = pl(page);
    await ready(w);
    const sl = w.locator('input[type=range]');
    await sl.focus();
    await page.keyboard.press('ArrowRight');
    await expect(w).toHaveAttribute('data-k', '11');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(w).toHaveAttribute('data-k', '9');
    await page.keyboard.press('End');
    await expect(w).toHaveAttribute('data-k', '21');
    await page.keyboard.press('Home');
    await expect(w).toHaveAttribute('data-k', '0');
    await expect(t(w, 'pl-mean-imp')).toHaveText(`${f1(DENSE)}%`);
    // a method button keeps focus after it is pressed
    await t(w, 'pl-tog-reinit').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'pl-tog-reinit')).toBeFocused();
    await expect(t(w, 'pl-tog-reinit')).toHaveAttribute('aria-pressed', 'true');
  });

  test('threshold widget: cut, grid and layer counts follow the data', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = pt(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-k', '10');
    await expect(t(w, 'pt-when')).toContainText('0.3670');
    await expect(t(w, 'pt-when')).toContainText('694 of 6,464');
    await expect(t(w, 'pt-global-0')).toHaveText('374 of 4,096');
    await expect(t(w, 'pt-global-2')).toHaveText('91 of 320');
    await expect(t(w, 'pt-even-0')).toHaveText('440 of 4,096');
    await expect(t(w, 'pt-even-2')).toHaveText('34 of 320');
    await expect(t(w, 'pt-l1')).toHaveText('374');
    for (const k of [0, 3, 14, 21]) {
      await setRange(w.locator('input[type=range]'), k);
      await expect(w).toHaveAttribute('data-k', String(k));
      await expect(t(w, 'pt-l1')).toHaveText(D.seed0.layer_oneshot[k][0].toLocaleString('en-US'));
      for (let i = 0; i < 3; i++) await expect(t(w, `pt-global-${i}`)).toContainText(String(D.seed0.layer_oneshot[k][i].toLocaleString('en-US')));
    }
    await setRange(w.locator('input[type=range]'), 0);
    await expect(t(w, 'pt-when')).toContainText('Nothing is cut');
    expect(errors).toEqual([]);
  });

  test('no horizontal overflow at the phone width, no animation', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    for (const [rootId, loc] of [['pl-root', pl(page)], ['pt-root', pt(page)]] as [string, Locator][]) {
      await ready(loc);
      expect(await wide(page, rootId)).toEqual([]);
      await setRange(loc.locator('input[type=range]'), 21);
      expect(await wide(page, rootId)).toEqual([]);
      await setRange(loc.locator('input[type=range]'), 0);
      expect(await wide(page, rootId)).toEqual([]);
    }
    const w = pl(page);
    for (const id of IDS) if ((await t(w, `pl-tog-${id}`).getAttribute('aria-pressed')) !== 'true') await t(w, `pl-tog-${id}`).click();
    expect(await wide(page, 'pl-root')).toEqual([]);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });

  test('widget updates stay within the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.goto(URL);
    const a = pl(page);
    const b = pt(page);
    await ready(a);
    await ready(b);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await a.locator('input[type=range]').evaluate((el) => el.setAttribute('data-testid', 'pl-s'));
    await b.locator('input[type=range]').evaluate((el) => el.setAttribute('data-testid', 'pt-s'));
    const act = (kind: string, id: string, v?: number) => page.evaluate(async ([k, tid, x]) => {
      const el = document.querySelector(`[data-testid="${tid}"]`) as HTMLElement;
      const t0 = performance.now();
      if (k === 'click') el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      else { const inp = el as HTMLInputElement; inp.value = String(x); inp.dispatchEvent(new Event('input', { bubbles: true })); }
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, [kind, id, v] as [string, string, number | undefined]);
    const ds = [
      await act('click', 'pl-tog-reinit'),
      await act('click', 'pl-tog-iter_ft'),
      await act('range', 'pl-s', 3),
      await act('range', 'pl-s', 21),
      await act('range', 'pl-s', 14),
      await act('range', 'pt-s', 2),
      await act('range', 'pt-s', 17),
      await act('range', 'pt-s', 0),
    ];
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P11.8 widget updates at 4x slowdown: ${ds.map((d) => d.toFixed(1)).join(', ')} ms (budget ${PHONE_MS})`);
    for (const d of ds) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P11.8 cells and page', () => {
  const cells = () => {
    const src = readFileSync(LESSON, 'utf8');
    return [...src.matchAll(/<MlpDataRunner[^>]*?code=\{`(.*?)`\}\s*expected=\{`(.*?)`\}/gs)].map((m) => ({ code: m[1], expected: m[2] }));
  };

  test('the two cells print what the text and the page say', () => {
    const c = cells();
    expect(c.length).toBe(2);
    const r = spawnSync('python3', ['-I', '-c', c.map((x) => x.code).join('\n')], { encoding: 'utf8', cwd: 'public/data' });
    // the cells open "digits-8x8.txt" in the working directory, like Pyodide's file system
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout.trim()).toBe(c.map((x) => x.expected).join('\n').trim());
    expect(r.stdout).toContain('weights: 2368');
    expect(r.stdout).toContain('accuracy: 0.985');
    expect(r.stdout).toContain('0.9 237.0 0.752 0.933');
    expect(r.stdout).toContain('[136, 101]');
  });

  test('no line of a cell is longer than 36 characters', async ({ page }) => {
    await page.goto(URL);
    const info = await page.evaluate(() => Array.from(document.querySelectorAll('textarea')).map((ta) => Math.max(...ta.value.split('\n').map((l) => l.length))));
    expect(info.length).toBe(2);
    for (const m of info) expect(m).toBeLessThanOrEqual(36);
  });

  test('the Code tab block fits (33 characters)', () => {
    const src = readFileSync(LESSON, 'utf8');
    const tab = src.slice(src.indexOf('<Tab name="Code">'));
    const code = tab.split('```python')[1].split('```')[0];
    for (const l of code.split('\n')) expect(l.length, l).toBeLessThanOrEqual(33);
  });

  test('quiz options: the correct option is neither the longest (ties count) nor the shortest in most questions, no position words', () => {
    const src = readFileSync(LESSON, 'utf8');
    const quiz = src.slice(src.indexOf('<Quiz'), src.indexOf(']} />'));
    const blocks = quiz.split('options: [').slice(1);
    expect(blocks.length).toBe(3);
    let shortest = 0;
    for (const blk of blocks) {
      const opts = [...blk.split('],')[0].matchAll(/^\s+'(.*)',\s*$/gm)].map((m) => m[1].length);
      expect(opts.length).toBe(4);
      expect(opts[0]).toBeLessThan(Math.max(...opts));
      if (opts[0] === Math.min(...opts)) shortest++;
    }
    expect(shortest).toBeLessThan(blocks.length);
    expect([...quiz.matchAll(/explain: '(.*)',$/gm)].map((m) => m[1]).join(' ')).not.toMatch(/\b(first|second|third|fourth|last) (option|choice|answer)\b/i);
  });

  test('page: no first person, no sideways scrolling, height within the limit', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const text = await page.locator('main').innerText();
    expect(text).not.toMatch(/\bI (checked|ran|measured|tried)\b|\bmy run\b|\bwe\b/i);
    const over = await page.evaluate(() => Array.from(document.querySelectorAll('main table, main pre')).filter((e) => e.scrollWidth > e.clientWidth + 1 && !e.closest('[data-testid="pl-root"]') && !e.closest('[data-testid="pt-root"]')).map((e) => e.tagName + ':' + (e.textContent ?? '').slice(0, 30)));
    expect(over).toEqual([]);
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    console.log(`P11.8 page height at 360 px: ${h}`);
    expect(h).toBeLessThanOrEqual(29000);
  });
});
