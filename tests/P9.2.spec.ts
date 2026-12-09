import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { mulberry32, makeBandit, mix, Agent, Testbed, Game, METHODS, type MethodId } from '../src/widgets/rl/banditFns';
import { PHONE_MS } from './phone-budget';

const URL = '/rl/exploration-vs-exploitation/';
const REF = JSON.parse(readFileSync('tests/data/P9.2-reference.json', 'utf8'));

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

test('P9.2: the generator, the bandits, the agents, the testbed and the game match NumPy', () => {
  const r = mulberry32(12345);
  REF.stream.forEach((v: number) => expect(r()).toBeCloseTo(v, 12));
  for (const [s, q] of Object.entries(REF.bandit) as [string, number[]][]) {
    makeBandit(+s, 10).forEach((v, i) => expect(v).toBeCloseTo(q[i], 10));
  }
  const q7 = makeBandit(7, 10);
  const cfg: Record<string, [MethodId, number, number]> = {
    'greedy-0-2': ['greedy', 0, 2], 'eps-0.1-2': ['eps', 0.1, 2], 'optimistic-0-2': ['optimistic', 0, 2], 'ucb-0-2': ['ucb', 0, 2], 'ucb-0-0.5': ['ucb', 0, 0.5],
  };
  for (const [key, [m, eps, c]] of Object.entries(cfg)) {
    const ref = REF.agents[key];
    const ag = new Agent(q7, m, { eps, c }, mix(7, 3));
    expect(ag.best).toBe(ref.best);
    ref.actions.forEach((a: number, i: number) => {
      const o = ag.step();
      expect(o.a, `${key} step ${i}`).toBe(a);
      expect(o.r).toBeCloseTo(ref.rewards[i], 9);
      expect(o.explored).toBe(ref.explored[i]);
    });
    ag.Q.forEach((v, i) => expect(v).toBeCloseTo(ref.Q[i], 9));
    expect(ag.N).toEqual(ref.N);
  }
  const tb = REF.testbed;
  const bed = new Testbed(tb.seed, tb.steps, tb.k, { eps: tb.eps, c: tb.c });
  for (let i = 0; i < tb.runs; i++) bed.addRun();
  for (const m of METHODS) {
    for (const kind of ['reward', 'optimal', 'regret'] as const) {
      const got = bed.mean(m.id, kind);
      const ref = tb.curves[m.id][kind];
      for (const step of [0, 1, 9, 10, 49, 100, 199]) expect(got[step], `${m.id} ${kind} ${step}`).toBeCloseTo(ref[step], 8);
    }
  }
  const g = new Game(REF.game.seed, REF.game.k);
  REF.game.q.forEach((v: number, i: number) => expect(g.q[i]).toBeCloseTo(v, 10));
  REF.game.arms.forEach((a: number, j: number) => expect(g.pull(a)).toBeCloseTo(REF.game.rewards[j], 9));
});

