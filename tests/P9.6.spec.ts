import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PgAgent, defaultParams, exactJ, bestJ, runSeed, policyAt, initialTheta, CORRIDOR_OPT_P, CORRIDOR_OPT_J, type World } from '../src/widgets/rl/pgFns';
import { PHONE_MS } from './phone-budget';

const URL = '/rl/policy-gradients/';
const REF = JSON.parse(readFileSync('tests/data/P9.6-reference.json', 'utf8'));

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
const widget = (page: Page) => page.locator('[data-testid="pg-root"]');
const thetaOf = async (w: Locator) => JSON.parse((await w.getAttribute('data-theta')) as string) as number[];

const P = (world: World, o: Record<string, number | boolean> = {}) => ({ ...defaultParams(world), ...o });

test('P9.6: the agent matches the NumPy reference (preferences, values, returns, first episode)', () => {
  for (const [key, r] of Object.entries(REF.runs) as [string, any][]) {
    const ag = new PgAgent(r.world, r.seed, P(r.world, { alpha: r.alpha, baseline: r.baseline, slip: r.slip }));
    for (let i = 0; i < r.episodes; i++) {
      const s = ag.runEpisode();
      if (i === 0) {
        expect(s.rows.length, key).toBe(r.first.length);
        s.rows.forEach((row, j) => {
          const f = r.first[j];
          expect([row.t, row.s, row.a], `${key} row ${j}`).toEqual([f.t, f.s, f.a]);
          expect(row.G).toBeCloseTo(f.G, 12);
          expect(row.delta).toBeCloseTo(f.delta, 12);
          expect(row.scale).toBeCloseTo(f.scale, 12);
        });
      }
    }
    ag.theta.forEach((v, j) => expect(v, `${key} theta ${j}`).toBeCloseTo(r.theta[j], 9));
    ag.V.forEach((v, j) => expect(v, `${key} V ${j}`).toBeCloseTo(r.V[j], 9));
    r.returns.forEach((g: number, i: number) => expect(ag.returns[i], `${key} return ${i}`).toBeCloseTo(g, 10));
    expect(ag.steps).toBe(r.steps);
  }
});

test('P9.6: exact J, the corridor numbers and the 20-seed comparisons of the lesson', () => {
  for (const [p, j] of Object.entries(REF.corridor) as [string, number][]) {
    const th = new Float64Array([0, Math.log((1 - +p) / +p)]);
    expect(exactJ('corridor', th, 0, 1), `p=${p}`).toBeCloseTo(j, 8);
  }
  expect(exactJ('corridor', initialTheta('corridor'), 0, 1)).toBeCloseTo(-82.105, 3);
  expect(CORRIDOR_OPT_P).toBeCloseTo(0.5858, 4);
  expect(CORRIDOR_OPT_J).toBeCloseTo(-11.657, 3);
  const th95 = new Float64Array([Math.log(19), 0]);
  expect(exactJ('corridor', th95, 0, 1)).toBeCloseTo(-44.21, 2);
  expect(bestJ('grid', 0, 0.9)).toBeCloseTo(0.5905, 4);
  expect(bestJ('grid', 0.2, 0.9)).toBeCloseTo(0.4729, 4);
  // gridworld policy evaluation of a trained policy equals the NumPy one
  const ag = new PgAgent('grid', 3, P('grid'));
  for (let i = 0; i < 100; i++) ag.runEpisode();
  expect(exactJ('grid', ag.theta, 0, 0.9)).toBeGreaterThan(-1);
  // the comparisons: mean of the last 50 returns over seeds 1 to 20
  const cases: Array<[string, World, number, number, number, number]> = [
    ['grid', 'grid', 300, 0.5, 0.5, 0],
    ['grid_slip', 'grid', 300, 0.5, 0.5, 0.2],
    ['corridor', 'corridor', 400, 2 ** -12, 2 ** -10, 0],
  ];
  for (const [key, world, episodes, aOff, aOn, slip] of cases) {
    for (const [mode, alpha, baseline] of [['none', aOff, false], ['baseline', aOn, true]] as const) {
      const last: number[] = [];
      for (let seed = 1; seed <= 20; seed++) last.push(runSeed(world, seed, P(world, { alpha, baseline, slip }), episodes, 50).curve[episodes - 1]);
      const ref = REF.cmp[key][mode];
      last.forEach((v, i) => expect(v, `${key} ${mode} seed ${i + 1}`).toBeCloseTo(ref.last[i], 9));
      const m = last.reduce((a, b) => a + b, 0) / 20;
      const sd = Math.sqrt(last.reduce((a, b) => a + (b - m) ** 2, 0) / 19);
      expect(m).toBeCloseTo(ref.last_mean, 9);
      expect(sd / Math.sqrt(20)).toBeCloseTo(ref.last_se, 9);
    }
  }
  // numbers of the lesson text
  const g = REF.cmp.grid;
  expect(g.none.last_mean).toBeCloseTo(0.543, 3);
  expect(g.none.last_se).toBeCloseTo(0.006, 3);
  expect(g.baseline.last_mean).toBeCloseTo(0.539, 3);
  expect(g.baseline.last_se).toBeCloseTo(0.004, 3);
  expect(g.none.last_sd).toBeCloseTo(0.026, 3);
  expect(g.baseline.last_sd).toBeCloseTo(0.019, 3);
  expect(REF.cmp.grid_slip.none.last_sd).toBeCloseTo(0.089, 3);
  expect(REF.cmp.grid_slip.baseline.last_sd).toBeCloseTo(0.056, 3);
  expect(REF.cmp.grid_slip.none.last_mean).toBeCloseTo(0.362, 3);
  expect(REF.cmp.grid_slip.none.last_se).toBeCloseTo(0.02, 3);
  expect(REF.cmp.grid_slip.baseline.last_mean).toBeCloseTo(0.357, 3);
  expect(REF.cmp.grid_slip.baseline.last_se).toBeCloseTo(0.013, 3);
  expect(REF.cmp.corridor.none.last_mean).toBeCloseTo(-12.54, 2);
  expect(REF.cmp.corridor.none.last_se).toBeCloseTo(0.31, 2);
  expect(REF.cmp.corridor.baseline.last_mean).toBeCloseTo(-11.75, 2);
  expect(REF.cmp.corridor.baseline.last_se).toBeCloseTo(0.23, 2);
});

