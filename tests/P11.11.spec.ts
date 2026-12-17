import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE_MS } from './phone-budget';
import {
  START, GOAL, PROGRAMS, stepper, rollout, summary, episode, dist, trueStep, modelStep, WEIGHTS, N_A, N_B, ONE_STEP_RMSE_A,
  BLOCK, N_CAND, T_EP, H_PLAN, type Kind, type Mode,
} from '../src/widgets/electives/worldToy';
import { mulberry32 } from '../src/widgets/probability/dice';

const URL = '/electives/world-models-and-embodied-ai/';
const SRC = readFileSync('src/content/lessons/electives/world-models-and-embodied-ai/index.mdx', 'utf8');
const REF = JSON.parse(readFileSync('tests/data/P11.11-reference.json', 'utf8'));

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
const root = (page: Page) => page.locator('[data-testid="wm-root"]');
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (w: Locator, a: string) => Number(await w.getAttribute(a));
const f2 = (x: number) => (Math.round(x * 100) / 100).toFixed(2);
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

const gapOf = (rock: boolean, prog: string, H: number, kind: Kind = 'A') => {
  const acts = PROGRAMS.find((p) => p.key === prog)!.acts.slice(0, H);
  const a = rollout(stepper('true', rock), START, acts)[H];
  const b = rollout(stepper(kind, rock), START, acts)[H];
  return { a, b, gap: Math.hypot(a[0] - b[0], a[1] - b[1]) };
};