test('P9.2: numbers quoted on the page (greedy lock-in, UCB example, seeds)', () => {
  // UCB example at t = 10 and the quiz
  const ucb = (Q: number[], N: number[], tt: number, c: number) => Q.map((q, i) => q + c * Math.sqrt(Math.log(tt) / N[i]));
  const s = ucb([1.0, 1.2, 0.5], [5, 4, 1], 10, 2);
  expect(s[0]).toBeCloseTo(2.357, 3); expect(s[1]).toBeCloseTo(2.717, 3); expect(s[2]).toBeCloseTo(3.535, 3);
  const s1 = ucb([1.0, 1.2, 0.5], [5, 4, 1], 10, 1);
  expect(s1.map((v) => +v.toFixed(3))).toEqual([1.679, 1.959, 2.017]);
  const qz = ucb([1.0, 0.8, -0.5], [12, 4, 1], 30, 1);
  expect(qz[1]).toBeGreaterThan(qz[0]); expect(qz[0]).toBeGreaterThan(qz[2]);
  expect(qz.map((v) => +v.toFixed(2))).toEqual([1.53, 1.72, 1.34]);
  // seed 21: greedy locks onto machine 10; the others find machine 2
  const q = makeBandit(21, 10);
  const ags = METHODS.map((m, i) => new Agent(q, m.id, { eps: 0.1, c: 2 }, mix(21, i + 1)));
  for (let i = 0; i < 1000; i++) ags.forEach((a) => a.step());
  expect(ags[0].N[9]).toBe(995);
  expect(ags[0].N[1]).toBe(0);
  expect(ags[0].sum / 1000).toBeCloseTo(0.62, 2);
  expect([1, 2, 3].map((i) => +(ags[i].N[1] / 1000).toFixed(2))).toEqual([0.91, 0.91, 0.96]);
  // seed 6, five machines
  const g = new Game(6, 5);
  expect(g.best).toBe(2);
  expect(g.q[2]).toBeGreaterThan(2.3);
  expect(g.q.reduce((a, b) => a + b, 0) / 5).toBeCloseTo(0.75, 2);
  // 500 bandits on the widget's testbed seed
  const bed = new Testbed(2018, 1000, 10, { eps: 0.1, c: 2 });
  for (let i = 0; i < 500; i++) bed.addRun();
  const last = (id: MethodId, kind: 'reward' | 'optimal') => bed.mean(id, kind).slice(900).reduce((a, b) => a + b, 0) / 100;
  expect(last('greedy', 'reward')).toBeCloseTo(0.98, 2);
  expect(last('greedy', 'optimal')).toBeCloseTo(0.37, 2);
  expect(last('eps', 'reward')).toBeCloseTo(1.36, 2);
  expect(last('optimistic', 'optimal')).toBeCloseTo(0.87, 2);
  expect(last('ucb', 'reward')).toBeCloseTo(1.48, 2);
  expect(bed.bestMean()).toBeCloseTo(1.53, 2);
});

test('P9.2: the slot-machine game (pulls, keys, reveal, new machines)', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="bg-root"]');
  await ready(w);
  await expect(w).toHaveAttribute('data-k', '5');
  await expect(t(w, 'bg-regret')).toHaveText('after Reveal');
  await t(w, 'bg-pull-3').click();
  await t(w, 'bg-pull-3').click();
  await t(w, 'bg-pull-1').click();
  await expect(w).toHaveAttribute('data-pulls', '3');
  await expect(t(w, 'bg-n-3')).toHaveText('2');
  await expect(t(w, 'bg-n-1')).toHaveText('1');
  await expect(t(w, 'bg-n-2')).toHaveText('0');
  await expect(t(w, 'bg-avg-2')).toHaveText('–');
  // the same rewards as the model: pull j pays q[a] + noise j
  const g = new Game(6, 5);
  const total = g.pull(2) + g.pull(2) + g.pull(0);
  expect(Number(await w.getAttribute('data-total'))).toBeCloseTo(total, 5);
  // keyboard: key 5 pulls machine 5, key 9 does nothing with 5 machines
  await t(w, 'bg-pull-1').focus();
  await page.keyboard.press('5');
  await page.keyboard.press('9');
  await expect(t(w, 'bg-n-5')).toHaveText('1');
  await expect(w).toHaveAttribute('data-pulls', '4');
  // reveal
  await t(w, 'bg-reveal').click();
  await expect(w).toHaveAttribute('data-revealed', 'true');
  await expect(w).toHaveAttribute('data-best', '3');
  await expect(t(w, 'bg-q-3')).toContainText('best');
  const reg = Number((await t(w, 'bg-regret').innerText()).replace('−', '-'));
  expect(reg).toBeCloseTo((g.q[2] - g.q[0]) + (g.q[2] - g.q[4]), 1);
  await expect(t(w, 'bg-share')).toHaveText('50%');
  // 10 machines and new machines
  await t(w, 'bg-k-10').click();
  await expect(w).toHaveAttribute('data-k', '10');
  await expect(w).toHaveAttribute('data-pulls', '0');
  await expect(w).toHaveAttribute('data-revealed', 'false');
  await t(w, 'bg-pull-10').click();
  await expect(t(w, 'bg-n-10')).toHaveText('1');
  await t(w, 'bg-new').click();
  await expect(w).toHaveAttribute('data-seed', '7');
  await expect(w).toHaveAttribute('data-pulls', '0');
  expect(errors).toEqual([]);
});