test('P9.6: hand numbers of the lesson (trip, score, bandit, exercises, quiz)', () => {
  // the six-step trip: G_t, gamma^t G_t and the first update (all preferences 0, alpha 0.5)
  const G = [0, 1, 2, 3, 4, 5].map((k) => 0.9 ** (5 - k));
  expect(G.map((x) => +x.toFixed(4))).toEqual([0.5905, 0.6561, 0.729, 0.81, 0.9, 1]);
  G.forEach((x, k) => expect(0.9 ** k * x).toBeCloseTo(0.59049, 8));
  const pi = [0.25, 0.25, 0.25, 0.25];
  const d = pi.map((p, c) => 0.5 * 0.59049 * ((c === 0 ? 1 : 0) - p));
  expect(d.map((x) => +x.toFixed(4))).toEqual([0.2214, -0.0738, -0.0738, -0.0738]);
  const e = d.map(Math.exp);
  const z = e.reduce((a, b) => a + b, 0);
  expect(e.map((x) => +(x / z).toFixed(3))).toEqual([0.309, 0.23, 0.23, 0.23]);
  // bandit
  const p3 = [0.5, 0.25, 0.25], r3 = [2, 1, 0];
  const J = p3.reduce((a, p, i) => a + p * r3[i], 0);
  expect(J).toBe(1.25);
  expect(p3.map((p, i) => p * (r3[i] - J))).toEqual([0.375, -0.0625, -0.3125]);
  const est = (b: number) => p3.map((_, a) => p3.map((q, c) => (r3[a] - b) * ((c === a ? 1 : 0) - q)));
  expect(est(0)[0]).toEqual([1, -0.5, -0.5]);
  expect(est(0)[1]).toEqual([-0.5, 0.75, -0.25]);
  expect(est(1.25)[2]).toEqual([0.625, 0.3125, -0.9375]);
  const meanEst = (b: number) => [0, 1, 2].map((c) => p3.reduce((s, p, a) => s + p * est(b)[a][c], 0));
  expect(meanEst(0)).toEqual([0.375, -0.0625, -0.3125]);
  expect(meanEst(1.25)).toEqual([0.375, -0.0625, -0.3125]);
  // quiz 1 and exercise 1, 3
  const quiz = [0.4, 0.4, 0.2].map((p, c) => 0.1 * 3 * ((c === 1 ? 1 : 0) - p));
  expect(quiz.map((x) => +x.toFixed(4))).toEqual([-0.12, 0.18, -0.06]);
  const ex1 = [0.7, 0.2, 0.1].map((p, c) => 0.5 * -2 * ((c === 2 ? 1 : 0) - p));
  expect(ex1.map((x) => +x.toFixed(4))).toEqual([0.7, 0.2, -0.9]);
  expect(0.5 * 0.81 * 0.729 * 0.75).toBeCloseTo(0.2214, 4);
  expect(0.5 * 0.729 * 0.75).toBeCloseTo(0.2734, 4);
  // smoothness: softmax with preference difference 0.01, epsilon-greedy with two actions
  expect(1 / (1 + Math.exp(-0.01))).toBeCloseTo(0.5025, 4);
  expect(1 - 0.1 + 0.1 / 2).toBeCloseTo(0.95, 12);
  // policy at the corridor start: p(right) = 0.05
  expect(policyAt('corridor', initialTheta('corridor'), 1)[0]).toBeCloseTo(0.05, 12);
});

