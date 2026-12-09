import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { ImitationRun, expertPolicy, evaluate, compare, compareInSteps, emptyCounts, A, hasData } from '../src/widgets/rl/imitationFns';
import { isTerminal, isWall, N_STATES } from '../src/widgets/rl/gridworld';
import { PHONE_MS } from './phone-budget';

const URL = '/rl/offline-rl-and-learning-from-demonstrations/';
const REF = JSON.parse(readFileSync('tests/data/P9.10-reference.json', 'utf8'));
const MDX = readFileSync('src/content/lessons/rl/offline-rl-and-learning-from-demonstrations/index.mdx', 'utf8');
const CELL = readFileSync('tests/data/P9.10-offline-cell.py', 'utf8');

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
const widget = (page: Page) => page.locator('[data-testid="imd-root"]');
const pct = (p: number) => `${(Math.round(p * 1000 + 1e-7) / 10).toFixed(1)}%`;
const num = (v: number, d = 3) => (Math.round(v * 10 ** d + 1e-7 * Math.sign(v)) / 10 ** d).toFixed(d).replace("-", "−");
const key = (slip: number) => (slip === 0 ? '0.0' : String(slip));
const flat = (m: number[][]) => m.flat();
// '1_0.2_clean' -> n0 = 1, test slip 0.2, demonstrations recorded without slip (0); '..._slip' -> recorded with the test slip
const parseKey = (k: string): [number, number, number] => { const [a, b, c] = k.split('_'); return [Number(a), Number(b), c === 'clean' ? 0 : Number(b)]; };

test('P9.10: expert, runs, evaluation and DAgger match the NumPy reference', () => {
  for (const slip of [0, 0.2]) expect(expertPolicy(slip), `expert slip ${slip}`).toEqual(REF.A.expert[key(slip)]);
  expect(REF.A.qstar_start['0.2']).toBeCloseTo(0.4728712, 6);
  const r = REF.A.run1;
  const run = new ImitationRun(r.seed, r.slip, r.n0, r.demo_slip);
  Array.from(run.counts).forEach((v, j) => expect(v, `counts BC ${j}`).toBe(flat(r.counts_bc)[j]));
  expect(run.labelled).toBe(r.labelled[0]);
  const same = (got: any, want: any, label: string) => {
    for (const k of ['goal', 'pit', 'limit', 'ret', 'unseen']) expect(got[k], `${label} ${k}`).toBeCloseTo(want[k], 10);
  };
  same(run.stats(), r.stats[0], 'k=0');
  for (let k = 1; k <= 5; k++) {
    const rolls = run.dagger();
    if (k === 1) {
      rolls.forEach((ro, i) => {
        const f = r.first_dagger[i];
        expect(ro.states).toEqual(f.states);
        expect(ro.actions).toEqual(f.actions);
        expect(ro.end).toBe(f.end);
        expect(ro.unseen).toEqual(f.unseen);
      });
    }
    expect(run.labelled, `labelled k=${k}`).toBe(r.labelled[k]);
    same(run.stats(), r.stats[k], `k=${k}`);
  }
  Array.from(run.counts).forEach((v, j) => expect(v, `counts final ${j}`).toBe(flat(r.counts_final)[j]));
  // a table with the expert's action everywhere
  for (const slip of [0, 0.2]) {
    const ex = expertPolicy(slip);
    const c = emptyCounts();
    for (let s = 0; s < N_STATES; s++) if (!isTerminal(s) && !isWall(s)) c[s * A + ex[s]] = 1;
    const ev = Array.from({ length: 100 }, (_, i) => evaluate(c, i + 1, slip));
    const mean = (k: 'goal' | 'pit' | 'ret') => ev.reduce((a, e) => a + e[k], 0) / ev.length;
    expect(mean('goal')).toBeCloseTo(REF.A.ideal[key(slip)].goal[0], 10);
    expect(mean('pit')).toBeCloseTo(REF.A.ideal[key(slip)].pit[0], 10);
    expect(mean('ret')).toBeCloseTo(REF.A.ideal[key(slip)].ret[0], 10);
  }
});

