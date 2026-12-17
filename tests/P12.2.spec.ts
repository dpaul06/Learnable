import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { PHONE_MS } from './phone-budget';
import { kappa, observed, expected, PRESETS } from '../src/widgets/engineering/agreement';

const URL = '/engineering/data-collection-and-labeling/';
const LESSON = 'src/content/lessons/engineering/data-collection-and-labeling/index.mdx';
const D = JSON.parse(readFileSync('src/widgets/engineering/activeLabData.json', 'utf8'));
const NT: number = D.meta.n_test;
const RUNS: number = D.meta.runs;
type S = 'random' | 'unc' | 'spread';

const col = (kind: string, b: number, s: S, r: number): number[] => D.acc[`${kind}|${b}|${s}`].map((row: number[]) => row[r]);
const mean = (kind: string, b: number, s: S, r: number) => col(kind, b, s, r).reduce((a, c) => a + c, 0) / (RUNS * NT);
const pc1 = (x: number) => (Math.round(x * 1000) / 10).toFixed(1);
const reach = (kind: string, b: number, s: S, target: number) => {
  const n = (60 / b) + 1;
  for (let r = 0; r < n; r++) if (mean(kind, b, s, r) >= target) return 6 + b * r;
  return null;
};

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
const ac = (page: Page) => page.locator('[data-testid="ac-root"]');
const ag = (page: Page) => page.locator('[data-testid="ag-root"]');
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