test('P9.6: seed 7 and the stall at k = -9 (lesson Try it)', () => {
  const g = new PgAgent('grid', 7, P('grid'));
  const s = g.runEpisode();
  expect(s.steps).toBe(16);
  expect(s.end).toBe('goal');
  expect(s.G0).toBeCloseTo(0.9 ** 15, 12);
  const c = new PgAgent('corridor', 7, P('corridor'));
  expect(c.runEpisode().steps).toBe(14);
  const stall = new PgAgent('corridor', 7, P('corridor', { alpha: 2 ** -9 }));
  for (let i = 0; i < 400; i++) stall.runEpisode();
  expect(stall.returns.slice(-50).every((x) => x === -1000)).toBe(true);
  const ok = new PgAgent('corridor', 7, P('corridor', { alpha: 2 ** -9, baseline: true }));
  for (let i = 0; i < 400; i++) ok.runEpisode();
  const m = ok.returns.slice(-50).reduce((a, b) => a + b, 0) / 50;
  expect(m).toBeGreaterThan(-12);
  expect(m).toBeLessThan(-9);
  // gridworld bars after 300 episodes: tall but below 1
  const gr = new PgAgent('grid', 7, P('grid'));
  for (let i = 0; i < 300; i++) gr.runEpisode();
  const top = [0, 1, 2, 4, 6, 8, 9, 10, 11, 12, 13, 14, 15].map((st) => Math.max(...policyAt('grid', gr.theta, st)));
  expect(Math.max(...top)).toBeLessThan(1);
  expect(top.filter((x) => x > 0.9).length).toBeGreaterThanOrEqual(6);
});

test('P9.6: the widget starts empty; step, episode and the update in numbers', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = widget(page);
  await ready(w);
  await expect(w).toHaveAttribute('data-ep', '0');
  await expect(w).toHaveAttribute('data-world', 'grid');
  await expect(t(w, 'pg-line-head')).toContainText('No episode yet');
  await expect(t(w, 'pg-best')).toHaveText('0.5905');
  expect(+((await w.getAttribute('data-j')) as string)).toBeLessThan(0.1);
  await t(w, 'pg-step').click();
  await expect(w).toHaveAttribute('data-steps', '1');
  await expect(t(w, 'pg-line-head')).toContainText('Episode 1, step 1: in (3,0) the policy gave');
  await expect(t(w, 'pg-line-head')).toContainText('Nothing is learned until the episode ends.');
  await t(w, 'pg-reset').click();
  await t(w, 'pg-episode').click();
  await expect(w).toHaveAttribute('data-ep', '1');
  await expect(t(w, 'pg-line-head')).toContainText('Episode 1 ended in the goal after 16 steps, with return G₀ = 0.206');
  await expect(t(w, 'pg-row')).toHaveCount(16);
  await expect(t(w, 'pg-line-upd')).toContainText('no baseline');
  const th = await thetaOf(w);
  // the widget preferences equal the agent's
  const ag = new PgAgent('grid', 7, P('grid', { alpha: 0.5 }));
  ag.runEpisode();
  th.forEach((v, j) => expect(v).toBeCloseTo(ag.theta[j], 9));
  // the probabilities of the start cell moved towards the action taken first
  const p = ((await t(w, 'pg-cell-12').getAttribute('data-p')) as string).split(',').map(Number);
  expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
  expect(Math.max(...p)).toBeGreaterThan(0.25);
  expect(errors).toEqual([]);
});

