import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';
import { K, ROUNDS, LR, SIZES, CENTRAL, run, epsilon, partition, mse, X, Y, type Mode } from '../src/widgets/electives/fedCore';

const URL = '/electives/privacy-and-federated-learning/';
const SRC = readFileSync('src/content/lessons/electives/privacy-and-federated-learning/index.mdx', 'utf8');
const REF = JSON.parse(readFileSync('tests/data/P11.7-reference.json', 'utf8'));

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
const root = (page: Page) => page.locator('[data-testid="fp-root"]');
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (w: Locator, a: string) => Number(await w.getAttribute(a));
const f3 = (x: number) => (Math.round(x * 1000) / 1000).toFixed(3);
const setRange = (w: Locator, i: number, v: number) => w.locator('input[type=range]').nth(i).evaluate((el, x) => {
  (el as HTMLInputElement).value = String(x); el.dispatchEvent(new Event('input', { bubbles: true }));
}, v);
const wide = (page: Page, rootId: string) => page.evaluate((rid) => {
  const r0 = document.querySelector(`[data-testid="${rid}"]`) as HTMLElement;
  const box = r0.getBoundingClientRect();
  const out: string[] = [];
  for (const el of r0.querySelectorAll<HTMLElement>('*')) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) out.push(String(el.className?.baseVal ?? el.className ?? el.tagName));
    if (!(el instanceof SVGElement) && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') out.push('text overflow: ' + String(el.className?.baseVal ?? el.className ?? el.tagName));
  }
  return out;
}, rootId);
const same = (a: number[], b: number[], tol = 1e-9) => { expect(a.length).toBe(b.length); a.forEach((v, i) => expect(Math.abs(v - b[i])).toBeLessThan(tol)); };

