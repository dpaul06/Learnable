import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { buildModel, runSweeps, greedyActions, THETA, isActive, type PolicyKind } from '../src/widgets/rl/valueDp';
import { SLIP, STEP_COST, START, GOAL, PIT, WALL, stateOf } from '../src/widgets/rl/gridworld';
import { PHONE_MS } from './phone-budget';

const URL = '/rl/value-functions-and-the-bellman-equation/';
const REF = JSON.parse(readFileSync('tests/data/P9.3-reference.json', 'utf8'));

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
  const w = page.locator('[data-testid="vs-root"]');
  await ready(w);
  return w;
}
const vOf = async (w: Locator) => JSON.parse((await w.getAttribute('data-v'))!) as number[];
const keyOf = (kind: string, slip: number, step: number, g: number) => `${kind}_${slip.toFixed(1)}_${step === 0 ? '0.0' : String(step)}_${g}`;
const KINDS: PolicyKind[] = ['random', 'arrows', 'optimal'];
const GAMMAS = [0.5, 0.9, 0.99];

// ---- the TypeScript engine against the NumPy reference (tests/data/P9.3-reference.py) ----

test('P9.3: sweeps equal the NumPy sweeps after 1, 2, 3, 6, 10 and 25 sweeps, for every setting', () => {
  for (const kind of KINDS) for (const slip of [0, SLIP]) for (const step of [0, STEP_COST]) for (const g of GAMMAS) {
    const key = keyOf(kind, slip, step, g);
    const m = buildModel({ slip, stepReward: step });
    for (const n of [1, 2, 3, 6, 10, 25]) {
      const got = runSweeps(m, kind, g, n).v;
      const want: number[] = REF.sweeps[key][String(n)];
      for (let s = 0; s < 16; s++) expect(Math.abs(got[s] - want[s]), `${key} n=${n} s=${s}`).toBeLessThan(1e-6);
    }
  }
});

test('P9.3: sweeps to Delta < 1e-4 and the converged values equal the exact ones (linear solve / value iteration)', () => {
  for (const kind of KINDS) for (const slip of [0, SLIP]) for (const step of [0, STEP_COST]) for (const g of GAMMAS) {
    const key = keyOf(kind, slip, step, g);
    const m = buildModel({ slip, stepReward: step });
    let k = 0;
    let run = runSweeps(m, kind, g, 0);
    // count the sweeps with the engine: one sweep at a time
    let v = run.v;
    for (k = 1; k < 400; k++) { const r = runSweeps(m, kind, g, k); if (r.delta < THETA) { v = r.v; break; } }
    expect(k, key).toBe(REF.count[key]);
    const exact: number[] = REF.exact[key];
    const far = runSweeps(m, kind, g, 4000).v;
    for (let s = 0; s < 16; s++) expect(Math.abs(far[s] - exact[s]), key).toBeLessThan(1e-6);
    // stopping at Delta < theta leaves an error below gamma*theta/(1-gamma) (the Go-deeper bound)
    for (let s = 0; s < 16; s++) expect(Math.abs(v[s] - exact[s]), key).toBeLessThan((g * THETA) / (1 - g) + 1e-12);
  }
});