test('P9.10: the 20-seed table and the 100-seed averages match the reference', () => {
  const close = (got: { mean: number; se: number }, want: number[], label: string) => {
    expect(got.mean, `${label} mean`).toBeCloseTo(want[0], 9);
    expect(got.se, `${label} se`).toBeCloseTo(want[1], 9);
  };
  for (const [key, ref] of Object.entries(REF.A.compare20) as [string, any[]][]) {
    const [n0, slip, demo] = parseKey(key);
    const got = compare(n0, slip, 20, 5, demo);
    got.forEach((g, k) => {
      for (const f of ['goal', 'pit', 'ret', 'unseen'] as const) close(g[f], ref[k][f], `${key} k=${k} ${f}`);
      expect(g.labelled).toBeCloseTo(ref[k].labelled, 9);
    });
  }
  for (const [key, ref] of Object.entries(REF.A.compare) as [string, any[]][]) {
    const [n0, slip, demo] = parseKey(key);
    const got = compare(n0, slip, 100, 5, demo);
    got.forEach((g, k) => {
      for (const f of ['goal', 'pit', 'ret', 'unseen'] as const) close(g[f], ref[k][f], `${key} k=${k} ${f}`);
      expect(g.labelled).toBeCloseTo(ref[k].labelled, 9);
    });
  }
});

test('P9.10: the widget\'s step-by-step average equals compare()', async () => {
  for (const [n0, slip, demo] of [[1, 0.2, 0], [1, 0.2, 0.2], [3, 0, 0]] as const) {
    const done: number[] = [];
    const got = await compareInSteps(n0, slip, 20, 5, demo, () => Promise.resolve(), (d) => done.push(d), () => false);
    expect(got).toEqual(compare(n0, slip, 20, 5, demo));
    expect(done).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  }
  expect(await compareInSteps(1, 0.2, 20, 5, 0, () => Promise.resolve(), () => {}, () => true)).toBeNull();
});

