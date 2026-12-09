import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import {
  N_STATES, ACTION_NAMES, START, GOAL, PIT, WALL, stateOf, dynamics, step, move, discountedReturn, plainReturn, mulberry32,
  randomPolicy, shortestPathPolicy, runEpisode, newEpisode, takeAction, SPEC, MAX_STEPS,
} from '../src/widgets/rl/gridworld';
import { PHONE_MS } from './phone-budget';

const URL = '/rl/the-rl-setup/';
const REF = JSON.parse(readFileSync('tests/data/P9.1-reference.json', 'utf8'));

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
async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="gp-root"]');
  await ready(w);
  return w;
}

// ---- engine against the NumPy reference (tests/data/P9.1-reference.json, made by dynamic programming in NumPy) ----

const k = (slip: number) => (slip === 0 ? '0.0' : String(slip));

test('P9.1: the spec is the one in the lesson', () => {
  expect(SPEC).toMatchObject({ rows: 4, cols: 4, start: [3, 0], goal: [0, 3], pit: [1, 3], gamma: 0.9, maxSteps: 100 });
  expect(START).toBe(12); expect(GOAL).toBe(3); expect(PIT).toBe(7); expect(WALL).toBe(5);
  expect(MAX_STEPS).toBe(100);
});

test('P9.1: dynamics equal the NumPy transition tables for every state and action, with and without slip', () => {
  for (const slip of [0, 0.2]) {
    const P: number[][][] = REF[`P_slip_${k(slip)}`];
    for (let s = 0; s < N_STATES; s++) for (let a = 0; a < 4; a++) {
      const got = new Array(N_STATES).fill(0);
      for (const o of dynamics(s, a, { slip, stepReward: 0 })) got[o.next] += o.prob;
      for (let s2 = 0; s2 < N_STATES; s2++) expect(got[s2]).toBeCloseTo(P[s][a][s2], 9);
      const total = got.reduce((x, y) => x + y, 0);
      expect(total).toBeCloseTo(s === GOAL || s === PIT || s === WALL ? 0 : 1, 9);
    }
  }
});

test('P9.1: step follows the one-draw slip rule and rewards on entering a cell', () => {
  const cfg = { slip: 0.2, stepReward: 0 };
  // up from (2,0): u in [0,0.1) -> right (2,1); [0.1,0.2) -> left, blocked, stays (2,0); otherwise up (1,0)
  const s = stateOf(2, 0);
  expect(step(s, 0, cfg, 0.05).next).toBe(stateOf(2, 1));
  expect(step(s, 0, cfg, 0.15).next).toBe(stateOf(2, 0));
  expect(step(s, 0, cfg, 0.5).next).toBe(stateOf(1, 0));
  expect(step(s, 0, { slip: 0, stepReward: 0 }, 0.05).next).toBe(stateOf(1, 0));
  // rewards
  expect(step(stateOf(0, 2), 1, { slip: 0, stepReward: 0 }, 0.9)).toMatchObject({ next: GOAL, reward: 1, done: true });
  expect(step(stateOf(1, 2), 1, { slip: 0, stepReward: 0 }, 0.9)).toMatchObject({ next: PIT, reward: -1, done: true });
  expect(step(stateOf(1, 0), 1, { slip: 0, stepReward: -0.04 }, 0.9)).toMatchObject({ next: stateOf(1, 0), reward: -0.04, done: false });
  expect(move(START, 3)).toBe(START); // edge
  expect(move(stateOf(1, 0), 1)).toBe(stateOf(1, 0)); // wall
  expect(ACTION_NAMES[0]).toBe('up');
});

