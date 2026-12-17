import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';
import { MODES, N, FEATURES, EDGES, run, step, weights, seen, spread, maxEntry, DEG_TILDE, NEIGHBOURS, HOPS, type Mode } from '../src/widgets/electives/gnnFlow';
import { ORDERS, adjacency, features, meanLayer, byName, flatten } from '../src/widgets/electives/gnnPermutation';

const URL = '/electives/graph-neural-networks/';
const LESSON = 'src/content/lessons/electives/graph-neural-networks/index.mdx';
const REF = JSON.parse(readFileSync('tests/data/P11.1-reference.json', 'utf8'));
const REFMODE: Record<Mode, string> = { sum: 'sum', mean: 'mean', gcn: 'gcn', att: 'att' };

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
const gf = (page: Page) => page.locator('[data-testid="gf-root"]');
const gp = (page: Page) => page.locator('[data-testid="gp-root"]');
const num = async (w: Locator, attr: string) => Number(await w.getAttribute(attr));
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

test.describe('P11.1 maths', () => {
  test('the TypeScript message passing equals the NumPy reference for all four rules', () => {
    expect(EDGES).toEqual(REF.edges);
    expect(FEATURES).toEqual(REF.X);
    expect(DEG_TILDE).toEqual(REF.degTilde);
    for (const m of MODES) {
      const H = run(m, 30);
      const R = REF[REFMODE[m]];
      for (const k of [0, 1, 2, 3, 5, 10, 20, 30]) {
        H[k].forEach((row, i) => row.forEach((v, c) => expect(v / R.H[k][i][c] || 1, `${m} k=${k} node ${i}`).toBeCloseTo(1, 9)));
        expect(spread(H[k]), `${m} spread ${k}`).toBeCloseTo(R.spread[k], 10);
        expect(maxEntry(H[k]) / R.maxEntry[k], `${m} max ${k}`).toBeCloseTo(1, 9);
      }
    }
    const w0 = weights('att', FEATURES);
    NEIGHBOURS.forEach((nb, i) => nb.forEach((j, tt) => expect(w0[i][tt]).toBeCloseTo(REF.att0[i][j], 10)));
  });

  test('numbers quoted in the text', () => {
    const r1 = (m: Mode) => step(m, FEATURES)[5];
    expect(r1('mean')[0]).toBeCloseTo(0.3, 12); expect(r1('mean')[1]).toBeCloseTo(0.7, 12);
    expect(r1('sum')[0]).toBeCloseTo(1.2, 12); expect(r1('sum')[1]).toBeCloseTo(2.8, 12);
    expect(r1('gcn').map((v) => +v.toFixed(4))).toEqual([0.3348, 0.7425]);
    expect(r1('att').map((v) => +v.toFixed(4))).toEqual([0.4756, 0.5244]);
    const sp = (m: Mode, k: number) => +spread(run(m, 30)[k]).toFixed(3);
    expect([sp('mean', 0), sp('mean', 10), sp('mean', 30)]).toEqual([0.427, 0.254, 0.101]);
    expect([sp('gcn', 10), sp('gcn', 30)]).toEqual([0.254, 0.101]);
    expect([sp('att', 10), sp('att', 30)]).toEqual([0.069, 0.023]);
    expect([sp('sum', 10), sp('sum', 30)]).toEqual([0.263, 0.11]);
    const mx = run('sum', 10).map(maxEntry);
    expect(+mx[1].toFixed(1)).toBe(3.7);
    expect(Math.round(mx[10])).toBe(455511);
    const counts = (s: number) => Array.from({ length: 7 }, (_, k) => seen(s, k).length);
    expect(counts(0)).toEqual([1, 3, 4, 5, 6, 8, 10]);
    expect(counts(5).slice(0, 5)).toEqual([1, 4, 7, 9, 10]);
    expect(counts(9)).toEqual([1, 3, 5, 6, 7, 9, 10]);
    expect(seen(9, 2).length).toBe(5);
    expect(seen(9, 5).length).toBe(9);
    const a = weights('att', FEATURES);
    expect(NEIGHBOURS[4]).toEqual([4, 3, 5]);
    expect(a[4].map((v) => +v.toFixed(3))).toEqual([0.642, 0.352, 0.005]);
    expect(NEIGHBOURS[5]).toEqual([5, 4, 6, 7]);
    expect(a[5].map((v) => +v.toFixed(3))).toEqual([0.178, 0.464, 0.158, 0.2]);
    for (const row of a) expect(row.reduce((x, y) => x + y, 0)).toBeCloseTo(1, 12);
    expect(DEG_TILDE.every((d) => d === 3 || d === 4)).toBe(true);
  });

  test('after k rounds a node depends only on nodes within k hops (all four rules)', () => {
    for (const m of MODES) {
      for (const k of [1, 2, 3]) {
        const base = run(m, k)[k];
        for (let src = 0; src < N; src++) {
          const alt = FEATURES.map((r) => [...r]);
          alt[src] = [0.5, 0.5];
          let h = alt;
          for (let r = 0; r < k; r++) h = step(m, h);
          for (let tgt = 0; tgt < N; tgt++) {
            const d = Math.max(Math.abs(h[tgt][0] - base[tgt][0]), Math.abs(h[tgt][1] - base[tgt][1]));
            if (HOPS[src][tgt] > k) expect(d, `${m} k=${k} ${src}->${tgt}`).toBeLessThan(1e-12);
          }
        }
      }
    }
    // and it does change nodes at distance exactly k (the sum rule, node 0 to node 3 in two hops)
    const h = step('sum', step('sum', FEATURES.map((r, i) => (i === 0 ? [0.5, 0.5] : r))));
    const b = step('sum', step('sum', FEATURES));
    expect(Math.abs(h[3][0] - b[3][0])).toBeGreaterThan(0.1);
  });

  test('GCN limit is proportional to the square root of d-tilde, and rows of mean and attention weights sum to 1', () => {
    const H = run('gcn', 400)[400];
    const ratios = H.map((r, i) => r[0] / Math.sqrt(DEG_TILDE[i]));
    for (const x of ratios) expect(x).toBeCloseTo(ratios[0], 6);
    for (const row of weights('mean', FEATURES)) expect(row.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
  });

  test('permutation widget functions: the answer for each named node does not depend on the order', () => {
    expect(REF.worked.dTilde).toEqual([3, 3, 4, 2]);
    const named = ORDERS.map((o) => byName(o, meanLayer(adjacency(o), features(o))));
    for (const n of named) expect(n).toEqual([2, 2, 2.5, 3.5]);
    const flats = new Set(ORDERS.map((o) => flatten(adjacency(o))));
    expect(flats.size).toBe(4);
  });

  test('numbers of the worked example, the second cell, Cora arithmetic and the karate club come from the reference script', () => {
    const w = REF.worked;
    expect(w.Ahat[3][2]).toBeCloseTo(0.35355339, 6);
    expect(w.Ahat[3][3]).toBeCloseTo(0.5, 12);
    expect(w.AX.map((r: number[]) => r.map((v) => +v.toFixed(4)))).toEqual([[0.622, 0.622], [0.622, 0.622], [1.2458, 0.5387], [1.3536, 0.3536]]);
    expect(w.AXW.map((r: number[]) => r.map((v) => +v.toFixed(4)))).toEqual([[0.933, 0.311], [0.933, 0.311], [1.5151, -0.0842], [1.5303, -0.3232]]);
    expect(w.H1.map((r: number[]) => r.map((v) => +v.toFixed(4)))).toEqual([[0.933, 0.311], [0.933, 0.311], [1.5151, 0], [1.5303, 0]]);
    expect(w.mean_AX[3]).toEqual([1.5, 0.5]);
    expect(REF.wl.same_rows).toBe(true);
    expect(REF.wl.same_vec).toBe(true);
    expect([REF.wl.tri_c6, REF.wl.tri_t2]).toEqual([0, 2]);
    expect(REF.tree).toMatchObject({ 1: 4, 3: 22, 4: 46, 5: 94, 6: 190 });
    expect(REF.cora).toEqual({ w1: 22928, w2: 112, dense: 7333264, nz: 10858 });
    const K = REF.karate;
    expect([K.nodes, K.edges, K.club0, K.club1]).toEqual([34, 78, 17, 17]);
    expect(K.k['0'].correct).toBe(18);
    for (const k of ['1', '2', '5', '10', '20', '40']) expect(K.k[k].correct).toBe(33);
    expect(+K.k['1'].maxdiff.toFixed(3)).toBe(0.862);
    expect(+K.k['10'].maxdiff.toFixed(3)).toBe(0.335);
    expect(+K.k['20'].maxdiff.toFixed(3)).toBe(0.052);
    expect(+K.k['40'].maxdiff.toFixed(4)).toBe(0.0008);
    expect(REF.transformer.equal).toBe(true);
  });
});

test.describe('P11.1 widgets', () => {
  test('the message-flow widget steps, switches rules, selects nodes by tap and keys', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = gf(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-mode', 'mean');
    expect(await num(w, 'data-k')).toBe(0);
    expect(await num(w, 'data-sel')).toBe(5);
    await expect(t(w, 'gf-back')).toBeDisabled();
    expect(await num(w, 'data-spread')).toBeCloseTo(0.427, 3);
    await t(w, 'gf-next').click();
    expect(await num(w, 'data-k')).toBe(1);
    await expect(t(w, 'gf-new')).toContainText('(0.300, 0.700)');
    await expect(t(w, 'gf-row-4')).toContainText('0.250');
    await expect(w.getByTestId('gf-status')).toContainText('node 5 has seen the starting features of 4 of 10 nodes');
    for (let i = 0; i < 3; i++) await t(w, 'gf-next').click();
    await expect(w.getByTestId('gf-status')).toContainText('after 4 rounds'.replace('after', 'After').replace('rounds', 'rounds'));
    expect(await num(w, 'data-seen')).toBe(10);
    // sum rule
    await t(w, 'gf-mode-sum').click();
    await expect(t(w, 'gf-mode-sum')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'gf-mode-mean')).toHaveAttribute('aria-pressed', 'false');
    expect(await num(w, 'data-max')).toBeGreaterThan(100);
    await t(w, 'gf-reset').click();
    expect(await num(w, 'data-k')).toBe(0);
    await t(w, 'gf-next').click();
    await expect(t(w, 'gf-new')).toContainText('(1.200, 2.800)');
    // attention table of node 4
    await t(w, 'gf-mode-att').click();
    await t(w, 'gf-node-4').click();
    expect(await num(w, 'data-sel')).toBe(4);
    await expect(t(w, 'gf-row-5')).toContainText('0.005');
    await expect(t(w, 'gf-row-4')).toContainText('0.642');
    // keyboard: arrows move the selection, roving tabindex
    await t(w, 'gf-node-4').focus();
    await page.keyboard.press('ArrowRight');
    expect(await num(w, 'data-sel')).toBe(5);
    await expect(t(w, 'gf-node-5')).toBeFocused();
    await expect(t(w, 'gf-node-5')).toHaveAttribute('tabindex', '0');
    await expect(t(w, 'gf-node-4')).toHaveAttribute('tabindex', '-1');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    expect(await num(w, 'data-sel')).toBe(3);
    // the slider and the end of the range
    await w.locator('input[type=range]').fill('30');
    expect(await num(w, 'data-k')).toBe(30);
    await expect(t(w, 'gf-next')).toBeDisabled();
    expect(await num(w, 'data-spread')).toBeCloseTo(spread(run('att', 30)[30]), 6);
    expect(await w.textContent()).not.toMatch(/NaN|Infinity/);
    expect(errors).toEqual([]);
  });

  test('the widget numbers agree with the maths module in every mode and at several rounds', async ({ page }) => {
    await page.goto(URL);
    const w = gf(page);
    await ready(w);
    for (const m of MODES) {
      await t(w, `gf-mode-${m}`).click();
      for (const k of [1, 4, 10]) {
        await w.locator('input[type=range]').fill(String(k));
        expect(await num(w, 'data-spread')).toBeCloseTo(spread(run(m, 30)[k]), 9);
        expect(await num(w, 'data-k')).toBe(k);
      }
    }
  });

  test('the permutation widget keeps the answer by name and changes the flat list', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = gp(page);
    await ready(w);
    const flats = new Set<string>();
    for (let i = 0; i < 4; i++) {
      await t(w, `gp-order-${i}`).click();
      await expect(t(w, `gp-order-${i}`)).toHaveAttribute('aria-pressed', 'true');
      await expect(w).toHaveAttribute('data-named', '2,2,2.5,3.5');
      flats.add((await w.getAttribute('data-flat'))!);
    }
    expect(flats.size).toBe(4);
    expect(errors).toEqual([]);
  });

  test('no horizontal overflow of the widgets at the phone width, and no animation (Lite Mode safe)', async ({ page }) => {
    await page.goto(URL);
    for (const id of ['gf-root', 'gp-root']) {
      const w = page.locator(`[data-testid="${id}"]`);
      await ready(w);
      expect(await wide(page, id), id).toEqual([]);
    }
    const w = gf(page);
    await t(w, 'gf-mode-sum').click();
    await w.locator('input[type=range]').fill('30');
    expect(await wide(page, 'gf-root')).toEqual([]);
    await t(w, 'gf-mode-att').click();
    await t(w, 'gf-node-9').click();
    expect(await wide(page, 'gf-root')).toEqual([]);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });

  test('widget updates stay within the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.goto(URL);
    const w = gf(page);
    await ready(w);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const act = (kind: string, id: string, v?: number) => page.evaluate(async ([k, tid, x]) => {
      const el = document.querySelector(`[data-testid="${tid}"]`) as HTMLElement;
      const t0 = performance.now();
      if (k === 'click') el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      else { const inp = el as HTMLInputElement; inp.value = String(x); inp.dispatchEvent(new Event('input', { bubbles: true })); }
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, [kind, id, v] as [string, string, number | undefined]);
    const slider = await w.locator('input[type=range]').evaluate((el) => { el.setAttribute('data-testid', 'gf-slider'); return true; });
    expect(slider).toBe(true);
    const ds = [
      await act('click', 'gf-next'),
      await act('click', 'gf-mode-att'),
      await act('range', 'gf-slider', 20),
      await act('click', 'gf-mode-sum'),
      await act('click', 'gf-node-9'),
      await act('click', 'gf-mode-gcn'),
    ];
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P11.1 widget updates at 4x slowdown: ${ds.map((d) => d.toFixed(1)).join(', ')} ms (budget ${PHONE_MS})`);
    for (const d of ds) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P11.1 cells and page', () => {
  test('the cells print what the lesson says', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runners = page.locator('.runner');
    for (const [i, expect_] of [[0, ['[0.     0.     0.3536 0.5   ]', '[1.5151 0.    ]', 'True']], [1, ['[27. 27. 27. 27. 27. 27.]', '0.0 2.0']]] as [number, string[]][]) {
      const r = runners.nth(i);
      await ready(r);
      await r.getByRole('button', { name: /Run/ }).click();
      for (const e of expect_) await expect(r.locator('.runner-out')).toContainText(e, { timeout: 90_000 });
    }
  });

  test('no line of a cell is longer than 36 characters or prints 40 or more', async ({ page }) => {
    await page.goto(URL);
    const info = await page.evaluate(() => Array.from(document.querySelectorAll('textarea')).map((ta) => Math.max(...ta.value.split('\n').map((l) => l.length))));
    expect(info.length).toBe(2);
    for (const m of info) expect(m).toBeLessThanOrEqual(36);
    const src = readFileSync(LESSON, 'utf8');
    for (const blk of src.split('expected={`').slice(1)) {
      const out = blk.split('`}')[0];
      for (const l of out.split('\n')) expect(l.length, l).toBeLessThan(40);
    }
  });

  test('the Code tab block fits (33 characters)', () => {
    const src = readFileSync(LESSON, 'utf8');
    const tab = src.slice(src.indexOf('<Tab name="Code">'));
    const code = tab.split('```python')[1].split('```')[0];
    for (const l of code.split('\n')) expect(l.length, l).toBeLessThanOrEqual(33);
  });

  test('quiz options: the correct option is neither the longest (ties count) nor the shortest in most questions, and no explanation uses a position word', () => {
    const src = readFileSync(LESSON, 'utf8');
    const quiz = src.slice(src.indexOf('<Quiz'), src.indexOf(']} />'));
    const blocks = quiz.split('options: [').slice(1);
    expect(blocks.length).toBe(4);
    let shortest = 0;
    for (const blk of blocks) {
      const opts = [...blk.split('],')[0].matchAll(/^\s+'(.*)',\s*$/gm)].map((m) => m[1].length);
      expect(opts.length).toBe(4);
      const c = opts[0];
      expect(c).toBeLessThan(Math.max(...opts));
      if (c === Math.min(...opts)) shortest++;
    }
    expect(shortest).toBeLessThan(blocks.length);
    expect([...quiz.matchAll(/explain: '(.*)',$/gm)].map((m) => m[1]).join(' ')).not.toMatch(/\b(first|second|third|fourth|last) (option|choice|answer)\b/i);
  });

  test('page: no first person, no sideways scrolling of tables and code at 360 px, height within the limit', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const text = await page.locator('main').innerText();
    expect(text).not.toMatch(/\bI (checked|ran|measured|tried)\b|\bmy run\b|\bwe\b/i);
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
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    console.log(`P11.1 page height at 360 px: ${h} px`);
    expect(h).toBeLessThanOrEqual(29000);
  });
});
