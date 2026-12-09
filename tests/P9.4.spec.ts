import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { QAgent, optimalQ, greedyActions, type Params } from '../src/widgets/rl/qlearnFns';
import { step as envStep, START, GOAL, PIT } from '../src/widgets/rl/gridworld';
import { PHONE_MS } from './phone-budget';

const URL = '/rl/q-learning/';
const REF = JSON.parse(readFileSync('tests/data/P9.4-reference.json', 'utf8'));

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
const P = (o: Partial<Params> = {}): Params => ({ alpha: 0.5, eps: 0.1, gamma: 0.9, slip: 0, algo: 'q', limit: 100, ...o });
const widget = (page: Page) => page.locator('[data-testid="ql-root"]');
const qOf = async (w: Locator) => JSON.parse((await w.getAttribute('data-q')) as string) as number[];

test('P9.4: the agent, the value iteration and every update match the NumPy reference', () => {
  for (const [key, r] of Object.entries(REF.runs) as [string, any][]) {
    const ag = new QAgent(r.seed, { alpha: r.alpha, eps: r.eps, gamma: r.gamma, slip: r.slip, algo: r.algo, limit: r.limit });
    for (let i = 0; i < r.steps; i++) {
      const tr = ag.step();
      if (i < 40) {
        const f = r.first[i];
        expect([tr.s, tr.a, tr.s2], `${key} step ${i}`).toEqual([f.s, f.a, f.s2]);
        expect(tr.r).toBeCloseTo(f.r, 12);
        expect(tr.target).toBeCloseTo(f.target, 12);
        expect(tr.delta).toBeCloseTo(f.delta, 12);
      }
      if (i === 39) ag.Q.forEach((v, j) => expect(v, `${key} Q after 40 steps`).toBeCloseTo(r.snap.steps40[Math.floor(j / 4)][j % 4], 12));
    }
    ag.Q.forEach((v, j) => expect(v, `${key} final Q`).toBeCloseTo(r.Q[Math.floor(j / 4)][j % 4], 12));
    expect(ag.episodes).toBe(r.episodes);
    r.returns.forEach((g: number, i: number) => expect(ag.returns[i]).toBeCloseTo(g, 12));
  }
  for (const [key, ref] of Object.entries(REF.vstar) as [string, any][]) {
    const [slip, gamma] = key.split('_').map(Number);
    const Q = optimalQ(slip, gamma);
    Q.forEach((v, j) => expect(v).toBeCloseTo(ref.Q[Math.floor(j / 4)][j % 4], 10));
  }
  const q = optimalQ(0, 0.9);
  expect(Math.max(...Array.from(q.slice(START * 4, START * 4 + 4)))).toBeCloseTo(0.5905, 4);
  expect(Math.max(...Array.from(optimalQ(0.2, 0.9).slice(START * 4, START * 4 + 4)))).toBeCloseTo(0.4729, 4);
  expect(Math.max(...Array.from(optimalQ(0, 0.5).slice(START * 4, START * 4 + 4)))).toBeCloseTo(0.03125, 5);
});