test.describe('P11.11 maths', () => {
  test('constants and the shipped model', () => {
    expect(START).toEqual([1.5, 5, 0, 0]);
    expect(GOAL).toEqual([8, 5]);
    expect([BLOCK, N_CAND, T_EP, H_PLAN]).toEqual([5, 200, 40, 30]);
    expect([N_A, N_B]).toEqual([1500, 4500]);
    expect(ONE_STEP_RMSE_A.toFixed(3)).toBe('0.010');
    for (const W of [WEIGHTS.A, WEIGHTS.B_rock, WEIGHTS.B_free]) { expect(W.length).toBe(7); expect(W[0].length).toBe(4); }
    // data A never reaches the rock (largest x in the data is 3.663)
    expect(SRC).toContain('never reaches beyond $x=3.7$');
  });

  test('true dynamics: walls, rock, drag', () => {
    expect(trueStep([1, 1, 0, 0], 1, false)[2]).toBeCloseTo(0.08, 12);
    expect(trueStep([0, 5, -0.1, 0], 0, false)).toEqual([0, 5, 0, 0]); // wall: stay, velocity zeroed
    const hit = trueStep([4.49, 5, 0.1, 0], 0, true); // would enter the rock
    expect(hit[0]).toBe(4.49); expect(hit[2]).toBe(0);
    const free = trueStep([4.49, 5, 0.1, 0], 0, false); expect(free[0]).toBeGreaterThan(4.5);
    // the model is linear: doubling the push doubles the push term
    const m = modelStep(WEIGHTS.A, [0, 0, 0, 0], 1), m0 = modelStep(WEIGHTS.A, [0, 0, 0, 0], 0);
    expect(m[2] - m0[2]).toBeCloseTo(WEIGHTS.A[4][2], 12);
  });

  test('imagined-rollout gaps match the NumPy-side reference, every program and horizon', () => {
    for (const rock of [false, true]) for (const p of PROGRAMS) {
      const ref: number[] = REF.programs[`${rock ? 'rock' : 'free'}-${p.key}`];
      const tr = rollout(stepper('true', rock), START, p.acts), md = rollout(stepper('A', rock), START, p.acts);
      expect(ref.length).toBe(31);
      for (let h = 0; h <= 30; h++) expect(Math.abs(Math.hypot(tr[h][0] - md[h][0], tr[h][1] - md[h][1]) - ref[h])).toBeLessThan(2e-6);
    }
    // quoted numbers (Things to notice, compounding error)
    const loop = REF.programs['free-square'];
    expect([5, 15, 30].map((h) => f2(loop[h]))).toEqual(['0.03', '0.26', '1.49']);
    const r = gapOf(true, 'right', 15);
    expect(r.a.slice(0, 2).map(f2)).toEqual(['4.48', '5.00']); expect(r.b.slice(0, 2).map(f2)).toEqual(['6.63', '4.98']);
    for (const s of ['$0.03$ after 5 steps, $0.26$ after 15 and $1.49$ after 30', '$(4.48, 5.00)$', '$(6.63, 4.98)$']) expect(SRC).toContain(s);
  });

  test('random 30-step programs: mean gap (200 programs) matches the reference', () => {
    for (const rock of [false, true]) {
      const tf = stepper('true', rock), mf = stepper('A', rock), tot = new Array(31).fill(0);
      for (let i = 0; i < 200; i++) {
        const rnd = mulberry32(5000 + i);
        const acts = Array.from({ length: 30 }, () => Math.floor(rnd() * 5));
        const a = rollout(tf, START, acts), b = rollout(mf, START, acts);
        for (let h = 0; h < 31; h++) tot[h] += Math.hypot(a[h][0] - b[h][0], a[h][1] - b[h][1]);
      }
      const ref: number[] = REF.random_gap[rock ? 'rock' : 'free'];
      for (let h = 0; h < 31; h++) expect(Math.abs(tot[h] / 200 - ref[h])).toBeLessThan(5e-4);
    }
    const g = REF.random_gap.free;
    expect([5, 10, 15, 20, 30].map((h) => g[h].toFixed(3))).toEqual(['0.030', '0.098', '0.221', '0.368', '0.680']);
    expect(SRC).toContain('$0.030$ after 5 steps, $0.098$ after 10, $0.221$ after 15, $0.368$ after 20 and $0.680$ after 30');
  });

  test('100-seed planner summaries match the reference (all 12 configurations) and the lesson text', () => {
    test.setTimeout(420_000);
    for (const rock of [false, true]) for (const kind of ['true', 'A', 'B'] as Kind[]) for (const mode of ['mpc', 'open'] as Mode[]) {
      const key = `${rock ? 'rock' : 'free'}-${kind}-${mode}`;
      const mine = summary(kind, rock, mode, 100), ref = REF.episodes[key];
      expect(Math.abs(mine.final - ref.final), key).toBeLessThan(2e-4);
      expect(Math.abs(mine.min - ref.min), key).toBeLessThan(2e-4);
      expect(mine.reached, key).toBe(ref.reached);
      if (mode === 'open') expect(Math.abs((mine.predFinal as number) - ref.predFinal), key).toBeLessThan(2e-4);
      const s0 = episode(kind, rock, mode, 0), e0 = REF.seed0[key];
      for (let i = 0; i < 4; i++) expect(Math.abs(s0.path[T_EP][i] - e0.end[i]), key).toBeLessThan(1e-9);
    }
    const E = REF.episodes;
    const r2 = (k: string) => f2(E[k].final);
    expect([r2('free-true-mpc'), r2('free-A-mpc'), r2('free-B-mpc'), r2('rock-true-mpc'), r2('rock-A-mpc'), r2('rock-B-mpc')]).toEqual(['0.22', '1.25', '0.25', '0.30', '3.52', '3.52']);
    expect([E['free-true-mpc'].reached, E['free-A-mpc'].reached, E['free-B-mpc'].reached, E['rock-true-mpc'].reached, E['rock-A-mpc'].reached, E['rock-B-mpc'].reached]).toEqual([100, 100, 100, 84, 0, 0]);
    expect([f2(E['rock-A-open'].predFinal), f2(E['rock-true-open'].final), f2(E['rock-A-open'].final), f2(E['free-A-open'].final), E['free-A-open'].reached]).toEqual(['2.64', '2.74', '4.17', '2.03', 68]);
    for (const s of [
      'True simulator: final distance $0.22$ (100 of 100 reached). Model A (fitted near the start): $1.25$ (100 of 100). Model B (fitted on random play over the whole arena, in the world chosen): $0.25$ (100 of 100).',
      'True simulator: $0.30$ (84 of 100;', 'Model A: $3.52$ (0 of 100). Model B: $3.52$ (0 of 100).',
      'promised a final distance of $2.64$', 'the true result was $4.17$', '$1.25$ from the goal on average, against $0.22$', '(gap $5.67$ against $1.97$)', 'in all 100 draws', '$68$ of $100$ runs and ended $2.03$',
    ]) expect(SRC).toContain(s);
    // seed 0 ("draw 1") numbers in Things to notice
    for (const k of ['A', 'B'] as Kind[]) {
      let n = 0;
      for (let sd = 0; sd < 100; sd++) { const e = episode(k, true, 'mpc', sd).path[T_EP]; if (Math.abs(e[0] - 4.4825) < 0.02 && Math.abs(e[1] - 5) < 0.5) n++; }
      expect(n).toBe(100);
    }
    expect(f2(gapOf(false, 'right', 30, 'A').gap)).toBe('1.97'); expect(f2(gapOf(false, 'right', 30, 'B').gap)).toBe('5.67');
    expect(f2(dist(episode('A', true, 'mpc', 0).path[T_EP]))).toBe('3.52');
    expect(f2(dist(episode('true', true, 'mpc', 0).path[T_EP]))).toBe('0.18');
    expect(SRC).toContain('ends $3.52$ from the goal'); expect(SRC).toContain('ends $0.18$ away');
  });

  test('the model passes the rock at step 11 while the true point is still behind it', () => {
    const acts = PROGRAMS[0].acts, tr = rollout(stepper('true', true), START, acts), md = rollout(stepper('A', true), START, acts);
    expect(md.findIndex((s) => s[0] > 4.5)).toBe(11);
    expect(tr[11][0]).toBeLessThan(4.5);
  });

  test('arithmetic quoted in the lesson', () => {
    const tspeed = (-0.05 + Math.sqrt(0.05 ** 2 + 4 * 0.4 * 0.08)) / 0.8;
    expect(tspeed.toFixed(3)).toBe('0.389'); expect((0.08 / 0.12).toFixed(3)).toBe('0.667'); expect(((0.08 / 0.12) / tspeed).toFixed(1)).toBe('1.7');
    expect((0.08 / 0.12 - tspeed).toFixed(2)).toBe('0.28');
    expect([200 * 30, 200 * 30 * 40, 200 * 40, 10 * 1000 * 12, (10 * 1000 * 12) / (200 * 30)]).toEqual([6000, 240000, 8000, 120000, 20]);
    // expected maximum of 200 standard normal numbers, by numerical integration of 200 x phi(x) Phi(x)^199
    const phi = (x: number) => Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
    const Phi = (x: number) => { let s = 0; const n = 4000, lo = -10; const h = (x - lo) / n; for (let i = 0; i <= n; i++) s += (i === 0 || i === n ? 0.5 : 1) * phi(lo + i * h); return s * h; };
    let e = 0; const n = 800, lo = -6, hi = 6, h = (hi - lo) / n;
    for (let i = 0; i <= n; i++) { const x = lo + i * h; e += (i === 0 || i === n ? 0.5 : 1) * 200 * x * phi(x) * Phi(x) ** 199; }
    expect((e * h).toFixed(2)).toBe('2.75');
    for (const s of ['$2.75$', '$u=0.667$', '$u=0.389$', '$240{,}000$', '=8{,}000$', '$120{,}000$', '$0.28$']) expect(SRC).toContain(s);
  });
});