test('P9.1: returns, the recursion G_t = R + gamma G_next, and the 6-step trip', () => {
  expect(discountedReturn([0, 0, 0, 1], 0.9)).toBeCloseTo(0.729, 12);
  expect(discountedReturn([2, 0, 0, 8], 0.5)).toBeCloseTo(3, 12);
  expect(discountedReturn([0, 0, 0, 0, 0, 1], 0.9)).toBeCloseTo(0.59049, 12);
  const ep = newEpisode();
  const cfg = { slip: 0, stepReward: 0 };
  const rng = mulberry32(1);
  for (const a of [0, 0, 0, 1, 1, 1]) takeAction(ep, a, cfg, rng);
  expect(ep.status).toBe('goal');
  expect(plainReturn(ep.rewards)).toBe(1);
  expect(discountedReturn(ep.rewards, 0.9)).toBeCloseTo(0.59049, 12);
  expect(ep.states.map((s) => [Math.floor(s / 4), s % 4])).toEqual([[3, 0], [2, 0], [1, 0], [0, 0], [0, 1], [0, 2], [0, 3]]);
});

function average(policy: typeof randomPolicy, cfg: { slip: number; stepReward: number }, n: number, gamma: number) {
  const env = mulberry32(11), pol = mulberry32(12);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const ep = runEpisode(policy, cfg, env, pol);
    sum += gamma === 1 ? plainReturn(ep.rewards) : discountedReturn(ep.rewards, gamma);
  }
  return sum / n;
}

test('P9.1: simulated average returns match the exact values computed with NumPy', () => {
  for (const slip of [0, 0.2]) {
    const cfg = { slip, stepReward: 0 };
    expect(Math.abs(average(randomPolicy, cfg, 20000, 1) - REF[`exactRandomUndisc_${k(slip)}_0.0`])).toBeLessThan(0.03);
    expect(Math.abs(average(shortestPathPolicy, cfg, 20000, 0.9) - REF[`exactPlanDisc_${k(slip)}_0.0`])).toBeLessThan(0.01);
    expect(Math.abs(average(shortestPathPolicy, cfg, 20000, 1) - REF[`exactPlanUndisc_${k(slip)}_0.0`])).toBeLessThan(0.01);
  }
  const cost = { slip: 0, stepReward: -0.04 };
  expect(average(shortestPathPolicy, cost, 10, 1)).toBeCloseTo(REF['exactPlanUndisc_0.0_-0.04'], 10);
  expect(Math.abs(average(randomPolicy, cost, 20000, 1) - REF['exactRandomUndisc_0.0_-0.04'])).toBeLessThan(0.15);
});

test('P9.1: the same seeds give the same episodes', () => {
  const run = () => runEpisode(randomPolicy, { slip: 0.2, stepReward: 0 }, mulberry32(1), mulberry32(2));
  expect(run()).toEqual(run());
});

// ---- widget ----

test('P9.1: the widget plays the 6-step trip and reports G0 and the discounted G0', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  for (const a of ['up', 'up', 'up', 'right', 'right', 'right']) await t(w, `gp-${a}`).click();
  await expect(w).toHaveAttribute('data-status', 'goal');
  await expect(t(w, 'gp-g0')).toHaveText('1');
  await expect(t(w, 'gp-g0d')).toHaveText('0.5905');
  await expect(w.locator('[data-testid="gp-row"]')).toHaveCount(6);
  await expect(t(w, 'gp-new')).toBeFocused();
  await expect(t(w, 'gp-up')).toBeDisabled();
  await expect(t(w, 'gp-stats')).toContainText('Episodes');
  await expect(w).toHaveAttribute('data-n-you', '1');
  await t(w, 'gp-new').click();
  await expect(w).toHaveAttribute('data-t', '0');
  await expect(w).toHaveAttribute('data-state', String(START));
  expect(errors).toEqual([]);
});

test('P9.1: a wall and an edge leave the agent in place; the pit ends the episode with -1', async ({ page }) => {
  const w = await open(page);
  await t(w, 'gp-left').click();
  await expect(w).toHaveAttribute('data-state', '12');
  await t(w, 'gp-up').click(); await t(w, 'gp-up').click();
  await t(w, 'gp-right').click(); // (1,0) -> wall at (1,1)
  await expect(w).toHaveAttribute('data-state', String(stateOf(1, 0)));
  await t(w, 'gp-down').click();
  for (const a of ['right', 'right', 'right', 'up']) await t(w, `gp-${a}`).click();
  await expect(w).toHaveAttribute('data-status', 'pit');
  await expect(t(w, 'gp-g0')).toHaveText('−1');
});