test('P9.4: numbers quoted in the lesson (first episodes, step sizes, exploration)', () => {
  // seed 1, default settings: the first two episodes
  const ag = new QAgent(1, P());
  ag.runEpisode();
  expect(ag.prevLog.length).toBe(9);
  expect(ag.ends[0]).toBe('goal');
  const nz = ag.prevLog.filter((x) => x.delta !== 0);
  expect(nz.length).toBe(1);
  expect(nz[0].delta).toBeCloseTo(1, 12);
  expect(nz[0].qNew).toBeCloseTo(0.5, 12);
  ag.runEpisode();
  expect(ag.prevLog.length).toBe(33);
  const nz2 = ag.prevLog.filter((x) => x.delta !== 0).map((x) => +x.delta.toFixed(4));
  expect(nz2).toEqual([0.45, 0.5]);

  // the six-trip table: replay a fixed trip with the update rule
  const trip: Array<[number, number]> = [[12, 0], [8, 0], [4, 0], [0, 1], [1, 1], [2, 1]];
  const Q = new Float64Array(64);
  const rows: string[] = [];
  for (let ep = 1; ep <= 7; ep++) {
    trip.forEach(([s, a], i) => {
      const target = i === 5 ? 1 : 0.9 * Math.max(...[0, 1, 2, 3].map((b) => Q[trip[i + 1][0] * 4 + b]));
      Q[s * 4 + a] += 0.5 * (target - Q[s * 4 + a]);
    });
    rows.push(trip.map(([s, a]) => Q[s * 4 + a].toFixed(2)).join(' '));
  }
  expect(rows[0]).toBe('0.00 0.00 0.00 0.00 0.00 0.50');
  expect(rows[1]).toBe('0.00 0.00 0.00 0.00 0.23 0.75');
  expect(rows[5]).toBe('0.01 0.07 0.25 0.53 0.80 0.98');
  // alpha = 1: exactly gamma^(k-1)
  const Q1 = new Float64Array(64);
  for (let ep = 1; ep <= 6; ep++) trip.forEach(([s, a], i) => { const target = i === 5 ? 1 : 0.9 * Math.max(...[0, 1, 2, 3].map((b) => Q1[trip[i + 1][0] * 4 + b])); Q1[s * 4 + a] += 1 * (target - Q1[s * 4 + a]); });
  expect(trip.map(([s, a]) => +Q1[s * 4 + a].toFixed(4))).toEqual([0.5905, 0.6561, 0.729, 0.81, 0.9, 1]);

  // step size: median number of episodes until max Q(start) is within 0.01 of v*
  const maxQ = (a: QAgent) => Math.max(...[0, 1, 2, 3].map((b) => a.Q[START * 4 + b]));
  const median = (xs: number[]) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  const wanted: Record<string, number> = { '0.05': 244, '0.1': 122, '0.5': 24, '1': 10 };
  for (const [alpha, med] of Object.entries(wanted)) {
    const res: number[] = [];
    for (let seed = 1; seed <= 30; seed++) {
      const a = new QAgent(seed, P({ alpha: +alpha }));
      let e = 0;
      while (Math.abs(maxQ(a) - 0.5905) >= 0.01 && e < 4000) { a.runEpisode(); e++; }
      res.push(e);
    }
    expect(median(res), `alpha ${alpha}`).toBe(med);
  }
  // exploration: epsilon = 0 still finds the 6-step path in every one of 30 seeds (slip off)
  let shortest = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const a = new QAgent(seed, P({ eps: 0 }));
    for (let e = 0; e < 3000; e++) a.runEpisode();
    let s = START; let n = 0;
    while (s !== GOAL && s !== PIT && n < 30) { s = envStep(s, greedyActions(a.Q, s)[0], { slip: 0, stepReward: 0 }, 0.5).next; n++; }
    if (s === GOAL && n === 6) shortest++;
  }
  expect(shortest).toBe(30);
  // jitter of max Q(start) with slip: standard deviations 0.027, 0.055, 0.156 (10 seeds, episodes 2001 to 3000)
  const sdOf = (alpha: number) => {
    const sds: number[] = [];
    for (let seed = 1; seed <= 10; seed++) {
      const a = new QAgent(seed, P({ alpha, slip: 0.2 }));
      const v: number[] = [];
      for (let e = 1; e <= 3000; e++) { a.runEpisode(); if (e > 2000) v.push(maxQ(a)); }
      const m = v.reduce((x, y) => x + y, 0) / v.length;
      sds.push(Math.sqrt(v.reduce((x, y) => x + (y - m) ** 2, 0) / v.length));
    }
    return sds.reduce((x, y) => x + y, 0) / sds.length;
  };
  expect(sdOf(0.1)).toBeCloseTo(0.027, 3);
  expect(sdOf(0.5)).toBeCloseTo(0.055, 3);
  expect(sdOf(1)).toBeCloseTo(0.156, 3);
});