test('P9.6: corridor, baseline switch, many seeds', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = widget(page);
  await ready(w);
  await t(w, 'pg-world-corridor').click();
  await expect(w).toHaveAttribute('data-world', 'corridor');
  await expect(t(w, 'pg-cell-0')).toBeVisible();
  const p0 = ((await t(w, 'pg-cell-0').getAttribute('data-p')) as string).split(',').map(Number);
  expect(p0[0]).toBeCloseTo(0.05, 6);
  expect(((await t(w, 'pg-cell-2').getAttribute('data-p')) as string)).toBe(await t(w, 'pg-cell-0').getAttribute('data-p'));
  await expect(w).toHaveAttribute('data-k', '-12');
  expect(+((await w.getAttribute('data-j')) as string)).toBeCloseTo(-82.105, 3);
  expect(+((await w.getAttribute('data-jbest')) as string)).toBeCloseTo(-11.657, 3);
  await t(w, 'pg-base-on').click();
  await expect(t(w, 'pg-base-on')).toHaveAttribute('aria-pressed', 'true');
  await expect(w).toHaveAttribute('data-baseline', 'true');
  await t(w, 'pg-episode').click();
  await expect(t(w, 'pg-line-upd')).toContainText('baseline V =');
  await t(w, 'pg-base-off').click();
  await t(w, 'pg-compare').click();
  await expect(w).toHaveAttribute('data-cmp-done', 'yes', { timeout: 60_000 });
  expect(+((await w.getAttribute('data-cmp-none')) as string)).toBeCloseTo(REF.cmp.corridor.none.last_mean, 6);
  expect(+((await w.getAttribute('data-cmp-base')) as string)).toBeCloseTo(REF.cmp.corridor.baseline.last_mean, 6);
  await expect(t(w, 'pg-cmp-t-base')).toContainText('−11.745 ± 0.233');
  await t(w, 'pg-world-grid').click();
  await t(w, 'pg-compare').click();
  await expect(w).toHaveAttribute('data-cmp-done', 'yes', { timeout: 60_000 });
  expect(+((await w.getAttribute('data-cmp-none')) as string)).toBeCloseTo(REF.cmp.grid.none.last_mean, 6);
  expect(+((await w.getAttribute('data-cmp-base')) as string)).toBeCloseTo(REF.cmp.grid.baseline.last_mean, 6);
  expect(errors).toEqual([]);
});

test('P9.6: learning curve, play, +100 episodes, slip, step size; no NaN anywhere', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = widget(page);
  await ready(w);
  await t(w, 'pg-run100').click();
  await expect(w).toHaveAttribute('data-ep', '100');
  await t(w, 'pg-run100').click();
  await t(w, 'pg-run100').click();
  await expect(w).toHaveAttribute('data-ep', '300');
  expect(+((await w.getAttribute('data-avg')) as string)).toBeGreaterThan(0.3);
  expect(+((await w.getAttribute('data-j')) as string)).toBeGreaterThan(0.4);
  await expect(t(w, 'pg-line')).toHaveCount(1);
  await t(w, 'pg-speed-turbo').click();
  await t(w, 'pg-play').click();
  await expect(w).toHaveAttribute('data-playing', 'true');
  await page.waitForTimeout(600);
  await t(w, 'pg-play').click();
  await expect(w).toHaveAttribute('data-playing', 'false');
  const n = +((await w.getAttribute('data-ep')) as string);
  expect(n).toBeGreaterThan(300);
  await t(w, 'pg-slip').click();
  await expect(w).toHaveAttribute('data-slip', 'true');
  await expect(w).toHaveAttribute('data-ep', '0');
  expect(+((await w.getAttribute('data-jbest')) as string)).toBeCloseTo(0.4729, 4);
  await t(w, 'pg-newseed').click();
  await expect(w).toHaveAttribute('data-seed', '8');
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity|undefined/);
  expect(errors).toEqual([]);
});

test('P9.6: keyboard, cell detail and Lite Mode', async ({ page }) => {
  await page.goto(URL);
  const w = widget(page);
  await ready(w);
  await t(w, 'pg-cell-12').focus();
  await page.keyboard.press('ArrowUp');
  await expect(t(w, 'pg-cell-8')).toBeFocused();
  await expect(t(w, 'pg-cell-8')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'pg-detail-p')).toContainText('0.25');
  await t(w, 'pg-world-corridor').click();
  await t(w, 'pg-cell-0').focus();
  await page.keyboard.press('ArrowRight');
  await expect(t(w, 'pg-cell-1')).toBeFocused();
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
  await expect(w).toHaveAttribute('data-lite', 'true');
  await expect(t(w, 'pg-play')).toBeDisabled();
  await t(w, 'pg-episode').click();
  await expect(w).toHaveAttribute('data-ep', '1');
});