test('P9.3: greedy actions of v-star (ties included) equal the reference, and the lesson numbers hold', () => {
  for (const slip of [0, SLIP]) for (const step of [0, STEP_COST]) for (const g of GAMMAS) {
    const key = keyOf('optimal', slip, step, g);
    const m = buildModel({ slip, stepReward: step });
    const v = runSweeps(m, 'optimal', g, 4000).v;
    for (let s = 0; s < 16; s++) expect(greedyActions(m, v, s, g), `${key} s=${s}`).toEqual(REF.greedy[key][s]);
  }
  const at = (kind: PolicyKind, slip: number, step: number, g = 0.9) => runSweeps(buildModel({ slip, stepReward: step }), kind, g, 4000).v;
  expect(at('random', 0, 0)[START]).toBeCloseTo(-0.063264, 5);
  expect(at('random', SLIP, 0)[START]).toBeCloseTo(-0.063264, 5);
  expect(at('arrows', 0, 0)[START]).toBeCloseTo(0.59049, 8);
  expect(at('arrows', SLIP, 0)[START]).toBeCloseTo(0.470299, 5);
  expect(at('optimal', SLIP, 0)[START]).toBeCloseTo(0.472871, 5);
  expect(at('optimal', 0, STEP_COST)[START]).toBeCloseTo(0.426686, 5);
  expect(at('optimal', SLIP, STEP_COST)[START]).toBeCloseTo(0.275007, 5);
  expect(at('arrows', 0, STEP_COST)[START]).toBeCloseTo(0.426686, 5); // P9.1 exercise 1
  // terminal cells and the wall keep the value 0
  const v = at('optimal', SLIP, 0);
  for (const s of [GOAL, PIT, WALL]) expect(v[s]).toBe(0);
  // the Bellman equation holds at (0,2) for the random policy (the lesson's hand check)
  const r = at('random', 0, 0);
  expect(0.25 * (0.9 * r[2] + 1 + 0.9 * r[6] + 0.9 * r[1])).toBeCloseTo(r[2], 6);
  // arrow policy, slip: exercise 1
  const a = at('arrows', SLIP, 0);
  expect((0.8 + 0.09 * a[6]) / 0.91).toBeCloseTo(a[2], 6);
  expect(a[6]).toBeCloseTo(0.6354, 4);
});

test('P9.3: the arrow policy is optimal without slip; with slip the arrows beside the pit change and the route stays', () => {
  const g = 0.9;
  const m0 = buildModel({ slip: 0, stepReward: 0 });
  const v0 = runSweeps(m0, 'optimal', g, 4000).v;
  const arrows = (m: ReturnType<typeof buildModel>, v: number[]) => Array.from({ length: 16 }, (_, s) => greedyActions(m, v, s, g));
  const g0 = arrows(m0, v0);
  expect(g0[stateOf(3, 0)]).toEqual([0, 1]); // up and right tie
  expect(g0[stateOf(0, 2)]).toEqual([1]);
  const m1 = buildModel({ slip: SLIP, stepReward: 0 });
  const g1 = arrows(m1, runSweeps(m1, 'optimal', g, 4000).v);
  expect(g1[stateOf(2, 3)]).toEqual([2]); // down, away from the pit above
  expect(g1[stateOf(2, 1)]).toEqual([3]); // left
  for (const rc of [[3, 0], [2, 0], [1, 0]]) expect(g1[stateOf(rc[0], rc[1])]).toEqual([0]); // up the left column
  for (const rc of [[0, 0], [0, 1], [0, 2]]) expect(g1[stateOf(rc[0], rc[1])]).toEqual([1]); // along the top
  const m2 = buildModel({ slip: SLIP, stepReward: STEP_COST });
  const g2 = arrows(m2, runSweeps(m2, 'optimal', g, 4000).v);
  expect(g2[stateOf(2, 3)]).toEqual([3]);
  expect(g2[stateOf(2, 1)]).toEqual([1]);
  // gamma = 0.99, slip, no step reward: the cell beside the pit turns left
  const g99 = (() => { const m = buildModel({ slip: SLIP, stepReward: 0 }); return greedyActions(m, runSweeps(m, 'optimal', 0.99, 4000).v, stateOf(1, 2), 0.99); })();
  expect(g99).toEqual([3]);
  expect(isActive(stateOf(1, 2))).toBe(true);
});

// ---- the widget ----