test('P9.4: terminal and time-limit targets, Sarsa against Q-learning in the lesson example', () => {
  // a step into the goal has target R; a cut-off step into a cell with best Q 0.75 still has 0.9 * 0.75
  const ag = new QAgent(1, P({ limit: 10, eps: 1 }));
  let sawLimitWithValue = false;
  let sawTerminal = false;
  for (let e = 0; e < 400 && !(sawLimitWithValue && sawTerminal); e++) {
    ag.runEpisode();
    const tr = ag.last!;
    if (tr.end === 'goal' || tr.end === 'pit') { sawTerminal = true; expect(tr.qNext).toBe(0); expect(tr.target).toBe(tr.r); }
    if (tr.end === 'limit' && tr.qNext > 0) { sawLimitWithValue = true; expect(tr.target).toBeCloseTo(0.9 * tr.qNext, 12); expect(tr.target).toBeGreaterThan(0); }
  }
  expect(sawTerminal).toBe(true);
  expect(sawLimitWithValue).toBe(true);
  const g = 0.9;
  expect(g * 0.75).toBeCloseTo(0.675, 12);
  expect(g * 0.8).toBeCloseTo(0.72, 12);
  expect(0.5 + 0.5 * (g * 0.8 - 0.5)).toBeCloseTo(0.61, 12);
  expect(g * -0.5).toBeCloseTo(-0.45, 12);
  expect(0.5 + 0.5 * (g * -0.5 - 0.5)).toBeCloseTo(0.025, 12);
  expect(g * (0.85 * 0.8 + 0.05 * (-0.5 + 0.6 + 0.6))).toBeCloseTo(0.6435, 12);
  expect(g * (0.925 * 0.5 + 0.025 * (0.2 + 0.2 - 0.1))).toBeCloseTo(0.423, 12);
  // quiz 1: 5 + 0.1 (2 + 0.5 * 4 - 5) = 4.9 ; the Sarsa-like, no-bootstrap and no-step-size distractors
  expect(5 + 0.1 * (2 + 0.5 * 4 - 5)).toBeCloseTo(4.9, 12);
  expect(5 + 0.1 * (2 + 0.5 * 3 - 5)).toBeCloseTo(4.85, 12);
  expect(5 + 0.1 * (2 - 5)).toBeCloseTo(4.7, 12);
  expect(2 + 0.5 * 4).toBe(4);
  // quiz 2
  expect(0.9 * 3).toBeCloseTo(2.7, 12);
});

test('P9.4: the widget starts empty and the first episode shows the update in numbers', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = widget(page);
  await ready(w);
  await expect(w).toHaveAttribute('data-ep', '0');
  await expect(w).toHaveAttribute('data-algo', 'q');
  await expect(t(w, 'ql-line-move')).toContainText('No step yet');
  await expect(t(w, 'ql-vstar')).toHaveText('0.5905');
  await t(w, 'ql-step').click();
  await expect(w).toHaveAttribute('data-steps', '1');
  await expect(t(w, 'ql-line-move')).toContainText(/Episode 1, step 1: in \(3,0\) the agent chose/);
  await expect(t(w, 'ql-line-target')).toContainText('Target = R + γ · max Q(S′, ·) = 0 + 0.9 × 0 = 0.');
  await expect(t(w, 'ql-line-new')).toContainText('= 0.');
  await t(w, 'ql-reset').click();
  await t(w, 'ql-episode').click();
  await expect(w).toHaveAttribute('data-ep', '1');
  await expect(t(w, 'ql-row')).toHaveCount(9);
  await expect(t(w, 'ql-line-target')).toContainText('(0,3) is terminal, so its value is 0 and nothing is added: target = R = 1.');
  await expect(t(w, 'ql-line-delta')).toContainText('= 1 − 0 = 1.');
  await expect(t(w, 'ql-line-new')).toContainText('= 0 + 0.5 × 1 = 0.5.');
  await expect(t(w, 'ql-cell-2')).toHaveAttribute('data-arrows', '→');
  expect(+((await t(w, 'ql-cell-2').getAttribute('data-max')) as string)).toBeCloseTo(0.5, 6);
  await expect(t(w, 'ql-ends')).toHaveText('1 / 0 / 0');
  await t(w, 'ql-episode').click();
  await expect(t(w, 'ql-row')).toHaveCount(33);
  await expect(t(w, 'ql-n')).toContainText('2, 42');
  expect(errors).toEqual([]);
});