test('P9.2: the race, one bandit (steps, lock-in, sliders, lite mode)', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="br-root"]');
  await ready(w);
  await expect(w).toHaveAttribute('data-view', 'one');
  await expect(w).toHaveAttribute('data-t', '0');
  await t(w, 'br-step').click();
  await expect(w).toHaveAttribute('data-t', '1');
  const lineD = async () => (await w.locator('svg path.ln.m-eps').first().getAttribute('d')) ?? '';
  expect((await lineD()).length).toBeGreaterThan(5);
  await t(w, 'br-10').click();
  await expect(w).toHaveAttribute('data-t', '11');
  expect((await lineD()).split('L').length).toBe(11);
  for (const m of ['greedy', 'ucb']) expect(((await w.locator(`svg path.ln.m-${m === 'ucb' ? 'ucb' : 'greedy'}`).first().getAttribute('d')) ?? '').length).toBeGreaterThan(5);
  for (let i = 0; i < 10; i++) await t(w, 'br-100').click();
  await expect(w).toHaveAttribute('data-t', '1000');
  await expect(t(w, 'br-step')).toBeDisabled();
  await expect(t(w, 'br-row-greedy')).toHaveAttribute('data-fav', '10');
  await expect(t(w, 'br-row-greedy')).toHaveAttribute('data-share', '0.995');
  await expect(t(w, 'br-row-ucb')).toHaveAttribute('data-fav', '2');
  await expect(t(w, 'br-status')).toContainText('Greedy pulls machine 10');
  await expect(t(w, 'br-q')).toContainText('2: 2.59 (best)');
  // a slider restarts the run with the new setting
  const eps = w.locator('input[type="range"]').first();
  await eps.fill('0.3');
  await expect(w).toHaveAttribute('data-eps', '0.3');
  await expect(w).toHaveAttribute('data-t', '0');
  await t(w, 'br-new').click();
  await expect(w).toHaveAttribute('data-seed', '22');
  await t(w, 'br-reset').click();
  await expect(w).toHaveAttribute('data-t', '0');
  // play advances on its own and pauses
  await t(w, 'br-play').click();
  await expect.poll(async () => Number(await w.getAttribute('data-t'))).toBeGreaterThan(2);
  await t(w, 'br-play').click();
  const t0 = Number(await w.getAttribute('data-t'));
  await page.waitForTimeout(400);
  expect(Number(await w.getAttribute('data-t'))).toBe(t0);
  expect(errors).toEqual([]);
});

test('P9.2: the race, many bandits (runs, measures, stale settings)', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('[data-testid="br-root"]');
  await ready(w);
  await t(w, 'br-view-many').click();
  await expect(w).toHaveAttribute('data-view', 'many');
  await expect(t(w, 'br-bedstatus')).toContainText('Press a Run button');
  await t(w, 'br-run-100').click();
  await expect(w).toHaveAttribute('data-running', 'false', { timeout: 30_000 });
  await expect(w).toHaveAttribute('data-runs', '100');
  // the widget's numbers equal the model's
  const bed = new Testbed(2018, 1000, 10, { eps: 0.1, c: 2 });
  for (let i = 0; i < 100; i++) bed.addRun();
  for (const m of METHODS) {
    const row = t(w, `br-tab-${m.id}`);
    const r = bed.mean(m.id, 'reward').slice(900).reduce((a, b) => a + b, 0) / 100;
    expect(Number(await row.getAttribute('data-reward'))).toBeCloseTo(r, 3);
    expect(Number(await row.getAttribute('data-regret'))).toBeCloseTo(bed.mean(m.id, 'regret')[999], 2);
  }
  await expect(t(w, 'br-bedstatus')).toContainText('100 random bandits');
  const ds = await w.locator('svg path').evaluateAll((els) => els.map((e) => e.getAttribute('d') ?? ''));
  expect(ds.some((d) => d.includes('NaN'))).toBe(false);
  await t(w, 'br-metric-optimal').click();
  await expect(w).toHaveAttribute('data-metric', 'optimal');
  await t(w, 'br-metric-regret').click();
  await expect(w).toHaveAttribute('data-metric', 'regret');
  const c = w.locator('input[type="range"]').nth(1);
  await c.fill('1');
  await expect(t(w, 'br-bedstatus')).toContainText('settings changed');
  expect(errors).toEqual([]);
});