test.describe('P11.7 maths', () => {
  test('federated runs match the NumPy reference', () => {
    expect(K).toBe(8); expect(ROUNDS).toBe(30); expect(LR).toBe(0.1);
    expect(SIZES.reduce((a, c) => a + c, 0)).toBe(160);
    same(CENTRAL, REF.central);
    expect(mse(CENTRAL)).toBeCloseTo(REF.central_test_mse, 9);
    for (const E of [1, 5, 20, 100]) for (const m of ['iid', 'non'] as Mode[]) {
      const r = run(m, E, 30, null);
      const ref = REF.runs[`${m}-${E}`];
      same(r.theta[30], ref.theta); same(r.dist, ref.dist); same(r.mse, ref.mse);
      expect(r.dist.findIndex((d) => d < 0.1)).toBe(ref.first_below_0_1 ?? -1);
    }
  });

  test('E = 1 is gradient descent on the pooled data, whatever the split', () => {
    const a = run('iid', 1, 30, null), b = run('non', 1, 30, null);
    let gap = 0;
    a.theta.forEach((v, i) => { gap = Math.max(gap, Math.abs(v[0] - b.theta[i][0]), Math.abs(v[1] - b.theta[i][1])); });
    expect(gap).toBeLessThan(1e-12);
    let w = 0, bb = 0;
    for (let s = 0; s < 30; s++) {
      let gw = 0, gb = 0;
      for (let i = 0; i < X.length; i++) { const r = w * X[i] + bb - Y[i]; gw += r * X[i]; gb += r; }
      w -= (LR * gw) / X.length; bb -= (LR * gb) / X.length;
    }
    expect(Math.abs(w - a.theta[30][0])).toBeLessThan(1e-12);
    expect(Math.abs(bb - a.theta[30][1])).toBeLessThan(1e-12);
  });

  test('the non-IID split is slices of x, the IID split is a random cover of all 160 examples', () => {
    const non = partition('non'), iid = partition('iid');
    for (const p of [non, iid]) { expect(p.map((c) => c.length)).toEqual(SIZES); expect(new Set(p.flat()).size).toBe(160); }
    let prevMax = -Infinity;
    for (const c of non) { const xs = c.map((i) => X[i]); expect(Math.min(...xs)).toBeGreaterThanOrEqual(prevMax); prevMax = Math.max(...xs); }
  });

  test('differentially private runs match the reference; epsilon from zCDP', () => {
    for (const C of [0.5, 1.0]) for (const z of [0, 0.5, 1, 2, 4]) {
      const ref = REF.dp[`C${C.toFixed(1)}-z${z}`];
      const ms: number[] = [];
      for (let s = 0; s < 5; s++) { const r = run('iid', 5, 30, { C, z }, s); ms.push(r.mse[30]); expect(r.mse[30]).toBeCloseTo(ref.mse[s], 9); }
      if (z > 0) expect(epsilon(z, 30)).toBeCloseTo(ref.eps, 9);
    }
    expect(epsilon(1, 30)).toBeCloseTo(41.2826, 3);
    expect(epsilon(4, 30)).toBeCloseTo(7.5082, 3);
    expect(epsilon(2, 30)).toBeCloseTo(16.89, 2);
    expect(epsilon(0.5, 30)).toBeCloseTo(112.57, 2);
    expect(epsilon(0, 30)).toBe(Infinity);
    expect(epsilon(1, 0)).toBe(0);
    // clipping really clips: with C = 0.5 every phone's first-round update is scaled down
    const r = run('iid', 5, 1, { C: 0.5, z: 0 }, 0);
    expect(r.scale[0].every((s) => s < 1)).toBe(true);
  });

  test('numbers quoted in the lesson come from the reference script or from arithmetic', () => {
    const mean = (xs: number[]) => xs.reduce((a, c) => a + c, 0) / xs.length;
    const table: [string, number, string][] = [
      ['C1-z0', 0.930, '$0.930$'], ['C1-z1', 0.958, '$0.958$'], ['C1-z2', 1.093, '$1.093$'], ['C1-z4', 1.686, '$1.686$'], ['C0.5-z4', 1.096, '$1.096$'],
    ];
    for (const [k, v, txt] of table) {
      const [c, z] = k.slice(1).split('-z').map(Number);
      const m = mean(REF.dp[`C${c.toFixed(1)}-z${z}`].mse);
      expect(Math.round(m * 1000) / 1000).toBeCloseTo(v, 3);
      expect(SRC).toContain(txt);
    }
    const r1 = run('iid', 5, 1, null);
    expect(f3(r1.dist[1])).toBe('1.177'); expect(f3(run('iid', 5, 30, null).dist[30])).toBe('0.006');
    expect(f3(run('iid', 1, 30, null).dist[30])).toBe('0.044');
    expect(f3(run('non', 100, 30, null).dist[30])).toBe('0.313'); expect(f3(run('non', 100, 30, null).mse[30])).toBe('1.146');
    expect(f3(run('iid', 100, 1, null).mse[1])).toBe('0.928');
    expect(f3(run('non', 5, 30, null).dist[30])).toBe('0.117'); expect(f3(run('non', 20, 30, null).dist[30])).toBe('0.251');
    expect(f3(mse(CENTRAL))).toBe('0.915');
    expect(f3(run('iid', 5, 30, { C: 1, z: 1 }, 0).mse[30])).toBe('0.988');
    expect(f3(run('iid', 5, 30, { C: 1, z: 4 }, 0).mse[30])).toBe('2.082');
    expect([1, 5, 20, 100].map((E) => run('iid', E, 30, null).dist.findIndex((d) => d < 0.1))).toEqual([24, 5, 2, 1]);
    // local best lines of the non-IID phones
    const slopes = partition('non').map((idx) => {
      const n = idx.length; let sx = 0, sy = 0, sxx = 0, sxy = 0;
      for (const i of idx) { sx += X[i]; sy += Y[i]; sxx += X[i] * X[i]; sxy += X[i] * Y[i]; }
      return (n * sxy - sx * sy) / (n * sxx - sx * sx);
    });
    expect(Math.min(...slopes).toFixed(2)).toBe('0.15'); expect(Math.max(...slopes).toFixed(2)).toBe('4.94'); expect(CENTRAL[0].toFixed(2)).toBe('2.23');
    for (const s of ['$0.15$ to $4.94$', '$2.23$', '$18/17=1.059$']) expect(SRC).toContain(s);
    // drift example y = w x with points (1,2) and (4,4)
    const fed = (E: number, T: number) => {
      let w = 0;
      for (let r = 0; r < T; r++) {
        const ws = [[1, 2], [4, 4]].map(([x, y]) => { let v = w; for (let s = 0; s < E; s++) v -= 0.05 * x * (v * x - y); return v; });
        w = (ws[0] + ws[1]) / 2;
      }
      return w;
    };
    expect(fed(1, 400)).toBeCloseTo(18 / 17, 6);
    expect(fed(1000, 5)).toBeCloseTo(1.5, 6);
    // masks, randomised response, Laplace, Gaussian, composition
    expect([3 + 4 - 1, 5 - 4 + 6, 2 + 1 - 6]).toEqual([6, 7, -3]);
    expect(6 + 7 - 3).toBe(10);
    const q = 0.25 + 0.5 * 0.3; expect(q).toBeCloseTo(0.4, 12); expect((2 * Math.sqrt(q * (1 - q) / 1000)).toFixed(3)).toBe('0.031');
    expect(Math.log(3).toFixed(2)).toBe('1.10');
    expect((0.5 * Math.exp(-0.5)).toFixed(4)).toBe('0.3033'); expect((0.5 * Math.exp(-1.5)).toFixed(4)).toBe('0.1116');
    expect(Math.exp(1).toFixed(3)).toBe('2.718'); expect((1 - Math.exp(-1)).toFixed(3)).toBe('0.632');
    expect(Math.exp(0.1).toFixed(3)).toBe('1.105'); expect(Math.round(Math.exp(10))).toBe(22026); expect(Math.round(Math.exp(8))).toBe(2981);
    expect((Math.sqrt(2 * Math.log(1.25 / 1e-5)) / 0.5).toFixed(2)).toBe('9.69');
    expect((Math.sqrt(2 * 100 * Math.log(1 / 1e-5)) * 0.1 + 100 * 0.1 * (Math.exp(0.1) - 1)).toFixed(2)).toBe('5.85');
    expect(2 * 0.46 - 0.5).toBeCloseTo(0.42, 12);
    expect((10 * 0.4 + 30 * 0.8) / 40).toBeCloseTo(0.7, 12);
    for (const s of ['e^{0.1}=1.105', 'e^{1}=2.718', 'e^{10}=22{,}026', '9.69\\,\\Delta_2 f', '5.85', '0.3033', '0.1116', '41.28', '0.9375', '7.51']) expect(SRC).toContain(s);
  });
});