test('P9.4: the widget table equals the NumPy table after 40 steps and after 3 episodes', async ({ page }) => {
  await page.goto(URL);
  const w = widget(page);
  await ready(w);
  const ref = REF.runs['q_a0.5_e0.1_s0'].snap;
  for (let i = 0; i < 40; i++) await t(w, 'ql-step').click();
  await expect(w).toHaveAttribute('data-steps', '40');
  const q40 = await qOf(w);
  q40.forEach((v, j) => expect(v).toBeCloseTo(ref.steps40[Math.floor(j / 4)][j % 4], 9));
  await t(w, 'ql-reset').click();
  for (let i = 0; i < 3; i++) await t(w, 'ql-episode').click();
  await expect(w).toHaveAttribute('data-ep', '3');
  const q3 = await qOf(w);
  q3.forEach((v, j) => expect(v).toBeCloseTo(ref.episodes3[Math.floor(j / 4)][j % 4], 9));
});

test('P9.4: Sarsa, slip, time limit, sliders and new seeds', async ({ page }) => {
  await page.goto(URL);
  const w = widget(page);
  await ready(w);
  await t(w, 'ql-slip').click();
  await expect(w).toHaveAttribute('data-slip', 'true');
  await expect(t(w, 'ql-vstar')).toHaveText('0.4729');
  await t(w, 'ql-slip').click();
  await expect(t(w, 'ql-vstar')).toHaveText('0.5905');
  // gamma slider changes v*
  const sliders = w.locator('input[type="range"]');
  await sliders.nth(2).fill('0.5');
  await expect(t(w, 'ql-vstar')).toHaveText('0.0313');
  await sliders.nth(2).fill('0.9');
  await expect(t(w, 'ql-vstar')).toHaveText('0.5905');
  // alpha slider is used in the update line
  await sliders.nth(0).fill('1');
  await t(w, 'ql-episode').click();
  await expect(t(w, 'ql-line-new')).toContainText('= 0 + 1 × 1 = 1.');
  // Sarsa shows A'
  await t(w, 'ql-algo-sarsa').click();
  await expect(w).toHaveAttribute('data-algo', 'sarsa');
  await expect(w).toHaveAttribute('data-ep', '0');
  await t(w, 'ql-step').click();
  await expect(t(w, 'ql-line-target')).toContainText('Sarsa picked A′ =');
  await expect(t(w, 'ql-line-target')).toContainText('Q(S′, A′)');
  // a new seed starts over with a different first episode
  await t(w, 'ql-algo-q').click();
  await t(w, 'ql-episode').click();
  const rows1 = await t(w, 'ql-row').count();
  await t(w, 'ql-newseed').click();
  await expect(w).toHaveAttribute('data-seed', '2');
  await expect(w).toHaveAttribute('data-ep', '0');
  await t(w, 'ql-episode').click();
  const rows2 = await t(w, 'ql-row').count();
  expect(rows1 === 9 || rows1 !== rows2).toBe(true);
  // the time limit: the last step of a cut-off episode still bootstraps
  await t(w, 'ql-reset').click();
  await t(w, 'ql-limit').click();
  await expect(w).toHaveAttribute('data-limit', '10');
  await sliders.nth(1).fill('1');
  let found = false;
  for (let i = 0; i < 60 && !found; i++) {
    await t(w, 'ql-episode').click();
    if (await t(w, 'ql-line-limit').count()) found = true;
  }
  expect(found).toBe(true);
  await expect(t(w, 'ql-line-limit')).toContainText('10-step time limit stops the episode here, but');
  await expect(t(w, 'ql-line-target')).toContainText('Target = R + γ · max Q(S′, ·)');
  expect(+((await w.getAttribute('data-limits')) as string)).toBeGreaterThan(0);
  // the Try-it recipe: time limit 10, epsilon 1, 100 episodes, then one more: the target is positive although the episode was cut off
  await t(w, 'ql-reset').click();
  await t(w, 'ql-run100').click();
  let positive = false;
  for (let i = 0; i < 6 && !positive; i++) {
    await t(w, 'ql-episode').click();
    if (await t(w, 'ql-line-limit').count()) {
      const text = (await t(w, 'ql-line-target').textContent()) ?? '';
      positive = /× 0\.\d*[1-9]\d* = 0\.\d*[1-9]/.test(text);
    }
  }
  expect(positive).toBe(true);
});