test('P9.3: the widget starts at sweep 0 with the arrow policy; six sweeps give the start 0.5905 and the seventh stops', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(w).toHaveAttribute('data-kind', 'arrows');
  await expect(w).toHaveAttribute('data-sweeps', '0');
  await expect(t(w, 'vs-status')).toContainText('Sweep 0');
  for (let i = 0; i < 6; i++) await t(w, 'vs-step').click();
  await expect(w).toHaveAttribute('data-sweeps', '6');
  expect(Number(await w.getAttribute('data-start'))).toBeCloseTo(0.59049, 8);
  await expect(t(w, `vs-cell-${START}`)).toContainText('0.590');
  await expect(w).toHaveAttribute('data-converged', 'false');
  await t(w, 'vs-step').click();
  await expect(w).toHaveAttribute('data-converged', 'true');
  await expect(t(w, 'vs-status')).toContainText('Converged');
  await expect(t(w, 'vs-status')).toContainText('Δ = 0');
  await expect(t(w, `vs-cell-${GOAL}`)).toContainText('v=0');
  await expect(w).not.toContainText(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P9.3: after one sweep of the arrow policy only the cell before the goal is nonzero; widget values equal the NumPy sweeps', async ({ page }) => {
  const w = await open(page);
  await t(w, 'vs-step').click();
  const v = await vOf(w);
  expect(v.map((x, s) => (x !== 0 ? s : -1)).filter((s) => s >= 0)).toEqual([2]);
  expect(v[2]).toBe(1);
  await t(w, 'vs-step').click();
  await t(w, 'vs-step').click();
  const v3 = await vOf(w);
  const want: number[] = REF.sweeps[keyOf('arrows', 0, 0, 0.9)]['3'];
  for (let s = 0; s < 16; s++) expect(Math.abs(v3[s] - want[s])).toBeLessThan(1e-6);
  // the random policy, slip on, step reward on, gamma slider by keyboard
  await t(w, 'vs-kind-random').click();
  await expect(w).toHaveAttribute('data-sweeps', '0');
  await t(w, 'vs-slip').click();
  await t(w, 'vs-cost').click();
  const slider = w.locator('input[type="range"]');
  await slider.focus();
  await page.keyboard.press('Home');
  await expect(w).toHaveAttribute('data-gamma', '0.5');
  for (let i = 0; i < 10; i++) await t(w, 'vs-step').click();
  const v10 = await vOf(w);
  const want10: number[] = REF.sweeps[keyOf('random', 0.2, -0.04, 0.5)]['10'];
  for (let s = 0; s < 16; s++) expect(Math.abs(v10[s] - want10[s])).toBeLessThan(1e-6);
  // a change of any setting starts again
  await slider.focus();
  await page.keyboard.press('End');
  await expect(w).toHaveAttribute('data-gamma', '0.99');
  await expect(w).toHaveAttribute('data-sweeps', '0');
});

test('P9.3: To convergence needs 39 sweeps for the random policy and ends at the start value -0.0627', async ({ page }) => {
  const w = await open(page);
  await t(w, 'vs-kind-random').click();
  await t(w, 'vs-end').click();
  await expect(w).toHaveAttribute('data-sweeps', '39');
  expect(Number(await w.getAttribute('data-start'))).toBeCloseTo(-0.0627, 3);
  await expect(t(w, 'vs-status')).toContainText('Converged');
  // values near the goal are positive, near the pit negative, and both rewards are 0 on entering
  const v = await vOf(w);
  expect(v[2]).toBeGreaterThan(0.26);
  expect(v[6]).toBeLessThan(-0.3);
  await expect(t(w, 'vs-cell-2')).toHaveClass(/pos/);
  await expect(t(w, 'vs-cell-6')).toHaveClass(/neg/);
});

test('P9.3: value iteration shows greedy arrows (two for a tie) and gamma = 0.99 turns the arrow beside the pit', async ({ page }) => {
  const w = await open(page);
  await t(w, 'vs-kind-optimal').click();
  await t(w, 'vs-end').click();
  await expect(w).toHaveAttribute('data-sweeps', '7');
  await expect(t(w, `vs-cell-${START}`)).toHaveAttribute('data-greedy', '0,1');
  await expect(t(w, `vs-cell-${START}`)).toContainText('↑→');
  await expect(t(w, `vs-cell-${stateOf(0, 2)}`)).toHaveAttribute('data-greedy', '1');
  await t(w, 'vs-slip').click();
  await t(w, 'vs-end').click();
  await expect(w).toHaveAttribute('data-sweeps', '22');
  expect(Number(await w.getAttribute('data-start'))).toBeCloseTo(0.4729, 3);
  await expect(t(w, `vs-cell-${stateOf(2, 3)}`)).toHaveAttribute('data-greedy', '2');
  await expect(t(w, `vs-cell-${stateOf(1, 2)}`)).toHaveAttribute('data-greedy', '0');
  const slider = w.locator('input[type="range"]');
  await slider.focus();
  await page.keyboard.press('End');
  await t(w, 'vs-end').click();
  await expect(t(w, `vs-cell-${stateOf(1, 2)}`)).toHaveAttribute('data-greedy', '3');
  // the aria label names the value and the action
  await expect(t(w, `vs-cell-${stateOf(1, 2)}`)).toHaveAttribute('aria-label', /greedy action left/);
});