test.describe('P12.2 maths', () => {
  test('the recorded data are consistent', () => {
    expect(RUNS).toBe(20);
    expect(NT).toBe(2000);
    expect(D.meta.init).toBe(6);
    expect(D.meta.budget).toBe(66);
    expect(D.meta.line_correct).toBe(1963);
    expect(D.pool.clean.x.length).toBe(400);
    expect(D.pool.patch.x.length).toBe(460);
    expect(D.pool.patch.patch.reduce((a: number, b: number) => a + b, 0)).toBe(60);
    expect(D.pool.clean.patch.reduce((a: number, b: number) => a + b, 0)).toBe(0);
    for (const key of Object.keys(D.acc)) {
      const [kind, b] = key.split('|');
      const batch = Number(b);
      expect(D.acc[key].length, key).toBe(RUNS);
      for (const row of D.acc[key]) {
        expect(row.length, key).toBe(60 / batch + 1);
        for (const c of row) { expect(c).toBeGreaterThanOrEqual(0); expect(c).toBeLessThanOrEqual(NT); }
      }
      const r0 = D.run0[key];
      expect(r0.init.length).toBe(6);
      expect(r0.picks.length).toBe(60);
      expect(r0.w.length).toBe(60 / batch + 1);
      // the start is 3 labelled points per class, drawn from the blobs (never from the patch), and no point is asked twice
      const y = D.pool[kind].y, patch = D.pool[kind].patch;
      expect(r0.init.filter((i: number) => y[i] === 0).length).toBe(3);
      expect(r0.init.every((i: number) => patch[i] === 0)).toBe(true);
      expect(new Set([...r0.init, ...r0.picks]).size).toBe(66);
      // the patch count of every run is between 0 and 60, and none for the clean pool
      for (const n of D.patch_picks[key]) { expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThanOrEqual(60); if (kind === 'clean') expect(n).toBe(0); }
      // the six starting labels are the same for every strategy in a pool (same seeds), so round 0 is shared
      expect(col(kind, batch, s0(key), 0)).toEqual(col(kind, 1, 'random', 0));
    }
    // the model line is mostly vertical at the end of a run: |w1| > |w2|
    for (const key of Object.keys(D.run0)) { const w = D.run0[key].w.at(-1); expect(Math.abs(w[0])).toBeGreaterThan(Math.abs(w[1])); }
  });
  const s0 = (key: string) => key.split('|')[2] as S;

  test('numbers quoted in the text (means of 20 runs)', () => {
    // batch 1, clean pool
    expect(pc1(mean('clean', 1, 'random', 0))).toBe('94.2');
    expect(pc1(mean('clean', 1, 'random', 10))).toBe('94.8');
    expect(pc1(mean('clean', 1, 'unc', 10))).toBe('97.7');
    expect(reach('clean', 1, 'random', 0.97)).toBe(57);
    expect(reach('clean', 1, 'unc', 0.97)).toBe(11);
    const ahead = col('clean', 1, 'unc', 10).filter((v, i) => v > col('clean', 1, 'random', 10)[i]).length;
    expect(ahead).toBe(16);
    // patch pool, batch 1
    const pp = (k: string) => D.patch_picks[k].reduce((a: number, b: number) => a + b, 0) / RUNS;
    expect(pp('patch|1|unc')).toBeCloseTo(47.7, 10);
    expect(pp('patch|1|random')).toBeCloseTo(7.95, 10);
    expect([Math.min(...D.patch_picks['patch|1|unc']), Math.max(...D.patch_picks['patch|1|unc'])]).toEqual([37, 54]);
    const run0 = (k: string) => D.run0[k].picks.filter((i: number) => D.pool.patch.patch[i] === 1).length;
    expect(run0('patch|1|unc')).toBe(47);
    expect(run0('patch|1|random')).toBe(8);
    expect(reach('patch', 1, 'unc', 0.97)).toBe(11);
    // batch 10, clean pool
    expect(pc1(mean('clean', 10, 'random', 1))).toBe('94.6');
    expect(pc1(mean('clean', 10, 'unc', 1))).toBe('95.8');
    expect(pc1(mean('clean', 10, 'spread', 1))).toBe('97.5');
    expect([reach('clean', 10, 'random', 0.97), reach('clean', 10, 'unc', 0.97), reach('clean', 10, 'spread', 0.97)]).toEqual([56, 26, 16]);
    expect([D.first_spread['clean|10|random'], D.first_spread['clean|10|unc'], D.first_spread['clean|10|spread']]).toEqual([1.791, 0.748, 1.6]);
    const sp = col('clean', 10, 'spread', 1), un = col('clean', 10, 'unc', 1);
    expect(sp.filter((v, i) => v > un[i]).length).toBe(11);
    expect(sp.filter((v, i) => v === un[i]).length).toBe(0);
    // patch pool, batch 10
    const pp10 = (k: string) => D.patch_picks[k].reduce((a: number, b: number) => a + b, 0) / RUNS;
    expect(pp10('patch|10|unc')).toBeCloseTo(41.45, 10);
    expect(pp10('patch|10|spread')).toBeCloseTo(8.45, 10);
    const batches = Array.from({ length: 6 }, (_, j) => D.run0['patch|10|unc'].picks.slice(j * 10, j * 10 + 10).filter((i: number) => D.pool.patch.patch[i] === 1).length);
    expect(batches).toEqual([0, 0, 5, 10, 10, 10]);
    // review fixes: accuracy at 16 labels, medians and paired counts, all computed in the script
    const S = D.stats;
    expect([S['clean|1|random|at16_mean'], S['clean|1|random|at16_median'], S['clean|1|unc|at16_median'], S['clean|1|unc_ahead_of_random_at16']]).toEqual([94.84, 96.7, 97.9, 16]);
    expect([S['clean|10|unc|at16_median'], S['clean|10|spread|at16_median'], S['clean|10|spread_ahead_of_unc_at16']]).toEqual([97.38, 97.58, 11]);
    expect([S['patch|1|unc|at66_mean'], S['clean|1|unc|at66_mean']].map((v: number) => v.toFixed(1))).toEqual(['98.0', '98.0']);
    // Northcutt Table 2 row for ImageNet: 598 + 1,428 + 597 + 293 = 2,916
    expect(598 + 1428 + 597 + 293).toBe(2916);
    // exercises 2 and 3 of the text
    const Hb = (p: number[]) => -p.reduce((a, x) => a + x * Math.log2(x), 0);
    expect([1 - 0.45, 1 - 0.5]).toEqual([0.55, 0.5]);
    expect(0.45 - 0.45).toBe(0);
    expect(0.5 - 0.25).toBe(0.25);
    expect([Hb([0.45, 0.45, 0.1]).toFixed(3), Hb([0.5, 0.25, 0.25]).toFixed(3)]).toEqual(['1.369', '1.500']);
    const cmb = (n: number, j: number): number => (j === 0 ? 1 : (cmb(n, j - 1) * (n - j + 1)) / j);
    const mj = (p: number, n: number) => { let a = 0; for (let j = (n + 1) / 2; j <= n; j++) a += cmb(n, j) * p ** j * (1 - p) ** (n - j); return a; };
    expect([mj(0.7, 7).toFixed(3), mj(0.7, 9).toFixed(3)]).toEqual(['0.874', '0.901']);
    expect((5000 * 9 * 20) / 3600).toBe(250);
    // the line x = 0 and the toy's ceiling
    expect(pc1(1963 / 2000)).toBe('98.2');
    expect((100 * 1963) / 2000).toBeCloseTo(98.15, 10);
  });

  test('kappa examples, majority vote, uncertainty scores and exercises of the text', () => {
    const k = (a: number, b: number, c: number, d: number) => ({ po: observed({ a, b, c, d }), pe: expected({ a, b, c, d }), k: kappa({ a, b, c, d })! });
    expect(k(40, 10, 10, 40)).toEqual({ po: 0.8, pe: 0.5, k: 0.6000000000000001 });
    const r = k(0, 3, 2, 95);
    expect(r.po).toBe(0.95);
    expect(r.pe).toBeCloseTo(0.9512, 10);
    expect(r.k).toBeCloseTo(-0.0246, 4);
    expect(0.03 * 0.02 + 0.97 * 0.98).toBeCloseTo(0.9512, 10);
    expect(k(25, 15, 20, 40).pe).toBeCloseTo(0.51, 10);
    expect(k(25, 15, 20, 40).k).toBeCloseTo(0.2857, 4);
    expect(k(32, 8, 7, 53).pe).toBeCloseTo(0.522, 10);
    expect(k(32, 8, 7, 53).k).toBeCloseTo(0.6862, 4);
    expect(k(10, 5, 5, 30).k).toBeCloseTo(0.5238, 4);
    expect(0.02 * 0.02 + 0.98 * 0.98).toBeCloseTo(0.9608, 10);
    expect(kappa({ a: 0, b: 0, c: 0, d: 95 })).toBeNull();
    // majority votes
    const comb = (n: number, j: number) => (j === 0 ? 1 : (comb(n, j - 1) * (n - j + 1)) / j);
    const maj = (p: number, n: number) => { let s = 0; for (let j = (n + 1) / 2; j <= n; j++) s += comb(n, j) * p ** j * (1 - p) ** (n - j); return s; };
    expect([1, 3, 5, 7].map((n) => maj(0.8, n).toFixed(4))).toEqual(['0.8000', '0.8960', '0.9421', '0.9667']);
    expect(0.8 ** 3 + 3 * 0.8 ** 2 * 0.2).toBeCloseTo(0.896, 12);
        // uncertainty scores of exercise 2 (bits)
    const H = (p: number[]) => -p.filter((x) => x > 0).reduce((a, x) => a + x * Math.log2(x), 0);
    const lc = (p: number[]) => 1 - Math.max(...p);
    const mg = (p: number[]) => { const s = [...p].sort((a, b) => b - a); return s[0] - s[1]; };
    expect([lc([0.5, 0.5, 0]), lc([0.4, 0.3, 0.3])]).toEqual([0.5, 0.6]);
    expect(mg([0.5, 0.5, 0])).toBe(0);
    expect(mg([0.4, 0.3, 0.3])).toBeCloseTo(0.1, 12);
    expect(H([0.5, 0.5, 0])).toBe(1);
    expect(H([0.4, 0.3, 0.3]).toFixed(3)).toBe('1.571');
    // confident-learning toy
    const given = [0, 0, 0, 0, 1, 1, 1, 1, 0, 1];
    const p1 = [0.1, 0.2, 0.15, 0.3, 0.9, 0.8, 0.85, 0.7, 0.95, 0.2];
    const mean0 = (g: number) => { const xs = given.map((x, i) => [x, i]).filter(([x]) => x === g).map(([, i]) => (g === 1 ? p1[i] : 1 - p1[i])); return xs.reduce((a, b) => a + b, 0) / xs.length; };
    const t0 = mean0(0), t1 = mean0(1);
    expect([t0.toFixed(2), t1.toFixed(2)]).toEqual(['0.66', '0.69']);
    const flagged = given.map((g, i) => (g === 0 ? p1[i] >= t1 : 1 - p1[i] >= t0)).map((f, i) => (f ? i : -1)).filter((i) => i >= 0);
    expect(flagged).toEqual([8, 9]);
    // Northcutt et al., Table 1 percentages: mean 3.327
    const tab = [0.15, 0.54, 5.85, 1.54, 5.83, 10.12, 1.09, 2.9, 3.9, 1.35];
    expect((tab.reduce((a, b) => a + b, 0) / 10).toFixed(2)).toBe('3.33');
    expect((100 * 2916) / 50000).toBeCloseTo(5.832, 3);
  });
});