test.describe('P11.7 widget', () => {
  test('default state, step, +10, finish, reset', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-t', '0');
    await expect(w).toHaveAttribute('data-mode', 'iid');
    await expect(w).toHaveAttribute('data-e', '5');
    await expect(w).toHaveAttribute('data-dp', 'false');
    await expect(t(w, 'fp-status')).toContainText('Round 0 of 30');
    await t(w, 'fp-step').click();
    await expect(w).toHaveAttribute('data-t', '1');
    expect(f3(await num(w, 'data-dist'))).toBe('1.177');
    expect(f3(await num(w, 'data-mse'))).toBe('2.298');
    await expect(t(w, 'fp-status')).toContainText('Distance 1.177');
    await t(w, 'fp-ten').click();
    await expect(w).toHaveAttribute('data-t', '11');
    await t(w, 'fp-ten').click(); await t(w, 'fp-ten').click();
    await expect(w).toHaveAttribute('data-t', '30');
    expect(f3(await num(w, 'data-dist'))).toBe('0.006');
    await expect(t(w, 'fp-step')).toBeDisabled();
    await expect(t(w, 'fp-reset')).toBeFocused();
    await t(w, 'fp-reset').click();
    await expect(w).toHaveAttribute('data-t', '0');
    expect(errors).toEqual([]);
  });

  test('settings: split, local steps, noise; every setting restarts at round 0', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'fp-non').click(); await t(w, 'fp-e-100').click();
    await expect(w).toHaveAttribute('data-mode', 'non'); await expect(w).toHaveAttribute('data-e', '100');
    await t(w, 'fp-ten').click(); await t(w, 'fp-ten').click(); await t(w, 'fp-ten').click();
    expect(f3(await num(w, 'data-dist'))).toBe('0.313');
    expect(f3(await num(w, 'data-mse'))).toBe('1.146');
    await t(w, 'fp-iid').click();
    await expect(w).toHaveAttribute('data-t', '0');
    await t(w, 'fp-e-1').click(); await t(w, 'fp-ten').click(); await t(w, 'fp-ten').click(); await t(w, 'fp-ten').click();
    const iid = await num(w, 'data-dist');
    await t(w, 'fp-non').click(); await t(w, 'fp-ten').click(); await t(w, 'fp-ten').click(); await t(w, 'fp-ten').click();
    expect(Math.abs(iid - (await num(w, 'data-dist')))).toBeLessThan(1e-12);
    expect(f3(iid)).toBe('0.044');
    // aria-pressed reflects the choice
    await expect(t(w, 'fp-e-1')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'fp-e-5')).toHaveAttribute('aria-pressed', 'false');
  });

  test('clip and noise: sliders, epsilon, noise draws, table', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await expect(w.locator('input[type=range]')).toHaveCount(1);
    await t(w, 'fp-dp').click();
    await expect(w.locator('input[type=range]')).toHaveCount(3);
    await expect(t(w, 'fp-seed-label')).toHaveText('draw 1 of 5');
    for (let i = 0; i < 3; i++) await t(w, 'fp-ten').click();
    await expect(w).toHaveAttribute('data-c', '1'); await expect(w).toHaveAttribute('data-z', '1');
    expect(f3(await num(w, 'data-mse'))).toBe('0.988');
    expect((await num(w, 'data-eps')).toFixed(1)).toBe('41.3');
    await expect(t(w, 'fp-status')).toContainText('ε ≈ 41.3 at δ = 10⁻⁵');
    const order = await w.locator('input[type=range]').evaluateAll((els) => els.map((e) => (e.closest('.slider')?.querySelector('label span')?.textContent ?? '')));
    expect(order).toEqual(['Clip norm C', 'Noise multiplier z', 'Phone shown']);
    await setRange(w, 0, 1); await setRange(w, 1, 4);
    await expect(w).toHaveAttribute('data-t', '0');
    for (let i = 0; i < 3; i++) await t(w, 'fp-ten').click();
    expect(f3(await num(w, 'data-mse'))).toBe('2.082');
    expect((await num(w, 'data-eps')).toFixed(1)).toBe('7.5');
    await t(w, 'fp-seed').click();
    await expect(t(w, 'fp-seed-label')).toHaveText('draw 2 of 5');
    await expect(w).toHaveAttribute('data-t', '0');
    // the five draws give the five reference results
    for (let s = 0; s < 5; s++) {
      for (let i = 0; i < 3; i++) await t(w, 'fp-ten').click();
      expect(await num(w, 'data-mse')).toBeCloseTo(REF.dp['C1.0-z4'].mse[(s + 1) % 5], 6);
      await t(w, 'fp-seed').click();
    }
    // z = 0: no guarantee
    await setRange(w, 1, 0);
    await t(w, 'fp-step').click();
    await expect(t(w, 'fp-status')).toContainText('no guarantee');
    await expect(w).toHaveAttribute('data-eps', '');
    // table: kept share is below 100% for some phone when C is small
    await setRange(w, 0, 0.5);
    await t(w, 'fp-step').click();
    await expect(t(w, 'fp-row-0')).toContainText('%');
    const kept = await w.locator('[data-testid^="fp-row-"] td:last-child').allTextContents();
    expect(kept.every((s) => /^\d+%$/.test(s))).toBe(true);
    expect(kept.some((s) => Number.parseInt(s) < 100)).toBe(true);
  });

  test('keyboard: buttons and sliders reachable, focus stays on Step', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'fp-step').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-t', '1');
    await expect(t(w, 'fp-step')).toBeFocused();
    await page.keyboard.press('Space');
    await expect(w).toHaveAttribute('data-t', '2');
    const slider = w.locator('input[type=range]').first();
    await slider.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(t(w, 'fp-row-4')).toHaveClass(/cur/);
    // chosen phone's examples are drawn as squares: 26 for phone 5
    await expect(w.locator('rect.mine')).toHaveCount(SIZES[4]);
  });

  test('no overflow at phone width; Lite Mode shows a still state with a Step button', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    expect(await wide(page, 'fp-root')).toEqual([]);
    await t(w, 'fp-dp').click();
    await t(w, 'fp-ten').click();
    expect(await wide(page, 'fp-root')).toEqual([]);
    await t(w, 'fp-play').click();
    await expect(w).toHaveAttribute('data-playing', 'true');
    await t(w, 'fp-play').click();
    await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
    await expect(w).toHaveAttribute('data-lite', 'true');
    await expect(t(w, 'fp-play')).toHaveCount(0);
    await expect(t(w, 'fp-lite')).toBeVisible();
    await t(w, 'fp-reset').click();
    await t(w, 'fp-step').click();
    await expect(w).toHaveAttribute('data-t', '1');
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    // the still state contains the dotted start line, the pink phone lines and the blue line
    await expect(w.locator('line.old')).toHaveCount(1);
    await expect(w.locator('line.loc')).toHaveCount(8);
    await expect(w.locator('line.glob')).toHaveCount(1);
  });

  test('Play steps through the rounds and stops at 30', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'fp-ten').click(); await t(w, 'fp-ten').click();
    await t(w, 'fp-play').click();
    await expect(w).toHaveAttribute('data-t', '30', { timeout: 20_000 });
    await expect(w).toHaveAttribute('data-playing', 'false');
  });

  test('updates within the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'fp-dp').click();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const act = (kind: string, id: string, v?: number) => page.evaluate(async ([k, tid, x]) => {
      const el = document.querySelector(`[data-testid="${tid}"]`) as HTMLElement;
      const t0 = performance.now();
      if (k === 'click') el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      else { const inp = document.querySelectorAll('[data-testid="fp-root"] input[type=range]')[x as number] as HTMLInputElement; inp.value = String(k === 'z' ? 2.5 : 0.5); inp.dispatchEvent(new Event('input', { bubbles: true })); }
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, [kind, id, v] as [string, string, number | undefined]);
    const ds = [
      await act('click', 'fp-step'), await act('click', 'fp-ten'), await act('click', 'fp-non'), await act('click', 'fp-e-100'),
      await act('click', 'fp-ten'), await act('click', 'fp-seed'), await act('c', 'x', 0), await act('z', 'x', 1),
    ];
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P11.7 widget updates at 4x slowdown: ${ds.map((d) => d.toFixed(1)).join(', ')} ms (budget ${PHONE_MS})`);
    for (const d of ds) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P11.7 cells and page', () => {
  test('the cells print what the lesson says', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runners = page.locator('.runner');
    const wants: [number, string[]][] = [[0, ['counts: 4 3', '0.5 1.653 1.656 1.649', '1.0 2.717 2.725 2.718']], [1, ['noisy  [-0.088  0.506]', 'sd [0.25   0.0017]']], [2, ['[ 0.5 -1.2  2. ]']]];
    for (const [i, expect_] of wants) {
      const r = runners.nth(i);
      await r.evaluate((el) => { const d = el.closest('details'); if (d) d.open = true; });
      await ready(r);
      await r.getByRole('button', { name: /Run/ }).click();
      for (const e of expect_) await expect(r.locator('.runner-out')).toContainText(e, { timeout: 90_000 });
    }
  });

  test('cell lines at most 36 characters, printed lines under 40, Code tab at most 33', async ({ page }) => {
    await page.goto(URL);
    const info = await page.evaluate(() => Array.from(document.querySelectorAll('textarea')).map((ta) => Math.max(...ta.value.split('\n').map((l) => l.length))));
    expect(info.length).toBe(3);
    for (const m of info) expect(m).toBeLessThanOrEqual(36);
    const cells = [...SRC.matchAll(/code=\{`\n([\s\S]*?)`\}/g)].map((m) => m[1]);
    expect(cells.length).toBe(3);
    for (const c of cells) for (const l of c.split('\n')) expect(l.length, l).toBeLessThanOrEqual(36);
    for (const blk of SRC.split('expected={`').slice(1)) for (const l of blk.split('`}')[0].split('\n')) expect(l.length, l).toBeLessThan(40);
    const code = SRC.slice(SRC.indexOf('<Tab name="Code">')).split('```python')[1].split('```')[0];
    for (const l of code.split('\n')) expect(l.length, l).toBeLessThanOrEqual(33);
  });

  test('quiz: correct option never the longest; no position words', () => {
    const quiz = SRC.slice(SRC.indexOf('<Quiz'), SRC.indexOf(']} />'));
    const blocks = quiz.split('options: [').slice(1);
    expect(blocks.length).toBe(4);
    let shortest = 0;
    for (const blk of blocks) {
      const opts = [...blk.split('],')[0].matchAll(/^\s+'(.*)',\s*$/gm)].map((m) => m[1].replace(/\$/g, '').length);
      const ans = Number(blk.match(/answer: (\d)/)![1]);
      expect(opts.length).toBe(4);
      const others = opts.filter((_, i) => i !== ans);
      expect(opts[ans]).toBeLessThan(Math.max(...others));
      if (opts[ans] <= Math.min(...others)) shortest++;
    }
    expect(shortest).toBeLessThan(blocks.length);
    expect([...quiz.matchAll(/explain: '(.*)',$/gm)].map((m) => m[1]).join(' ')).not.toMatch(/\b(first|second|third|fourth|last) (option|choice|answer)\b/i);
  });

  test('page: no first person, no overflow at 360 px, height within the limit', async ({ page }) => {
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
    console.log(`P11.7 page height at 360 px: ${h} px`);
    expect(h).toBeLessThanOrEqual(29000);
  });
});