test('P9.2: Lite Mode has no autoplay and draws the averages when finished', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  await page.goto(URL);
  const w = page.locator('[data-testid="br-root"]');
  await ready(w);
  await expect(t(w, 'br-play')).toBeDisabled();
  await expect(w).toContainText('no autoplay');
  await t(w, 'br-step').click();
  expect(((await w.locator('svg path.ln.m-eps').first().getAttribute('d')) ?? '').length).toBeGreaterThan(5);
  await t(w, 'br-10').click();
  await expect(w).toHaveAttribute('data-t', '11');
  expect(((await w.locator('svg path.ln.m-eps').first().getAttribute('d')) ?? '').split('L').length).toBe(11);
  await t(w, 'br-view-many').click();
  await t(w, 'br-run-20').click();
  await expect(w).toHaveAttribute('data-runs', '20', { timeout: 30_000 });
  const ds = await w.locator('svg path').evaluateAll((els) => els.map((e) => e.getAttribute('d') ?? ''));
  expect(ds.some((d) => d.includes('NaN'))).toBe(false);
});

test('P9.2: the widgets update fast under 4x CPU throttling', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('[data-testid="br-root"]');
  await ready(w);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ms = async (fn: () => Promise<void>) => { const a = Date.now(); await fn(); return Date.now() - a; };
  const step = await ms(async () => { await t(w, 'br-100').click(); await expect(w).toHaveAttribute('data-t', '100'); });
  console.log('P9.2 timing: +100 steps (4 agents)', step, 'ms');
  expect(step).toBeLessThan(900);
  await t(w, 'br-view-many').click();
  // each frame of the testbed run is time-boxed, so no single task is long: measure the longest gap between frames
  await page.evaluate(() => {
    (window as any).__gaps = [];
    let last = performance.now();
    const f = () => { const n = performance.now(); (window as any).__gaps.push(n - last); last = n; (window as any).__raf = requestAnimationFrame(f); };
    (window as any).__raf = requestAnimationFrame(f);
  });
  await t(w, 'br-run-500').click();
  await expect(w).toHaveAttribute('data-running', 'false', { timeout: 60_000 });
  const maxGap = await page.evaluate(() => { cancelAnimationFrame((window as any).__raf); return Math.max(...(window as any).__gaps.slice(1)); });
  console.log('P9.2 timing: longest frame gap while running 500 bandits', Math.round(maxGap), 'ms');
  expect(maxGap).toBeLessThan(PHONE_MS);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});

test('P9.2: the Python cells give the numbers on the page', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide and NumPy from a CDN; set NETWORK_TESTS=1 to run.');
  test.setTimeout(240_000);
  await page.goto(URL);
  const run = async (n: number) => {
    const r = page.locator('.runner').nth(n);
    await ready(r);
    await r.getByRole('button', { name: /Run/ }).click();
    return r.locator('.runner-out');
  };
  const o1 = await run(0);
  await expect(o1).toContainText('n=4 r=8  Q=5.00  mean=5.00', { timeout: 120_000 });
  await expect(o1).toContainText('n=4 r=8  Q=5.8125');
  const o2 = await run(1);
  await expect(o2).toContainText('pulls per arm: [4 0 6]', { timeout: 60_000 });
  await expect(o2).toContainText('+3.52');
  await expect(o2).toContainText('1.43');
  const o3 = await run(2);
  await expect(o3).toContainText('best possible 1.50', { timeout: 120_000 });
  await expect(o3).toContainText('greedy        1.06     40%      458');
  await expect(o3).toContainText('UCB c=2        1.45     86%      151');
});