test.describe('P12.2 active-learning lab', () => {
  test('default view, batch switch, pools and the table follow the recorded runs', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = ac(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-labels', '16');
    for (const [id, s] of [['random', 'random'], ['unc', 'unc'], ['spread', 'spread']] as [string, S][])
      await expect(t(w, `ac-acc-${id}`)).toHaveText(`${pc1(mean('clean', 10, s, 1))}%`);
    await expect(t(w, 'ac-acc-unc')).toHaveText('95.8%');
    await expect(t(w, 'ac-acc-spread')).toHaveText('97.5%');
    await expect(t(w, 'ac-patch-unc')).toHaveCount(0);
    // one label per round keeps the number of labels (16) and drops the spread-out row
    await t(w, 'ac-batch-1').click();
    await expect(t(w, 'ac-batch-1')).toHaveAttribute('aria-pressed', 'true');
    await expect(w).toHaveAttribute('data-labels', '16');
    await expect(t(w, 'ac-acc-random')).toHaveText('94.8%');
    await expect(t(w, 'ac-acc-unc')).toHaveText('97.7%');
    await expect(t(w, 'ac-row-spread')).toHaveCount(0);
    await expect(t(w, 'ac-show-spread')).toHaveCount(0);
    // the noisy patch: picks of run 0 at the end
    await t(w, 'ac-kind-patch').click();
    await setRange(w.locator('input[type=range]'), 60);
    await expect(w).toHaveAttribute('data-labels', '66');
    await expect(t(w, 'ac-patch-unc')).toHaveText('47 of 60');
    await expect(t(w, 'ac-patch-random')).toHaveText('8 of 60');
    await expect(t(w, 'ac-when')).toContainText('47 of the 60 picks so far are in the noisy patch');
    // switching to 10 per round keeps 66 labels and shows the spread-out row again
    await t(w, 'ac-batch-10').click();
    await expect(w).toHaveAttribute('data-labels', '66');
    await expect(t(w, 'ac-patch-spread')).toHaveText(`${D.run0['patch|10|spread'].picks.filter((i: number) => D.pool.patch.patch[i] === 1).length} of 60`);
    await expect(t(w, 'ac-patch-unc')).toHaveText('35 of 60');
    expect(errors).toEqual([]);
  });

  test('picture: labelled points, rings and the strategy buttons', async ({ page }) => {
    await page.goto(URL);
    const w = ac(page);
    await ready(w);
    const pts = () => w.locator('svg.scatter .c0, svg.scatter .c1').count();
    const rings = () => w.locator('svg.scatter .ring').count();
    await expect(w.locator('svg.scatter')).toHaveCount(1);
    expect(await pts()).toBe(16);
    expect(await rings()).toBe(10);
    await setRange(w.locator('input[type=range]'), 0);
    expect(await pts()).toBe(6);
    expect(await rings()).toBe(0);
    await t(w, 'ac-next').click();
    expect(await pts()).toBe(16);
    expect(await rings()).toBe(10);
    await t(w, 'ac-reset').click();
    await expect(w).toHaveAttribute('data-labels', '6');
    await expect(t(w, 'ac-when')).toContainText('the 6 starting labels');
    // the picture follows the strategy that is chosen
    await t(w, 'ac-show-random').click();
    await expect(t(w, 'ac-show-random')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'ac-show-unc')).toHaveAttribute('aria-pressed', 'false');
    await setRange(w.locator('input[type=range]'), 6);
    await expect(w).toHaveAttribute('data-labels', '66');
    expect(await pts()).toBe(66);
    await expect(t(w, 'ac-next')).toBeDisabled();
    // the patch box is only drawn for the patch pool
    await expect(w.locator('svg.scatter .patchbox')).toHaveCount(0);
    await t(w, 'ac-kind-patch').click();
    await expect(w.locator('svg.scatter .patchbox')).toHaveCount(1);
    // the true-boundary line and one curve per available strategy
    await expect(w.locator('svg.chart polyline')).toHaveCount(3);
    await t(w, 'ac-batch-1').click();
    await expect(w.locator('svg.chart polyline')).toHaveCount(2);
  });

  test('keyboard: the slider moves by arrow keys and buttons keep focus', async ({ page }) => {
    await page.goto(URL);
    const w = ac(page);
    await ready(w);
    const sl = w.locator('input[type=range]');
    await sl.focus();
    await page.keyboard.press('ArrowRight');
    await expect(w).toHaveAttribute('data-labels', '26');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(w).toHaveAttribute('data-labels', '6');
    await page.keyboard.press('End');
    await expect(w).toHaveAttribute('data-labels', '66');
    await page.keyboard.press('Home');
    await expect(w).toHaveAttribute('data-labels', '6');
    await t(w, 'ac-next').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'ac-next')).toBeFocused();
    await expect(w).toHaveAttribute('data-labels', '16');
    await t(w, 'ac-kind-patch').focus();
    await page.keyboard.press('Space');
    await expect(t(w, 'ac-kind-patch')).toBeFocused();
    await expect(t(w, 'ac-kind-patch')).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('P12.2 agreement lab', () => {
  test('presets and counts give the kappa of the text', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = ag(page);
    await ready(w);
    await expect(t(w, 'ag-total')).toHaveText('100');
    await expect(t(w, 'ag-po')).toHaveText('80%');
    await expect(t(w, 'ag-pe')).toHaveText('50%');
    await expect(t(w, 'ag-kappa')).toHaveText('0.60');
    await t(w, 'ag-preset-rare').click();
    await expect(t(w, 'ag-po')).toHaveText('95%');
    await expect(t(w, 'ag-y1')).toHaveText('3%');
    await expect(t(w, 'ag-y2')).toHaveText('2%');
    await expect(t(w, 'ag-pe')).toHaveText('95.1%');
    await expect(t(w, 'ag-kappa')).toHaveText('−0.02');
    await t(w, 'ag-preset-draft').click();
    await expect(t(w, 'ag-po')).toHaveText('65%');
    await expect(t(w, 'ag-kappa')).toHaveText('0.29');
    await t(w, 'ag-preset-revised').click();
    await expect(t(w, 'ag-po')).toHaveText('85%');
    await expect(t(w, 'ag-pe')).toHaveText('52.2%');
    await expect(t(w, 'ag-kappa')).toHaveText('0.69');
    for (const p of PRESETS) {
      await t(w, `ag-preset-${p.id}`).click();
      for (const c of ['a', 'b', 'c', 'd'] as const) await expect(t(w, `ag-n-${c}`)).toHaveText(String(p.t[c]));
    }
    // own counts: one more "both yes"
    await t(w, 'ag-preset-balanced').click();
    await t(w, 'ag-plus-a').click();
    await expect(t(w, 'ag-n-a')).toHaveText('41');
    await expect(t(w, 'ag-total')).toHaveText('101');
    await expect(t(w, 'ag-note')).toHaveText('Your own counts.');
    await expect(t(w, 'ag-preset-balanced')).toHaveAttribute('aria-pressed', 'false');
    // exercise 1 of the text
    for (const [c, v] of [['a', 10], ['b', 5], ['c', 5], ['d', 30]] as const) {
      for (let i = 0; i < 60; i++) { if ((await t(w, `ag-n-${c}`).innerText()) === String(v)) break; await t(w, `ag-${Number(await t(w, `ag-n-${c}`).innerText()) > v ? 'minus' : 'plus'}-${c}`).click(); }
    }
    await expect(t(w, 'ag-total')).toHaveText('50');
    await expect(t(w, 'ag-kappa')).toHaveText('0.52');
    // chance agreement 100 percent: kappa is undefined
    await t(w, 'ag-preset-rare').click();
    for (let i = 0; i < 3; i++) await t(w, 'ag-minus-b').click();
    for (let i = 0; i < 2; i++) await t(w, 'ag-minus-c').click();
    await expect(t(w, 'ag-kappa')).toHaveText('undefined');
    expect(errors).toEqual([]);
  });
  test('the buttons keep focus and are at least 44 px', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const w = ag(page);
    await ready(w);
    await t(w, 'ag-plus-d').focus();
    await page.keyboard.press('Enter');
    await expect(t(w, 'ag-plus-d')).toBeFocused();
    await expect(t(w, 'ag-n-d')).toHaveText('41');
    for (const id of ['ag-plus-a', 'ag-minus-a', 'ag-plus-d', 'ag-minus-d', 'ag-preset-rare']) {
      const b = await t(w, id).boundingBox();
      expect(b!.height, id).toBeGreaterThanOrEqual(43.5);
      expect(b!.width, id).toBeGreaterThanOrEqual(43.5);
    }
  });
});

