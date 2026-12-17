import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';
import { MOVIES, USERS, MU, EVAL, N_RATINGS, fitUser, score, recommend, neighbours, PRESETS } from '../src/widgets/electives/recsys';

const URL = '/electives/recommender-systems/';
const LESSON = 'src/content/lessons/electives/recommender-systems/index.mdx';
const REF = JSON.parse(readFileSync('tests/data/P11.3-reference.json', 'utf8'));
const SRC = readFileSync(LESSON, 'utf8');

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
const re = (page: Page) => page.locator('[data-testid="re-root"]');
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const f2 = (x: number) => (Math.round(x * 100) / 100).toFixed(2).replace('-', '\u2212');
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

test.describe('P11.3 maths', () => {
  test('the browser ridge step reproduces the stored vectors and the NumPy reference', () => {
    let dev = 0;
    for (const u of USERS) {
      const f = fitUser(u.r);
      dev = Math.max(dev, Math.abs(f.b - u.b), Math.abs(f.p[0] - u.p[0]), Math.abs(f.p[1] - u.p[1]));
    }
    expect(dev).toBeLessThan(2e-3);
    expect(REF.max_refit_dev).toBeLessThan(2e-4);
    for (const [name, pr] of Object.entries(REF.presets) as [string, any][]) {
      const rs = PRESETS[name];
      const f = fitUser(rs);
      expect(f.b).toBeCloseTo(pr.b, 9);
      const top = recommend(f, new Set(rs.map(([i]) => i)));
      expect(top).toEqual(pr.top);
      top.forEach((i, k) => expect(score(f, i)).toBeCloseTo(pr.scores[k], 9));
    }
    const one = fitUser([[0, 5]]);
    expect(one.b).toBeCloseTo(REF.one_rating.b, 9);
    expect(recommend(one, new Set([0]))).toEqual(REF.one_rating.top);
    expect(fitUser([])).toEqual({ b: 0, p: [0, 0] });
    expect(recommend(fitUser([]), new Set())).toEqual(REF.no_rating.top);
  });

  test('top picks and neighbours match the reference', () => {
    for (const [u, r] of Object.entries(REF.users) as [string, any][]) {
      const us = USERS[Number(u)];
      const top = recommend({ b: us.b, p: us.p }, new Set(us.r.map(([i]) => i)));
      expect(top).toEqual(r.top);
      top.forEach((i, k) => expect(score({ b: us.b, p: us.p }, i)).toBeCloseTo(r.scores[k], 9));
    }
    for (const [i, [js, cs]] of Object.entries(REF.nn) as [string, [number[], number[]]][]) {
      const nn = neighbours(Number(i), 4);
      expect(nn.map((x) => x.j)).toEqual(js);
      nn.forEach((x, k) => expect(x.cos).toBeCloseTo(cs[k], 9));
    }
  });

  test('numbers quoted in the text come from the data and the reference script', () => {
    expect(MU).toBeCloseTo(3.5626, 4);
    expect(N_RATINGS).toBe(1223);
    expect(+(1223 / 4800 * 100).toFixed(1)).toBe(25.5);
    expect(+(REF.tail.top10_share * 100).toFixed(0)).toBe(52);
    expect(+(REF.tail.bottom24_share * 100).toFixed(0)).toBe(22);
    const u0 = USERS[0];
    expect(u0.p).toEqual([-0.5994, -0.1772]);
    expect(MOVIES[29].t).toBe('Wrong Wedding, Right Cake');
    expect(score({ b: u0.b, p: u0.p }, 29)).toBeCloseTo(4.518, 3);
    expect(REF.users['0'].mean).toBe(4);
    expect(EVAL).toMatchObject({ rmse_global_mean: 1.1176, rmse_biases: 1.0474, rmse_mf: 0.7632, rmse_mf_train: 0.4151, n_liked_test: 55,
      hit5_mf: 0.4182, hit5_pop: 0.3818, hit5_random: 0.137, ndcg5_mf: 0.2981, ndcg5_pop: 0.2495, ndcg5_random: 0.0808 });
    expect(Math.round(EVAL.hit5_mf * 55)).toBe(23);
    expect(Math.round(EVAL.hit5_pop * 55)).toBe(21);
    const T = REF.toy;
    expect(T.user_means[0]).toBe(2.75);
    expect(+T.sim_C.CA.toFixed(3)).toBe(0.993); expect(+T.sim_C.CB.toFixed(3)).toBe(0.153);
    expect(+T.sim_C.CD.toFixed(3)).toBe(-0.884); expect(+T.sim_C.CE.toFixed(3)).toBe(-0.692);
    expect(+T.raw_CD.toFixed(3)).toBe(0.904);
    expect(+T.num.toFixed(3)).toBe(5.182); expect(+T.den.toFixed(3)).toBe(2.721); expect(+T.pred_ana_C.toFixed(2)).toBe(4.65);
    const S = REF.sgd;
    expect([S.pred, S.e]).toEqual([0.42, 1.58]);
    expect(S.q2.map((v: number) => +v.toFixed(4))).toEqual([1.069, 0.3644]);
    expect(S.p2.map((v: number) => +v.toFixed(4))).toEqual([0.653, -0.1348]);
    expect(+S.pred2.toFixed(3)).toBe(0.649); expect(+S.e2.toFixed(2)).toBe(1.35);
    const K = REF.rank;
    expect([+K.P5.toFixed(1), +K.R5.toFixed(3), +K.dcg.toFixed(1), +K.idcg.toFixed(3), +K.ndcg.toFixed(3), +K.dcg_b.toFixed(3), +K.ndcg_b.toFixed(3)])
      .toEqual([0.4, 0.667, 1.5, 2.131, 0.704, 0.931, 0.437]);
    expect(REF.implicit).toEqual({ c0: 1, c1: 41, c3: 121 });
    expect(REF.batch.loss_plain.map((v: number) => +v.toFixed(3))).toEqual([0.464, 0.572, 0.512]);
    expect(REF.batch.loss_corr.map((v: number) => +v.toFixed(3))).toEqual([1.347, 0.857, 0.083]);
    const g = (r: number[]) => r.reduce((s, x, k) => s + x / Math.log2(k + 2), 0);
    expect(g([1, 1, 0, 0, 1])).toBeCloseTo(2.018, 3);
    expect(g([1, 1, 0, 0, 1]) / g([1, 1, 1, 0, 0])).toBeCloseTo(0.947, 3);
    expect(1 + 40 * 2).toBe(81);
    expect(g([1, 0, 0, 0, 1])).toBeCloseTo(1.387, 3);
    expect(g([0, 1, 1, 0, 0])).toBeCloseTo(1.131, 3);
    expect(50 * (500000 + 17000)).toBe(25850000);
    for (const s of ['$4.71$', '$4.17$', '$3.99$', '$3.97$', '$3.70$', '$3.67$', '$4.11$', '$0.904$', '$4.65$', '0.704', '0.437', '1.347', '0.083', '$0.763$', '$1.118$'])
      expect(SRC, s).toContain(s);
  });
});