test.describe('P11.11 widget', () => {
  test('default state: Imagine, rock, Push right, 15 steps', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await expect(w).toHaveAttribute('data-tab', 'imagine');
    await expect(w).toHaveAttribute('data-rock', 'true');
    await expect(w).toHaveAttribute('data-h', '15');
    await expect(w).toHaveAttribute('data-data', 'A');
    const r = gapOf(true, 'right', 15);
    expect(Math.abs((await num(w, 'data-gap')) - r.gap)).toBeLessThan(1e-9);
    await expect(t(w, 'wm-status')).toContainText('true position (4.48, 5.00), imagined (6.63, 4.98)');
    await expect(t(w, 'wm-status')).toContainText('One-step error of model A on fresh random play: 0.010');
    expect(errors).toEqual([]);
  });

  test('Imagine: programs, horizon slider, world and data buttons', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'wm-free').click(); await t(w, 'wm-prog-square').click();
    await expect(w).toHaveAttribute('data-prog', '2');
    for (const [h, want] of [[5, '0.03'], [15, '0.26'], [30, '1.49']] as [number, string][]) {
      await setRange(w, 0, h);
      await expect(w).toHaveAttribute('data-h', String(h));
      expect(f2(await num(w, 'data-gap'))).toBe(want);
    }
    expect(f3(await num(w, 'data-gap'))).toBe(f3(REF.programs['free-square'][30]));
    // the rock changes the Push right program only
    await t(w, 'wm-prog-upright').click(); await setRange(w, 0, 20);
    const free = await num(w, 'data-gap');
    await t(w, 'wm-rock').click();
    expect(await num(w, 'data-gap')).toBeCloseTo(free, 9);
    await t(w, 'wm-prog-right').click();
    await expect(t(w, 'wm-status')).toContainText('true position (4.48, 5.00)');
    // data B is selectable and aria-pressed follows
    await t(w, 'wm-data-b').click();
    await expect(w).toHaveAttribute('data-data', 'B');
    await expect(t(w, 'wm-data-b')).toHaveAttribute('aria-pressed', 'true');
    await expect(t(w, 'wm-data-a')).toHaveAttribute('aria-pressed', 'false');
    const b = gapOf(true, 'right', 20, 'B');
    expect(Math.abs((await num(w, 'data-gap')) - b.gap)).toBeLessThan(1e-9);
  });

  test('Plan: model A with the rock is stuck, the true simulator gets round it', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'wm-tab-plan').click();
    await expect(w).toHaveAttribute('data-tab', 'plan');
    await expect(w).toHaveAttribute('data-t', '0');
    await expect(w).toHaveAttribute('data-planner', 'model');
    await expect(w).toHaveAttribute('data-mode', 'mpc');
    await t(w, 'wm-step').click();
    await expect(w).toHaveAttribute('data-t', '1');
    await t(w, 'wm-ten').click();
    await expect(w).toHaveAttribute('data-t', '11');
    await t(w, 'wm-run').click();
    await expect(w).toHaveAttribute('data-t', '40');
    expect(f2(await num(w, 'data-dist'))).toBe('3.52');
    await expect(t(w, 'wm-status')).toContainText('It never came within the goal circle.');
    await expect(t(w, 'wm-step')).toBeDisabled();
    await expect(t(w, 'wm-reset')).toBeFocused();
    await t(w, 'wm-planner-true').click();
    await expect(w).toHaveAttribute('data-t', '0');
    await t(w, 'wm-run').click();
    expect(f2(await num(w, 'data-dist'))).toBe('0.18');
    await expect(t(w, 'wm-status')).toContainText('It came within the goal circle.');
    // open loop with the model: the plan's expectation (2.64 on average over draws) differs from what happens
    await t(w, 'wm-planner-model').click(); await t(w, 'wm-open').click();
    await expect(w).toHaveAttribute('data-mode', 'open');
    await t(w, 'wm-run').click();
    const e = episode('A', true, 'open', 0);
    expect(Math.abs((await num(w, 'data-dist')) - dist(e.path[T_EP]))).toBeLessThan(1e-9);
    expect(Math.abs((await num(w, 'data-pred')) - dist(e.plans[0][T_EP]))).toBeLessThan(1e-9);
    // a new draw restarts and changes the random numbers
    await t(w, 'wm-seed').click();
    await expect(t(w, 'wm-seed-label')).toHaveText('draw 2 of 100');
    await expect(w).toHaveAttribute('data-t', '0');
    await t(w, 'wm-run').click();
    const e1 = episode('A', true, 'open', 1);
    expect(Math.abs((await num(w, 'data-dist')) - dist(e1.path[T_EP]))).toBeLessThan(1e-9);
    // open arena, model A, replanning: reaches the goal circle (100 of 100)
    await t(w, 'wm-free').click(); await t(w, 'wm-mpc').click();
    await t(w, 'wm-run').click();
    await expect(t(w, 'wm-status')).toContainText('It came within the goal circle.');
    expect(errors).toEqual([]);
  });

  test('keyboard: buttons and the slider are reachable and Step keeps focus', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    const slider = w.locator('input[type=range]').first();
    await slider.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(w).toHaveAttribute('data-h', '14');
    await t(w, 'wm-tab-plan').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-tab', 'plan');
    await t(w, 'wm-step').focus();
    await page.keyboard.press('Enter');
    await expect(w).toHaveAttribute('data-t', '1');
    await expect(t(w, 'wm-step')).toBeFocused();
    await page.keyboard.press('Space');
    await expect(w).toHaveAttribute('data-t', '2');
  });

  test('no overflow at phone width, nothing animates (Lite Mode identical), no NaN', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    expect(await wide(page, 'wm-root')).toEqual([]);
    await t(w, 'wm-tab-plan').click();
    await t(w, 'wm-run').click();
    expect(await wide(page, 'wm-root')).toEqual([]);
    await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
    await t(w, 'wm-reset').click(); await t(w, 'wm-ten').click();
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    const html = await w.innerHTML();
    expect(html).not.toMatch(/NaN|Infinity|undefined/);
    await t(w, 'wm-tab-imagine').click();
    expect(await w.innerHTML()).not.toMatch(/NaN|Infinity|undefined/);
  });

  test('updates within the phone budget at 4x CPU slowdown', async ({ page }) => {
    await page.goto(URL);
    const w = root(page);
    await ready(w);
    await t(w, 'wm-tab-plan').click();
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const act = (id: string) => page.evaluate(async (tid) => {
      const el = document.querySelector(`[data-testid="${tid}"]`) as HTMLElement;
      const t0 = performance.now();
      el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      return performance.now() - t0;
    }, id);
    const ds = [
      await act('wm-step'), await act('wm-ten'), await act('wm-run'), await act('wm-open'), await act('wm-planner-true'),
      await act('wm-mpc'), await act('wm-seed'), await act('wm-free'), await act('wm-data-b'), await act('wm-tab-imagine'), await act('wm-prog-square'),
    ];
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    console.log(`P11.11 widget updates at 4x slowdown: ${ds.map((d) => d.toFixed(1)).join(', ')} ms (budget ${PHONE_MS})`);
    for (const d of ds) expect(d).toBeLessThan(PHONE_MS);
  });
});