test('P9.4: learning curve, play, pause and +100 episodes; no NaN anywhere', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = widget(page);
  await ready(w);
  await t(w, 'ql-run100').click();
  await expect(w).toHaveAttribute('data-ep', '100');
  const avg = +((await w.getAttribute('data-avg')) as string);
  expect(avg).toBeGreaterThan(0.3);
  expect(avg).toBeLessThan(0.5905);
  const err100 = +((await w.getAttribute('data-err')) as string);
  expect(err100).toBeLessThan(0.3);
  const pts = await t(w, 'ql-line').getAttribute('points');
  expect(pts).not.toContain('NaN');
  await t(w, 'ql-speed-turbo').click();
  await t(w, 'ql-play').click();
  await expect(w).toHaveAttribute('data-playing', 'true');
  await expect.poll(async () => +((await w.getAttribute('data-ep')) as string), { timeout: 10_000 }).toBeGreaterThan(400);
  await t(w, 'ql-play').click();
  await expect(w).toHaveAttribute('data-playing', 'false');
  const ep = await w.getAttribute('data-ep');
  await page.waitForTimeout(300);
  await expect(w).toHaveAttribute('data-ep', ep as string);
  // after 500 episodes or more the table is closer to q* (cells never reached keep their zeros) and the start cell is at 0.59
  expect(+((await w.getAttribute('data-err')) as string)).toBeLessThan(err100);
  await expect(t(w, 'ql-cell-12')).toHaveAttribute('data-max', /^0\.59/);
  const html = await w.innerHTML();
  expect(html).not.toContain('NaN');
  expect(html).not.toContain('Infinity');
  expect(errors).toEqual([]);
});

test('P9.4: keyboard, cell detail and Lite Mode', async ({ page }) => {
  await page.goto(URL);
  const w = widget(page);
  await ready(w);
  await t(w, 'ql-run100').click();
  const cell = t(w, 'ql-cell-12');
  await cell.focus();
  await expect(cell).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ArrowUp');
  await expect(t(w, 'ql-cell-8')).toBeFocused();
  await expect(t(w, 'ql-detail')).toContainText('Cell (2,0)');
  await expect(t(w, 'ql-detail-q')).toBeVisible();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(t(w, 'ql-cell-3')).toBeFocused();
  await expect(t(w, 'ql-detail')).toContainText('terminal');
  await t(w, 'ql-cell-5').click();
  await expect(t(w, 'ql-detail')).toContainText('wall');
  // Lite Mode: no autoplay, Step and Episode still work
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
  await expect(t(w, 'ql-play')).toBeDisabled();
  await expect(w).toHaveAttribute('data-lite', 'true');
  const before = +((await w.getAttribute('data-ep')) as string);
  await t(w, 'ql-episode').click();
  await expect(w).toHaveAttribute('data-ep', String(before + 1));
});

test('P9.4: the page fits a phone and the board does not overflow', async ({ page }, info) => {
  await page.goto(URL);
  const w = widget(page);
  await ready(w);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
  const box = await w.boundingBox();
  const vw = page.viewportSize()!.width;
  expect(box!.width).toBeLessThanOrEqual(vw);
  if (info.project.name === 'phone') {
    for (const s of [0, 3, 12, 15]) {
      const b = await t(w, `ql-cell-${s}`).boundingBox();
      expect(b!.width).toBeGreaterThan(60);
    }
  }
});