test('P9.10: every number quoted in the lesson text is in the reference data', () => {
  const C = REF.A.compare;
  const bc = C['1_0.2_clean'][0];
  const d5 = C['1_0.2_clean'][5];
  const bc11 = C['11_0.2_clean'][0];
  const sl1 = C['1_0.2_slip'][0];
  const sl11 = C['11_0.2_slip'][0];
  const ideal = REF.A.ideal['0.2'];
  const has = (s: string) => expect(MDX, s).toContain(s);
  const pc = (x: number) => (x * 100).toFixed(1) + '%';
  const pm = (m: number[], d = 3) => `${m[0].toFixed(d)}\\pm${m[1].toFixed(d)}`;
  // gridworld imitation
  expect(REF.A.run1.labelled[0]).toBe(6);
  expect(REF.A.run1.counts_bc.flat().filter((v: number) => v > 0).length).toBe(6);
  has(`reaches the goal in ${pc(bc.goal[0])} of test episodes, falls into the pit in ${pc(bc.pit[0])}`);
  has(`$${pm(bc.ret)}$`);
  expect(Math.round(bc.unseen[0] * 100)).toBe(21);
  has('spends about 21% of its steps');
  has(`goal ${pc(ideal.goal[0])}, pit ${pc(ideal.pit[0])}, return $${pm(ideal.ret)}$`);
  has(`goal ${pc(d5.goal[0])}, pit ${pc(d5.pit[0])}, return $${pm(d5.ret)}$, and about 3% of steps`);
  expect(Math.round(d5.unseen[0] * 100)).toBe(3);
  has(`from ${bc.labelled.toFixed(0)} to about ${d5.labelled.toFixed(0)} labelled steps`);
  // clean demonstrations: 11 episodes label the same cells and give identical numbers
  for (const f of ['goal', 'pit', 'ret', 'unseen']) expect(bc11[f][0]).toBeCloseTo(bc[f][0], 12);
  expect(bc11.labelled).toBe(66);
  has('(66 labelled steps)');
  has(`leave plain cloning at ${pc(bc.goal[0])} and return $${bc.ret[0].toFixed(3)}$`);
  for (let sd = 1; sd <= 100; sd++) expect(new ImitationRun(sd, 0.2, 11, 0).seenStates).toBe(6);
  // demonstrations recorded with slip
  has(`one such episode gives ${pc(sl1.goal[0])} and return $${pm(sl1.ret)}$, and 11 give ${pc(sl11.goal[0])} and $${pm(sl11.ret)}$`);
  expect(C['1_0.0_clean'].every((r: any) => r.goal[0] === 1 && r.pit[0] === 0 && Math.abs(r.ret[0] - 0.59049) < 1e-9)).toBe(true);
  expect(0.9 ** 5).toBeCloseTo(0.59049, 10);
  // offline
  const B = REF.B;
  expect(B.behaviour_value).toBeCloseTo(0.309, 3);
  expect(B.qstar_start).toBeCloseTo(0.4729, 4);
  expect(B.transitions[0]).toBeCloseTo(514.9, 1);
  expect(B.pairs_seen[0]).toBeCloseTo(42.6, 1);
  has('about 515 transitions');
  has('on average 42.6 of them appear');
  const f3 = (m: number[]) => `${m[0].toFixed(3)}\\pm${m[1].toFixed(3)}`;
  has(`expects $${f3(B.mean.naive.pred)}$, gets $${f3(B.mean.naive.true)}$`);
  has(`In ${Math.round(B.share_naive_worse_than_data * 500)} of the 500 datasets`);
  has(`in ${(B.naive_unseen_share[0] * 100).toFixed(1)}% of the cells that have data`);
  has(`expects $${f3(B.mean.max.pred)}$, gets $${f3(B.mean.max.true)}$`);
  has(`expects $${B.mean['iql0.5'].pred[0].toFixed(3)}$, $${B.mean['iql0.7'].pred[0].toFixed(3)}$, $${B.mean['iql0.9'].pred[0].toFixed(3)}$`);
  has(`gets $${f3(B.mean['iql0.5'].true)}$, $${f3(B.mean['iql0.7'].true)}$ and $${f3(B.mean['iql0.9'].true)}$`);
  has(`gets $${B.mean.bc.true[0].toFixed(3)}\\pm${B.mean.bc.true[1].toFixed(4)}$`);
  has(`Over 500 datasets, with $\\sigma=0$, $0.2$, $0.5$ and $1.0$ the naive method gets $${B.sigma['0.0'].true[0].toFixed(3)}$, $${B.sigma['0.2'].true[0].toFixed(3)}$, $${B.sigma['0.5'].true[0].toFixed(3)}$ and $${B.sigma['1.0'].true[0].toFixed(3)}$`);
  has(`it expects $${B.sigma['1.0'].pred[0].toFixed(3)}$`);
  expect(B.sigma['0.0'].true[0]).toBeCloseTo(B.mean.max.true[0], 2);
  // dataset B: the behaviour policy has a habit (R at the start), 25 episodes, 40% random
  const B2 = B.B2;
  expect(B2.settings).toEqual({ episodes: 25, eps: 0.4, first: 1 });
  expect(B2.behaviour_value).toBeCloseTo(0.157, 3);
  has('Its own value is only $0.157$');
  expect(Math.round(B2.transitions[0] / 10) * 10).toBe(300);
  has('(about 300 transitions)');
  has(`and gets $${f3(B2.mean.bc.true)}$ (500 datasets)`);
  has(`gets $${f3(B2.mean.max.true)}$, IQL with $\\tau=0.5$, $0.7$ and $0.9$ gets $${f3(B2.mean['iql0.5'].true)}$, $${f3(B2.mean['iql0.7'].true)}$ and $${f3(B2.mean['iql0.9'].true)}$, and the naive method only $${f3(B2.mean.naive.true)}$`);
  expect(B2.share_copy_worse_than_max).toBeGreaterThan(0.6);
  expect(B2.share_copy_worse_than_max).toBeLessThan(0.72);
  has(`beats copying in about two datasets out of three (${Math.round(B2.share_copy_worse_than_max * 500)} of 500) and loses in ${Math.round(B2.share_copy_better_than_max * 500)}`);
  expect(B2.mean['iql0.7'].true[0] - B2.mean.bc.true[0]).toBeCloseTo(0.03, 1);
  expect(B2.mean.max.true[0] - B2.mean.bc.true[0]).toBeCloseTo(0.02, 1);
  const V1 = B.variants['50ep_eps0.5_R'], V2 = B.variants['25ep_eps0.4_plan'];
  has(`the naive method does better ($${f3(V1.naive)}$)`);
  has(`copying wins again ($${V2.bc[0].toFixed(3)}$, against $${f3(V2.max)}$ for the max)`);
  // IQL at tau = 0.5 evaluates the behaviour policy
  expect(B.mean['iql0.5'].pred[0]).toBeCloseTo(B.behaviour_value, 2);
  expect(B2.mean['iql0.5'].pred[0]).toBeCloseTo(B2.behaviour_value, 2);
  has(`expects $${B.mean['iql0.5'].pred[0].toFixed(3)}$ on A and $${B2.mean['iql0.5'].pred[0].toFixed(3)}$ on B`);
  has(`values $${B.behaviour_value.toFixed(3)}$ and $${B2.behaviour_value.toFixed(3)}$`);
  expect(B.seed1.naive.pred).toBeCloseTo(0.75, 2);
  expect(B.seed1.naive.true).toBeLessThan(0.01);
  // part C: expectile, CQL, toy chain
  const Cc = REF.C;
  expect(Cc.mean_xs).toBe(4);
  expect(Cc.expectile['0.7']).toBeCloseTo(5.5, 10);
  expect(Cc.expectile['0.9']).toBeCloseTo(8.0, 10);
  expect(Cc.expectile['0.99']).toBeCloseTo(9.76, 2);
  expect(Cc.cql.logsumexp).toBeCloseTo(1.673, 3);
  expect(Cc.cql.penalty).toBeCloseTo(1.173, 3);
  Cc.cql.softmax.forEach((v: number, i: number) => expect(v).toBeCloseTo([0.309, 0.229, 0.461][i], 3));
  Cc.cql.grad.forEach((v: number, i: number) => expect(v).toBeCloseTo([-0.691, 0.229, 0.461][i], 3));
  expect(Cc.toy['100_0.01'].never_recovers).toBeCloseTo(37.2, 1);
  expect(Cc.toy['100_0.001'].never_recovers).toBeCloseTo(4.9, 1);
  expect(Cc.toy['100_0.01'].bound).toBe(100);
  // exercises, by hand
  const m = (0.75 * 4) / (0.25 + 0.75); // tau (4 - m) = (1 - tau) m  =>  m = tau 4
  expect(m).toBeCloseTo(3, 12);
  const e = Math.E;
  const lse = Math.log(e + 2);
  expect(lse).toBeCloseTo(1.551, 3);
  [e / (e + 2) - 0, 1 / (e + 2) - 1, 1 / (e + 2)].forEach((v, i) => expect(v).toBeCloseTo([0.576, -0.788, 0.212][i], 3));
  const chain = (T: number, eps: number) => { let s = 0; for (let k = 1; k <= T; k++) s += 1 - (1 - eps) ** k; return s; };
  expect(chain(50, 0.02)).toBeCloseTo(18.8, 1);
  const rewards = [0, 0, 1, 0, 2];
  const rtg = rewards.map((_, i) => rewards.slice(i).reduce((a, b) => a + b, 0));
  expect(rtg).toEqual([3, 3, 3, 2, 2]);
});