test('P9.1: arrow keys play when focus is inside the widget', async ({ page }) => {
  const w = await open(page);
  await t(w, 'gp-up').focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-state', String(stateOf(2, 1)));
  await expect(w).toHaveAttribute('data-t', '2');
});

test('P9.1: random policy mode: Step, 100 episodes, determinism after Reset all', async ({ page }) => {
  const w = await open(page);
  await t(w, 'gp-mode-random').click();
  await t(w, 'gp-step').click();
  await expect(w).toHaveAttribute('data-t', '1');
  await t(w, 'gp-reset').click();
  await t(w, 'gp-run100').click();
  await expect(w).toHaveAttribute('data-n-random', '100');
  const a = await w.getAttribute('data-sum-random');
  await t(w, 'gp-reset').click();
  await t(w, 'gp-run100').click();
  expect(await w.getAttribute('data-sum-random')).toBe(a);
  // the widget agrees with the engine for the same seeds and 100 episodes
  const env = mulberry32(1), pol = mulberry32(2);
  let sum = 0;
  for (let i = 0; i < 100; i++) sum += plainReturn(runEpisode(randomPolicy, { slip: 0, stepReward: 0 }, env, pol).rewards);
  expect(Number(a)).toBeCloseTo(sum, 9);
  // the 'You' column is separate
  await expect(w).toHaveAttribute('data-n-you', '0');
});

test('P9.1: slip and step reward switches change the world and clear the statistics', async ({ page }) => {
  const w = await open(page);
  await t(w, 'gp-mode-random').click();
  await t(w, 'gp-run100').click();
  await expect(w).toHaveAttribute('data-n-random', '100');
  await t(w, 'gp-slip').click();
  await expect(w).toHaveAttribute('data-n-random', '0');
  await expect(t(w, 'gp-slip')).toHaveAttribute('aria-pressed', 'true');
  await t(w, 'gp-mode-you').click();
  await t(w, 'gp-cost').click();
  for (const a of ['up', 'up', 'up', 'right', 'right', 'right']) {
    // with slip on the path can differ; just play until the episode ends or six presses
    if ((await w.getAttribute('data-status')) !== 'running') break;
    await t(w, `gp-${a}`).click();
  }
  const rows = await w.locator('[data-testid="gp-row"]').count();
  expect(rows).toBeGreaterThan(0);
});

test('P9.1: step reward changes the return: 6-step trip gives 0.8', async ({ page }) => {
  const w = await open(page);
  await t(w, 'gp-cost').click();
  for (const a of ['up', 'up', 'up', 'right', 'right', 'right']) await t(w, `gp-${a}`).click();
  await expect(t(w, 'gp-g0')).toHaveText('0.8');
});

test('P9.1: dynamics view lists outcomes that add up to 100%', async ({ page }) => {
  const w = await open(page);
  await t(w, 'gp-slip').click();
  await t(w, 'gp-dyn').click();
  await t(w, `gp-cell-${stateOf(3, 0)}`).click();
  await t(w, 'gp-dynact-2').click(); // down
  const list = t(w, 'gp-dyn-list');
  await expect(list).toContainText('90%');
  await expect(list).toContainText('10%');
  await expect(t(w, 'gp-dyn-total')).toHaveText('100%');
  await expect(t(w, `gp-cell-${stateOf(3, 1)}`)).toHaveAttribute('data-pct', '0.1');
  await t(w, `gp-cell-${stateOf(0, 2)}`).click();
  await t(w, 'gp-dynact-1').click(); // right
  await expect(list).toContainText('80%');
  await expect(t(w, `gp-cell-${GOAL}`)).toHaveAttribute('data-pct', '0.8');
  // keyboard: arrows move the selection when a cell has focus
  await t(w, `gp-cell-${stateOf(0, 2)}`).focus();
  await page.keyboard.press('ArrowDown');
  await expect(t(w, `gp-cell-${stateOf(1, 2)}`)).toHaveAttribute('aria-pressed', 'true');
  await expect(w).toHaveAttribute('data-t', '0'); // the agent did not move
  await t(w, `gp-cell-${GOAL}`).click();
  await expect(t(w, 'gp-dyn-text')).toContainText('terminal');
  await t(w, `gp-cell-${WALL}`).click();
  await expect(t(w, 'gp-dyn-text')).toContainText('wall');
});