test('P9.4: the widget updates fast under 4x CPU throttling', async ({ page }) => {
  await page.goto(URL);
  const w = widget(page);
  await ready(w);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ms = async (fn: () => Promise<void>) => { const a = Date.now(); await fn(); return Date.now() - a; };
  const step = await ms(async () => { await t(w, 'ql-step').click(); await expect(w).toHaveAttribute('data-steps', '1'); });
  const ep = await ms(async () => { await t(w, 'ql-episode').click(); await expect(w).toHaveAttribute('data-ep', '1'); });
  const hundred = await ms(async () => { await t(w, 'ql-run100').click(); await expect(w).toHaveAttribute('data-ep', '101'); });
  console.log('P9.4 timing at 4x throttle: step', step, 'ms, episode', ep, 'ms, +100 episodes', hundred, 'ms (includes Playwright overhead)');
  // time the work itself in the page: the click handler plus the next frame
  const worst = await page.evaluate(async () => {
    const root = document.querySelector('[data-testid="ql-root"]') as HTMLElement;
    const btn = (id: string) => root.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
    const out: Record<string, number> = {};
    for (const id of ['ql-step', 'ql-episode', 'ql-run100']) {
      let worstMs = 0;
      for (let i = 0; i < 5; i++) {
        const t0 = performance.now();
        btn(id).click();
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        worstMs = Math.max(worstMs, performance.now() - t0);
      }
      out[id] = worstMs;
    }
    // one Turbo tick: 50 episodes
    btn('ql-speed-turbo').click();
    return out;
  });
  console.log('P9.4 in-page update time (click to second frame) at 4x throttle:', JSON.stringify(worst));
  for (const v of Object.values(worst)) expect(v).toBeLessThan(PHONE_MS);
  await t(w, 'ql-play').click();
  await page.waitForTimeout(1500);
  const gaps = await page.evaluate(async () => {
    const g: number[] = [];
    let last = performance.now();
    await new Promise<void>((res) => { const f = () => { const n = performance.now(); g.push(n - last); last = n; if (g.length < 40) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    return Math.max(...g.slice(1));
  });
  console.log('P9.4 longest frame gap during Turbo play at 4x throttle:', Math.round(gaps), 'ms');
  expect(gaps).toBeLessThan(PHONE_MS);
  await t(w, 'ql-play').click();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});

test('P9.4: the Python cells give the outputs shown on the page', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide and NumPy from a CDN; set NETWORK_TESTS=1 to run.');
  test.setTimeout(300_000);
  await page.goto(URL);
  const runners = page.locator('[data-testid="rl-runner"]');
  await expect(runners).toHaveCount(3);
  for (let i = 0; i < 3; i++) {
    const r = runners.nth(i);
    await ready(r);
    const expected = ((await r.locator('.expected-out').textContent()) ?? '').trim();
    const t0 = Date.now();
    await r.getByRole('button', { name: /Run/ }).click();
    await expect(r.locator('.runner-out')).toContainText(expected.split('\n')[0], { timeout: 180_000 });
    await expect(r.getByRole('button', { name: /Run/ })).toBeEnabled({ timeout: 180_000 });
    const got = ((await r.locator('.runner-out').textContent()) ?? '').trim();
    console.log(`P9.4 cell ${i + 1} ran in ${Date.now() - t0} ms`);
    expect(got).toBe(expected);
  }
});

test('P9.4: the lesson text promises are on the page', async ({ page }) => {
  await page.goto(URL);
  const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  for (const s of ['Sarsa', 'off-policy', 'terminated', 'deadly triad', 'Watkins and Dayan', 'Example 6.6']) expect(text).toContain(s);
  await expect(page.locator('details', { hasText: 'Maximisation bias and Double Q-learning' })).toHaveCount(1);
  await expect(page.locator('details', { hasText: 'Expected Sarsa and n-step targets' })).toHaveCount(1);
});