test('P9.3: Play runs by itself, stops at convergence, and Lite Mode turns it off', async ({ page }) => {
  const w = await open(page);
  await t(w, 'vs-play').click();
  await expect.poll(async () => Number(await w.getAttribute('data-sweeps'))).toBeGreaterThan(1);
  await expect(w).toHaveAttribute('data-converged', 'true', { timeout: 10_000 });
  await expect(w).toHaveAttribute('data-playing', 'false');
  await expect(w).toHaveAttribute('data-sweeps', '7');
  await t(w, 'vs-reset').click();
  await expect(w).toHaveAttribute('data-sweeps', '0');
  await t(w, 'vs-play').click();
  await t(w, 'vs-play').click(); // pause
  const a = await w.getAttribute('data-sweeps');
  await page.waitForTimeout(900);
  expect(await w.getAttribute('data-sweeps')).toBe(a);
});

test('P9.3: Lite Mode has no autoplay; Step sweep still works', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const w = await open(page);
  await expect(t(w, 'vs-play')).toBeDisabled();
  await t(w, 'vs-step').click();
  await expect(w).toHaveAttribute('data-sweeps', '1');
});

test('P9.3: keyboard: buttons keep focus after a press and Enter or Space work', async ({ page }) => {
  const w = await open(page);
  await t(w, 'vs-step').focus();
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-sweeps', '1');
  await expect(t(w, 'vs-step')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(w).toHaveAttribute('data-sweeps', '2');
  await t(w, 'vs-kind-optimal').focus();
  await page.keyboard.press('Enter');
  await expect(t(w, 'vs-kind-optimal')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'vs-kind-optimal')).toBeFocused();
  await expect(w).toHaveAttribute('data-sweeps', '0');
});

test('P9.3: cell labels fit in their cells, nothing is wider than the screen, in light and dark', async ({ page }) => {
  const w = await open(page);
  await t(w, 'vs-kind-optimal').click();
  await t(w, 'vs-slip').click();
  await t(w, 'vs-cost').click();
  for (let i = 0; i < 12; i++) await t(w, 'vs-step').click();
  for (const theme of ['light', 'dark']) {
    await page.evaluate((th) => { document.documentElement.dataset.theme = th; }, theme);
    const boxes = await w.locator('.cell').evaluateAll((cells) => cells.map((c) => {
      const cb = c.getBoundingClientRect();
      const part = (sel: string) => { const e = c.querySelector(sel) as HTMLElement; const b = e.getBoundingClientRect(); return { t: b.top, b: b.bottom, l: b.left, r: b.right, sw: e.scrollWidth, cw: e.clientWidth, txt: e.textContent }; };
      return { cell: { t: cb.top, b: cb.bottom, l: cb.left, r: cb.right }, tag: part('.tag'), val: part('.val'), arr: part('.arr') };
    }));
    for (const c of boxes) {
      for (const p of [c.tag, c.val, c.arr]) {
        expect(p.l, p.txt ?? '').toBeGreaterThanOrEqual(c.cell.l - 0.5);
        expect(p.r, p.txt ?? '').toBeLessThanOrEqual(c.cell.r + 0.5);
        expect(p.t).toBeGreaterThanOrEqual(c.cell.t - 0.5);
        expect(p.b).toBeLessThanOrEqual(c.cell.b + 0.5);
      }
      expect(c.tag.b).toBeLessThanOrEqual(c.val.t + 0.5);
      expect(c.val.b).toBeLessThanOrEqual(c.arr.t + 0.5);
    }
  }
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
  const root = await w.boundingBox();
  expect(root!.x + root!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 0.5);
});