test('P9.10: the page shows the reference cells and their stored outputs', () => {
  const [c1, c2] = CELL.split('# --- cell 2\n').map((x) => x.trim());
  expect(MDX).toContain(c1);
  expect(MDX).toContain(c2);
  const lines = (REF.B.report_seed1 as string).trim().split('\n');
  expect(lines.length).toBe(19);
  for (const l of lines) expect(MDX).toContain(l);
});

test('P9.10: the widget starts on a typical run; roll out, DAgger, reset', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = widget(page);
  await ready(w);
  await expect(w).toHaveAttribute('data-seed', '5');
  await expect(w).toHaveAttribute('data-demoslip', 'false');
  await expect(w).toHaveAttribute('data-iteration', '0');
  await expect(w).toHaveAttribute('data-labelled', '6');
  await expect(w).toHaveAttribute('data-seen', '6');
  const withData = await w.locator('[data-data="1"]').count();
  const without = await w.locator('[data-data="0"]').count();
  expect([withData, without]).toEqual([6, 7]);
  await expect(t(w, 'imd-goal')).toHaveText(pct(REF.A.run1.stats[0].goal));
  await expect(t(w, 'imd-pit')).toHaveText(pct(REF.A.run1.stats[0].pit));
  await expect(t(w, 'imd-ret')).toHaveText(num(REF.A.run1.stats[0].ret));
  await t(w, 'imd-roll').click();
  await expect(t(w, 'imd-path')).toHaveCount(5);
  await expect(w).toHaveAttribute('data-shown', 'clone');
  await expect(t(w, 'imd-status')).toContainText('The clone ran 5 episodes');
  for (let k = 1; k <= 5; k++) {
    await t(w, 'imd-dagger').click();
    await expect(w).toHaveAttribute('data-iteration', String(k));
    await expect(w).toHaveAttribute('data-labelled', String(REF.A.run1.labelled[k]));
    await expect(t(w, 'imd-goal')).toHaveText(pct(REF.A.run1.stats[k].goal));
    await expect(t(w, 'imd-ret')).toHaveText(num(REF.A.run1.stats[k].ret));
  }
  await expect(t(w, 'imd-path')).toHaveCount(2);
  expect(await w.locator('[data-data="1"]').count()).toBeGreaterThan(6);
  await t(w, 'imd-reset').click();
  await expect(w).toHaveAttribute('data-iteration', '0');
  await expect(w).toHaveAttribute('data-labelled', '6');
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity|undefined/);
  expect(errors).toEqual([]);
});