test('P9.1: Lite Mode turns autoplay off; Step still works', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const w = await open(page);
  await t(w, 'gp-mode-random').click();
  await expect(t(w, 'gp-play')).toBeDisabled();
  await t(w, 'gp-step').click();
  await expect(w).toHaveAttribute('data-t', '1');
});

test('P9.1: Play runs by itself and Pause stops it', async ({ page }) => {
  const w = await open(page);
  await t(w, 'gp-mode-random').click();
  await t(w, 'gp-play').click();
  await expect.poll(async () => Number(await w.getAttribute('data-t'))).toBeGreaterThan(1);
  await t(w, 'gp-play').click();
  const a = await w.getAttribute('data-t');
  await page.waitForTimeout(800);
  expect(await w.getAttribute('data-t')).toBe(a);
});

test('P9.1: board labels do not overlap and nothing is wider than the screen', async ({ page }) => {
  const w = await open(page);
  await t(w, 'gp-slip').click();
  await t(w, 'gp-dyn').click();
  await t(w, `gp-cell-${stateOf(2, 2)}`).click();
  const boxes = await w.locator('.cell').evaluateAll((cells) => cells.map((c) => {
    const r = (sel: string) => { const e = c.querySelector(sel) as HTMLElement; const b = e.getBoundingClientRect(); return { t: b.top, b: b.bottom, l: b.left, r: b.right, h: b.height, txt: e.textContent }; };
    return { tag: r('.tag'), mid: r('.mid'), pct: r('.pct'), cell: c.getBoundingClientRect().toJSON() };
  }));
  for (const c of boxes) {
    // tag above mid above pct, and each inside the cell
    expect(c.tag.b).toBeLessThanOrEqual(c.mid.t + 0.5);
    expect(c.mid.b).toBeLessThanOrEqual(c.pct.t + 0.5);
    expect(c.tag.l).toBeGreaterThanOrEqual(c.cell.left - 0.5);
    expect(c.tag.r).toBeLessThanOrEqual(c.cell.right + 0.5);
  }
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
  const root = await w.boundingBox();
  const vw = page.viewportSize()!.width;
  expect(root!.x + root!.width).toBeLessThanOrEqual(vw + 0.5);
});

test('P9.1: the trajectory table scrolls inside its own box', async ({ page }) => {
  const w = await open(page);
  await t(w, 'gp-mode-random').click();
  await t(w, 'gp-step').click();
  for (let i = 0; i < 15; i++) await t(w, 'gp-step').click();
  const info = await w.locator('.tbl-wrap').evaluate((e) => ({ sh: e.scrollHeight, ch: e.clientHeight, sw: e.scrollWidth, cw: e.clientWidth }));
  if (info.sh > info.ch + 1) expect(info.ch).toBeLessThan(200);
  expect(info.sw).toBeLessThanOrEqual(info.cw + 1);
});

test('P9.1: a step updates in under 300 ms with the CPU slowed 4 times', async ({ page }) => {
  const w = await open(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await t(w, 'gp-mode-random').click();
  const ms = await page.evaluate(async () => {
    const btn = document.querySelector('[data-testid="gp-step"]') as HTMLButtonElement;
    const root = document.querySelector('[data-testid="gp-root"]') as HTMLElement;
    const worst: number[] = [];
    for (let i = 0; i < 5; i++) {
      const before = root.dataset.t;
      const t0 = performance.now();
      btn.click();
      while (root.dataset.t === before && performance.now() - t0 < 2000) await new Promise((r) => setTimeout(r, 0));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      worst.push(performance.now() - t0);
    }
    return Math.max(...worst);
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  expect(ms).toBeLessThan(PHONE_MS);
});

test('P9.1: the loop diagram and the code cells are on the page', async ({ page }) => {
  await page.goto(URL);
  await expect(page.locator('svg.loop')).toHaveCount(1);
  await expect(page.locator('[data-testid="rl-runner"]')).toHaveCount(4);
});