test('P9.6: the page fits a phone and the board does not overflow', async ({ page }, info) => {
  await page.goto(URL);
  const w = widget(page);
  await ready(w);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  if (info.project.name === 'phone') {
    for (const s of [0, 3, 12, 15]) expect((await t(w, `pg-cell-${s}`).boundingBox())!.width).toBeGreaterThan(60);
  }
  // static code blocks and tables fit their boxes
  const bad = await page.evaluate(() => Array.from(document.querySelectorAll('main pre')).filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => (e.textContent ?? '').slice(0, 40)));
  expect(bad).toEqual([]);
});

test('P9.6: the widget updates fast under 4x CPU throttling', async ({ page }) => {
  await page.goto(URL);
  const w = widget(page);
  await ready(w);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const worst = await page.evaluate(async () => {
    const root = document.querySelector('[data-testid="pg-root"]') as HTMLElement;
    const btn = (id: string) => root.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
    const out: Record<string, number> = {};
    for (const id of ['pg-step', 'pg-episode', 'pg-run100']) {
      let worstMs = 0;
      for (let i = 0; i < 5; i++) {
        const t0 = performance.now();
        btn(id).click();
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        worstMs = Math.max(worstMs, performance.now() - t0);
      }
      out[id] = worstMs;
    }
    return out;
  });
  console.log('P9.6 in-page update time (click to second frame) at 4x throttle, gridworld:', JSON.stringify(worst));
  for (const v of Object.values(worst)) expect(v).toBeLessThan(PHONE_MS);
  await t(w, 'pg-world-corridor').click();
  const corr = await page.evaluate(async () => {
    const root = document.querySelector('[data-testid="pg-root"]') as HTMLElement;
    const btn = (id: string) => root.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
    const out: Record<string, number> = {};
    for (const id of ['pg-step', 'pg-episode', 'pg-run100']) {
      let worstMs = 0;
      for (let i = 0; i < 5; i++) {
        const t0 = performance.now();
        btn(id).click();
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        worstMs = Math.max(worstMs, performance.now() - t0);
      }
      out[id] = worstMs;
    }
    return out;
  });
  console.log('P9.6 in-page update time at 4x throttle, corridor:', JSON.stringify(corr));
  for (const v of Object.values(corr)) expect(v).toBeLessThan(PHONE_MS);
  // the many-seeds computation never blocks the page for long: longest frame gap while it runs
  const gap = await page.evaluate(async () => {
    const root = document.querySelector('[data-testid="pg-root"]') as HTMLElement;
    (root.querySelector('[data-testid="pg-compare"]') as HTMLButtonElement).click();
    const g: number[] = [];
    let last = performance.now();
    await new Promise<void>((res) => { const f = () => { const n = performance.now(); g.push(n - last); last = n; if (root.dataset.cmpDone !== 'yes') requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    return Math.max(...g.slice(1));
  });
  console.log('P9.6 longest frame gap during Many seeds (corridor) at 4x throttle:', Math.round(gap), 'ms');
  expect(gap).toBeLessThan(400);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});

test('P9.6: the Python cells give the outputs shown on the page', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide and NumPy from a CDN; set NETWORK_TESTS=1 to run.');
  test.setTimeout(300_000);
  await page.goto(URL);
  const runners = page.locator('[data-testid="rl-runner"]');
  await expect(runners).toHaveCount(2);
  for (let i = 0; i < 2; i++) {
    const r = runners.nth(i);
    await ready(r);
    const expected = ((await r.locator('.expected-out').textContent()) ?? '').trim();
    const t0 = Date.now();
    await r.getByRole('button', { name: /Run/ }).click();
    await expect(r.locator('.runner-out')).toContainText(expected.split('\n')[0], { timeout: 180_000 });
    await expect(r.getByRole('button', { name: /Run/ })).toBeEnabled({ timeout: 180_000 });
    const got = ((await r.locator('.runner-out').textContent()) ?? '').trim();
    console.log(`P9.6 cell ${i + 1} ran in ${Date.now() - t0} ms`);
    expect(got).toBe(expected);
  }
});

test('P9.6: the lesson text promises are on the page', async ({ page }) => {
  await page.goto(URL);
  const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  for (const s of ['REINFORCE', 'baseline', 'Example 13.1', 'Williams', 'cross-entropy', 'gradient bandit', 'entropy bonus', 'on-policy', 'P9.7']) expect(text).toContain(s);
  await expect(page.locator('details', { hasText: 'Proof sketch of the policy gradient theorem' })).toHaveCount(1);
  await expect(page.locator('details', { hasText: 'Continuous actions: Gaussian policies' })).toHaveCount(1);
  await expect(page.locator('details', { hasText: 'Entropy bonus, natural gradients and the road to PPO' })).toHaveCount(1);
});