test('P9.10: slip, expert episodes, another run and the 20-seed table', async ({ page }) => {
  await page.goto(URL);
  const w = widget(page);
  await ready(w);
  await t(w, 'imd-slip').click();
  await expect(t(w, 'imd-slip')).toHaveAttribute('aria-pressed', 'false');
  await expect(t(w, 'imd-goal')).toHaveText('100.0%');
  await expect(t(w, 'imd-unseen')).toHaveText('0.0%');
  await t(w, 'imd-roll').click();
  for (const el of await t(w, 'imd-path').all()) await expect(el).toHaveAttribute('data-end', 'goal');
  await expect(t(w, 'imd-ring')).toHaveCount(0);
  await t(w, 'imd-slip').click();
  await t(w, 'imd-n0-3').click();
  await expect(t(w, 'imd-n0-3')).toHaveAttribute('aria-pressed', 'true');
  await expect(w).toHaveAttribute('data-n0', '3');
  expect(Number(await w.getAttribute('data-labelled'))).toBeGreaterThan(6);
  await t(w, 'imd-n0-1').click();
  await t(w, 'imd-newseed').click();
  await expect(w).toHaveAttribute('data-seed', '6');
  await expect(t(w, 'imd-newseed')).toContainText('seed 7');
  await t(w, 'imd-newseed').click();
  // demonstrations recorded with slip: other labels, and a table that matches the reference
  await t(w, 'imd-newseed').click();
  await t(w, 'imd-demoslip').click();
  await expect(t(w, 'imd-demoslip')).toHaveAttribute('aria-pressed', 'true');
  await expect(w).toHaveAttribute('data-demoslip', 'true');
  const sd = Number(await w.getAttribute('data-seed'));
  const withSlip = new ImitationRun(sd, 0.2, 1, 0.2);
  await expect(w).toHaveAttribute('data-labelled', String(withSlip.labelled));
  await t(w, 'imd-compare').click();
  const ref2 = REF.A.compare20['1_0.2_slip'];
  expect(((await t(w, 'imd-trow').nth(0).innerText()) ?? '').replace(/\s+/g, ' ')).toContain(pct(ref2[0].goal[0]));
  await t(w, 'imd-demoslip').click();
  await expect(w).toHaveAttribute('data-demoslip', 'false');
  await t(w, 'imd-newseed').click();
  await t(w, 'imd-compare').click();
  const rows = t(w, 'imd-trow');
  await expect(rows).toHaveCount(6);
  const ref = REF.A.compare20['1_0.2_clean'];
  for (let k = 0; k < 6; k++) {
    const text = ((await rows.nth(k).innerText()) ?? '').replace(/\s+/g, ' ');
    expect(text).toContain(pct(ref[k].goal[0]));
    expect(text).toContain(pct(ref[k].pit[0]));
    expect(text).toContain(`${num(ref[k].ret[0])} ± ${num(ref[k].ret[1])}`);
  }
});