test.describe('P11.11 cell and page', () => {
  test('the cell prints what the lesson says', async ({ page }) => {
    test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
    await page.goto(URL);
    const r = page.locator('.runner').first();
    await r.evaluate((el) => { const d = el.closest('details'); if (d) d.open = true; });
    await ready(r);
    await r.getByRole('button', { name: /Run/ }).click();
    for (const e of ['one-step rmse 0.003', '10 0.313', '20 2.048', '30 4.304']) await expect(r.locator('.runner-out')).toContainText(e, { timeout: 90_000 });
  });

  test('cell lines at most 36 characters, printed lines under 40, Code tab at most 33', async ({ page }) => {
    await page.goto(URL);
    const info = await page.evaluate(() => Array.from(document.querySelectorAll('textarea')).map((ta) => Math.max(...ta.value.split('\n').map((l) => l.length))));
    expect(info.length).toBe(1);
    for (const m of info) expect(m).toBeLessThanOrEqual(36);
    const cells = [...SRC.matchAll(/code=\{`\n([\s\S]*?)`\}/g)].map((m) => m[1]);
    expect(cells.length).toBe(1);
    for (const c of cells) for (const l of c.split('\n')) expect(l.length, l).toBeLessThanOrEqual(36);
    for (const blk of SRC.split('expected={`').slice(1)) for (const l of blk.split('`}')[0].split('\n')) expect(l.length, l).toBeLessThan(40);
    const code = SRC.slice(SRC.indexOf('<Tab name="Code">')).split('```python')[1].split('```')[0];
    for (const l of code.split('\n')) expect(l.length, l).toBeLessThanOrEqual(33);
  });

  test('quiz: correct option never the longest; no position words', () => {
    const quiz = SRC.slice(SRC.indexOf('<Quiz'), SRC.indexOf(']} />'));
    const blocks = quiz.split('options: [').slice(1);
    expect(blocks.length).toBe(5);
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
    console.log(`P11.11 page height at 360 px: ${h} px`);
    expect(h).toBeLessThanOrEqual(29000);
  });

  test('the lesson never mentions a video of its own and names no unread source', () => {
    expect(SRC).not.toMatch(/overview video|watch the video/i);
    expect(SRC).not.toMatch(/LeCun/);
  });
});