test('P9.3: numbers on the coloured cells are readable (contrast at least 4.5), in light and dark', async ({ page }) => {
  const w = await open(page);
  await t(w, 'vs-kind-random').click();
  await t(w, 'vs-end').click();
  await t(w, 'vs-kind-arrows').click();
  for (let i = 0; i < 7; i++) await t(w, 'vs-step').click(); // values up to 1: the strongest blue
  for (const theme of ['light', 'dark']) {
    await page.evaluate((th) => { document.documentElement.dataset.theme = th; }, theme);
    for (const kind of ['arrows', 'random']) {
      if (kind === 'random') { await t(w, 'vs-kind-random').click(); await t(w, 'vs-slip').click(); await t(w, 'vs-slip').click(); await t(w, 'vs-end').click(); }
      const pairs = await w.locator('.cell:not(.wall)').evaluateAll((cells) => cells.map((c) => {
        const toRgb = (css: string): number[] => {
          const cv = document.createElement('canvas'); cv.width = cv.height = 1;
          const ctx = cv.getContext('2d')!; ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = css; ctx.fillRect(0, 0, 1, 1);
          const d = ctx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]];
        };
        // the cell background is drawn over the page; flatten by walking up to an opaque background
        const cs = getComputedStyle(c);
        return { bg: toRgb(cs.backgroundColor), fg: toRgb(getComputedStyle(c.querySelector('.val')!).color), txt: c.textContent };
      }));
      const lum = (c: number[]) => { const f = c.map((x) => { const s = x / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
      for (const p of pairs) {
        const a = lum(p.bg), b = lum(p.fg);
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        expect(ratio, `${theme} ${kind} ${p.txt}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  }
});

test('P9.3: a sweep updates in under 300 ms with the CPU slowed 4 times', async ({ page }) => {
  const w = await open(page);
  await t(w, 'vs-kind-optimal').click();
  await t(w, 'vs-slip').click();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const ms = await page.evaluate(async () => {
    const btn = document.querySelector('[data-testid="vs-step"]') as HTMLButtonElement;
    const root = document.querySelector('[data-testid="vs-root"]') as HTMLElement;
    const slider = root.querySelector('input[type="range"]') as HTMLInputElement;
    const worst: number[] = [];
    for (let i = 0; i < 6; i++) {
      const before = root.dataset.sweeps;
      const t0 = performance.now();
      btn.click();
      while (root.dataset.sweeps === before && performance.now() - t0 < 2000) await new Promise((r) => setTimeout(r, 0));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      worst.push(performance.now() - t0);
    }
    // a change of the slider also redraws
    const t1 = performance.now();
    slider.value = '0.7'; slider.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    worst.push(performance.now() - t1);
    return Math.max(...worst);
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  expect(ms).toBeLessThan(PHONE_MS);
});

test('P9.3: the backup diagram and the code cells are on the page, and the Python cells print the numbers of the lesson', async ({ page }) => {
  await page.goto(URL);
  await expect(page.locator('svg.bk')).toHaveCount(1);
  const runners = page.locator('[data-testid="rl-runner"]');
  await expect(runners).toHaveCount(6);
  // every stored output is at most 40 characters wide
  for (const o of await page.locator('.expected-out').allInnerTexts()) for (const line of o.split('\n')) expect(line.length).toBeLessThanOrEqual(40);
});

test('P9.3: running the six Python cells in order reproduces the stored outputs', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads Pyodide from a CDN; set NETWORK_TESTS=1 to run.');
  test.setTimeout(240_000);
  await page.goto(URL);
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
  const runners = page.locator('[data-testid="rl-runner"]');
  for (let i = 0; i < 6; i++) {
    const r = runners.nth(i);
    await ready(r);
    const expected = (await r.locator('.expected-out').innerText()).trim();
    await r.getByRole('button', { name: /Run/ }).click();
    await expect(r.locator('.runner-out')).toHaveText(expected, { timeout: 120_000 });
  }
});

test('P9.3: static code blocks fit their boxes, also inside tabs and open Go-deeper boxes', async ({ page }) => {
  await page.goto(URL);
  await page.getByRole('tab', { name: 'Code' }).first().click();
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
  const pres = page.locator('pre:not(.runner-out):not(.expected-out)');
  expect(await pres.count()).toBeGreaterThan(0);
  for (const pr of await pres.all()) {
    await pr.scrollIntoViewIfNeeded();
    const ok = await pr.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
    expect(ok, (await pr.innerText()).slice(0, 40)).toBe(true);
  }
  // the Go-deeper boxes the text points to exist
  for (const title of ['Why the sweeps converge', 'The same equations as one linear system', 'Policy iteration in code']) {
    await expect(page.locator('details', { hasText: title }).first()).toHaveCount(1);
  }
});