test('P9.10: keyboard use and Lite Mode', async ({ page }) => {
  await page.goto(URL);
  const w = widget(page);
  await ready(w);
  await t(w, 'imd-roll').focus();
  await page.keyboard.press('Enter');
  await expect(t(w, 'imd-path')).toHaveCount(5);
  await expect(t(w, 'imd-roll')).toBeFocused();
  await t(w, 'imd-dagger').focus();
  await page.keyboard.press('Space');
  await expect(w).toHaveAttribute('data-iteration', '1');
  await expect(t(w, 'imd-dagger')).toBeFocused();
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
  await expect(w).toHaveAttribute('data-lite', 'true');
  await expect(w).toContainText('Lite Mode');
  await t(w, 'imd-roll').click();
  await expect(t(w, 'imd-path')).toHaveCount(5);
});

test('P9.10: the page fits a phone and the board does not overflow', async ({ page }, info) => {
  await page.goto(URL);
  const w = widget(page);
  await ready(w);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  const board = await t(w, 'imd-board').boundingBox();
  expect(board!.width).toBeLessThanOrEqual(box!.width);
  if (info.project.name === 'phone') expect(board!.width).toBeGreaterThan(260);
  const bad = await page.evaluate(() => Array.from(document.querySelectorAll('main pre')).filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => (e.textContent ?? '').slice(0, 40)));
  expect(bad).toEqual([]);
  // the widget's own tables fit
  const wide = await w.evaluate((el) => Array.from(el.querySelectorAll('table')).filter((e) => (e as HTMLElement).scrollWidth > (e as HTMLElement).clientWidth + 1).length);
  expect(wide).toBe(0);
});

test('P9.10: the widget updates fast under 4x CPU throttling', async ({ page }) => {
  await page.goto(URL);
  const w = widget(page);
  await ready(w);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const worst = await page.evaluate(async () => {
    const root = document.querySelector('[data-testid="imd-root"]') as HTMLElement;
    const btn = (id: string) => root.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
    const out: Record<string, number> = {};
    for (const [id, n] of [['imd-roll', 5], ['imd-dagger', 5]] as const) {
      let worstMs = 0;
      for (let i = 0; i < n; i++) {
        const t0 = performance.now();
        btn(id).click();
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        worstMs = Math.max(worstMs, performance.now() - t0);
      }
      out[id] = worstMs;
    }
    // The 20-seed average runs one seed per task: the page must keep painting while it runs
    // (longest gap between frames), and the first feedback must appear at once.
    for (let i = 0; i < 2; i++) {
      const t0 = performance.now();
      btn('imd-compare').click();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      out['imd-compare-feedback'] = Math.max(out['imd-compare-feedback'] ?? 0, performance.now() - t0);
      let last = performance.now(), gap = 0;
      while (!root.querySelector('[data-testid="imd-table"]')) {
        await new Promise((r) => requestAnimationFrame(r));
        const now = performance.now(); gap = Math.max(gap, now - last); last = now;
        if (now - t0 > 30000) break;
      }
      out['imd-compare-frame-gap'] = Math.max(out['imd-compare-frame-gap'] ?? 0, gap);
      if (!root.querySelector('[data-testid="imd-table"]')) out['imd-compare-never-finished'] = 99999;
    }
    return out;
  });
  console.log('P9.10 in-page update time (click to second frame) at 4x throttle:', JSON.stringify(worst));
  for (const v of Object.values(worst)) expect(v).toBeLessThan(PHONE_MS);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});

test('P9.10: the Python cells give the outputs shown on the page', async ({ page }) => {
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
    console.log(`P9.10 cell ${i + 1} ran in ${Date.now() - t0} ms`);
    expect(got).toBe(expected);
  }
});

test('P9.10: the lesson text promises are on the page', async ({ page }) => {
  await page.goto(URL);
  const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  for (const s of ['behaviour cloning', 'DAgger', 'distribution shift', 'ALVINN', 'CQL', 'IQL', 'expectile', 'BCQ', 'TD3+BC', 'Decision Transformer', 'return-to-go', 'P7.15', 'P9.11', 'P10.D1', 'stitch']) {
    expect(text.toLowerCase()).toContain(s.toLowerCase());
  }
  for (const title of ['Where the quadratic comes from', 'What CQL proves', 'Inverse RL and GAIL', 'Offline to online, and language models']) {
    await expect(page.locator('details', { hasText: title })).toHaveCount(1);
  }
  expect(hasData(emptyCounts(), 0)).toBe(false);
});