test.describe('P11.3 widget', () => {
  test('default state, slider, score line, neighbours', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = re(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-user', '0');
    await expect(w).toHaveAttribute('data-sel', '29');
    await expect(t(w, 're-who')).toContainText('User 0 rated 10 of 48 movies, mean 4.00');
    expect(await t(w, 're-score').innerText()).toBe('4.52');
    await expect(t(w, 're-actual')).toContainText('User 0 gave it 5; the model fits 4.52.');
    await expect(w).toHaveAttribute('data-top', REF.users['0'].top.join(','));
    await expect(t(w, 're-top-0')).toContainText('Sunday Pancake Club');
    await expect(t(w, 're-top-0')).toContainText('score 4.71');
    await w.locator('input[type=range]').fill('7');
    await expect(w).toHaveAttribute('data-top', REF.users['7'].top.join(','));
    await t(w, 're-pt-0').click();
    await expect(w).toHaveAttribute('data-sel', '0');
    await expect(t(w, 're-nn')).toContainText('Nova Drift');
    await expect(t(w, 're-nn')).toContainText('cos 1.000');
    await expect(t(w, 're-nn')).toContainText('cos 0.993');
    expect(errors).toEqual([]);
  });

  test('You mode: presets, rating buttons, clear, cold start', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = re(page);
    await ready(w);
    await t(w, 're-mode-you').click();
    await expect(t(w, 're-who')).toContainText('You have rated 0 movies');
    await expect(w).toHaveAttribute('data-top', REF.no_rating.top.join(','));
    await expect(t(w, 're-top-0')).toContainText('Parallel Fingerprint');
    await expect(t(w, 're-top-0')).toContainText('score 4.11');
    await t(w, 're-preset-space').click();
    await expect(t(w, 're-who')).toContainText('You rated 6 movies, mean 3.00');
    await expect(w).toHaveAttribute('data-top', REF.presets.space.top.join(','));
    const want = REF.presets.space.top.map((i: number, k: number) => `${MOVIES[i].t} score ${f2(REF.presets.space.scores[k])}`);
    for (let k = 0; k < 5; k++) expect((await t(w, `re-top-${k}`).innerText()).replace(/\s+/g, ' ').trim()).toBe(want[k]);
    expect(want[0]).toBe('Beyond Kepler Row score 4.17');
    await t(w, 're-select').selectOption('5');
    await t(w, 're-rate-1').click();
    await expect(t(w, 're-who')).toContainText('You rated 7 movies');
    const top = (await w.getAttribute('data-top'))!.split(',').map(Number);
    expect(top).not.toContain(5);
    expect(top).toEqual(recommend(fitUser([...PRESETS.space, [5, 1]]), new Set([...PRESETS.space.map(([i]) => i), 5])));
    await t(w, 're-rate-1').click();
    await expect(t(w, 're-who')).toContainText('You rated 6 movies');
    await t(w, 're-preset-comedy').click();
    await expect(w).toHaveAttribute('data-top', REF.presets.comedy.top.join(','));
    await t(w, 're-clear').click();
    await expect(w).toHaveAttribute('data-n', '0');
    await expect(t(w, 're-unrate')).toBeDisabled();
    await t(w, 're-select').selectOption('0');
    await t(w, 're-rate-5').click();
    await expect(w).toHaveAttribute('data-top', REF.one_rating.top.join(','));
    expect(+(await w.getAttribute('data-bu'))!).toBeCloseTo(REF.one_rating.b, 3);
    expect(errors).toEqual([]);
  });

  test('keyboard: arrows, select and buttons', async ({ page }) => {
    await page.goto(URL);
    const w = re(page);
    await ready(w);
    await t(w, 're-pt-29').focus();
    await page.keyboard.press('ArrowRight');
    await expect(w).toHaveAttribute('data-sel', '30');
    await expect(t(w, 're-pt-30')).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await expect(w).toHaveAttribute('data-sel', '28');
    await t(w, 're-next').click();
    await expect(w).toHaveAttribute('data-sel', '29');
    await t(w, 're-select').selectOption('47');
    await t(w, 're-next').click();
    await expect(w).toHaveAttribute('data-sel', '0');
    expect(await w.locator('[data-testid^="re-pt-"]').count()).toBe(48);
    expect(await w.locator('[data-testid^="re-pt-"][tabindex="0"]').count()).toBe(1);
  });

  test('no overflow at phone width, no animation', async ({ page }) => {
    await page.goto(URL);
    for (const id of ['re-root', 'rt-root']) {
      const w = page.locator(`[data-testid="${id}"]`);
      await ready(w);
      expect(await wide(page, id), id).toEqual([]);
    }
    const w = re(page);
    await t(w, 're-mode-you').click();
    await t(w, 're-preset-space').click();
    expect(await wide(page, 're-root')).toEqual([]);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });

  test('updates within the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.goto(URL);
    const w = re(page);
    await ready(w);
    await w.locator('input[type=range]').evaluate((el) => el.setAttribute('data-testid', 're-slider'));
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
    const ds = [
      await act('range', 're-slider', 42), await act('click', 're-pt-5'), await act('click', 're-mode-you'),
      await act('click', 're-preset-space'), await act('click', 're-rate-4'), await act('click', 're-next'),
    ];
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P11.3 widget updates at 4x slowdown: ${ds.map((d) => d.toFixed(1)).join(', ')} ms (budget ${PHONE_MS})`);
    for (const d of ds) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P11.3 cells and page', () => {
  test('the cells print what the lesson says', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const runners = page.locator('.runner');
    const wants: [number, string[]][] = [[0, ['0.1 0.314 6.45 4.47', '2 0.673 4.38 3.71', '8 1.487 3.11 3.11']], [1, ['NDCG 0.7039', 'NDCG 0.4367']]];
    for (const [i, expect_] of wants) {
      const r = runners.nth(i);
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
    expect(blocks.length).toBe(3);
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
    console.log(`P11.3 page height at 360 px: ${h} px`);
    expect(h).toBeLessThanOrEqual(29000);
  });
});