test.describe('P12.2 layout and speed', () => {
  test('no horizontal overflow at the phone width, no animation', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(URL);
    const w = ac(page);
    await ready(w);
    expect(await wide(page, 'ac-root')).toEqual([]);
    await t(w, 'ac-kind-patch').click();
    await setRange(w.locator('input[type=range]'), 6);
    expect(await wide(page, 'ac-root')).toEqual([]);
    await t(w, 'ac-batch-1').click();
    await setRange(w.locator('input[type=range]'), 60);
    expect(await wide(page, 'ac-root')).toEqual([]);
    const a = ag(page);
    await ready(a);
    expect(await wide(page, 'ag-root')).toEqual([]);
    for (const id of ['rare', 'draft', 'revised']) { await t(a, `ag-preset-${id}`).click(); expect(await wide(page, 'ag-root')).toEqual([]); }
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });
  test('widget updates stay within the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.goto(URL);
    const a = ac(page);
    const g = ag(page);
    await ready(a);
    await ready(g);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await a.locator('input[type=range]').evaluate((el) => el.setAttribute('data-testid', 'ac-s'));
    const act = (kind: string, id: string, v?: number) => page.evaluate(async ([k, tid, x]) => {
      const el = document.querySelector(`[data-testid="${tid}"]`) as HTMLElement;
      const t0 = performance.now();
      if (k === 'click') el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      else { const inp = el as HTMLInputElement; inp.value = String(x); inp.dispatchEvent(new Event('input', { bubbles: true })); }
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, [kind, id, v] as [string, string, number | undefined]);
    const ds = [
      await act('click', 'ac-batch-1'),
      await act('range', 'ac-s', 60),
      await act('range', 'ac-s', 12),
      await act('click', 'ac-kind-patch'),
      await act('click', 'ac-show-random'),
      await act('click', 'ac-batch-10'),
      await act('click', 'ac-next'),
      await act('click', 'ag-preset-rare'),
      await act('click', 'ag-plus-a'),
    ];
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P12.2 widget updates at 4x slowdown: ${ds.map((d) => d.toFixed(1)).join(', ')} ms (budget ${PHONE_MS})`);
    for (const d of ds) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P12.2 cells and page', () => {
  const cells = () => {
    const src = readFileSync(LESSON, 'utf8');
    return [...src.matchAll(/<CodeRunner[^>]*?code=\{`(.*?)`\}/gs)].map((m) => m[1].split('\n').map((l) => (l.startsWith('  ') ? l.slice(2) : l)).join('\n'));
  };
  test('the two cells print what the text says', () => {
    const c = cells();
    expect(c.length).toBe(2);
    const r1 = spawnSync('python3', ['-I', '-c', c[0]], { encoding: 'utf8' });
    expect(r1.status, r1.stderr).toBe(0);
    expect(r1.stdout.trim().split('\n')).toEqual([
      '1 annotators: 0.8', '3 annotators: 0.896', '5 annotators: 0.942',
    ]);
    const r2 = spawnSync('python3', ['-I', '-c', c[1]], { encoding: 'utf8' });
    expect(r2.status, r2.stderr).toBe(0);
    expect(r2.stdout.trim().split('\n')).toEqual(['random 0.966', 'uncertain 0.973', 'ahead: 20']);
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
  test('the text quotes the recorded numbers', () => {
    const src = readFileSync(LESSON, 'utf8');
    for (const s of ['94.8%', '97.7%', '96.7% against 97.9%', '16 of the 20', '11 of 20 runs', '97.6% against 97.4%', '1,428', '14 participants', '47.7 of its next 60', '97.5%', '95.8%', '0.75', '1.6 for', '8.0 for random', '$\\kappa=(0.80-0.50)/(1-0.50)=0.60$', '$\\kappa=(0.95-0.9512)/(1-0.9512)=-0.025$', '0.896', '0.942', '0.967', '1.571', '3.3%', '2,916', '5.83%', '10.12%', '0.15%', '0.66', '0.69', '45.5%', '2.8 times'])
      expect(src.includes(s), s).toBe(true);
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
    const over = await page.evaluate(() => Array.from(document.querySelectorAll('main table, main pre')).filter((e) => e.scrollWidth > e.clientWidth + 1 && !e.closest('[data-testid="ac-root"]') && !e.closest('[data-testid="ag-root"]')).map((e) => e.className || e.tagName));
    expect(over).toEqual([]);
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    console.log(`P12.2 page height at 360 px: ${h}`);
    expect(h).toBeLessThanOrEqual(29000);
  });
});
