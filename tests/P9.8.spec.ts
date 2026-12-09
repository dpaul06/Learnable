import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { Search, PRESETS, exactMoveValues } from '../src/widgets/rl/mctsFns';
import { dynamics, ROWS, COLS } from '../src/widgets/rl/gridworld';
import { PHONE_MS } from './phone-budget';

const URL = '/rl/model-based-rl-and-planning/';
const REF = JSON.parse(readFileSync('tests/data/P9.8-reference.json', 'utf8'));
const MDX = readFileSync('src/content/lessons/rl/model-based-rl-and-planning/index.mdx', 'utf8');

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
const widget = (page: Page) => page.locator('[data-testid="mt-root"]');
const presetOf = (id: string) => PRESETS.find((p) => p.id === id)!;

test('P9.8: the tree search matches the independent Python reference (12 runs, first 8 iterations, all success rates)', () => {
  for (const [key, r] of Object.entries(REF.runs) as [string, any][]) {
    const p = presetOf(r.preset);
    const s = new Search(p.board, p.toMove, r.seed, r.mode, REF.c);
    const log: any[] = [];
    for (let i = 0; i < 300; i++) {
      const info = s.step();
      if (i < 8) log.push([info.path, info.added, info.rollout, info.winner]);
      if ([10, 50, 200, 300].includes(i + 1)) expect(s.best(), `${key} move after ${i + 1}`).toBe(r.chosen[String(i + 1)]);
    }
    expect(log, key).toEqual(r.log.map((l: any) => [l.path, l.added, l.rollout, l.winner]));
    const tree = s.root.children
      .map((ch) => [ch.move, ch.N, ch.W, ch.children.map((g) => [g.move, g.N, g.W]).sort((a, b) => a[0] - b[0])])
      .sort((a: any, b: any) => a[0] - b[0]);
    expect(tree, key).toEqual(r.tree);
    expect(s.root.N).toBe(r.rootN);
  }
  for (const [key, rates] of Object.entries(REF.rates) as [string, any][]) {
    const [pid, mode] = key.split('_');
    const p = presetOf(pid);
    const best: number[] = REF.presets[pid].bestCells;
    const hits: Record<number, number> = { 10: 0, 30: 0, 100: 0, 300: 0, 1000: 0 };
    for (let seed = 1; seed <= 500; seed++) {
      const s = new Search(p.board, p.toMove, seed, mode as 'uct' | 'flat', REF.c);
      for (let i = 1; i <= 1000; i++) { s.step(); if (i in hits && best.includes(s.best() as number)) hits[i]++; }
    }
    for (const n of Object.keys(hits)) expect(hits[+n] / 500, `${key} after ${n}`).toBe(rates[n]);
  }
  for (const [key, rates] of Object.entries(REF.cvalues) as [string, any][]) {
    const [pid, c] = key.split('_');
    const p = presetOf(pid);
    const best: number[] = REF.presets[pid].bestCells;
    const hits: Record<number, number> = { 100: 0, 300: 0, 1000: 0 };
    for (let seed = 1; seed <= 500; seed++) {
      const s = new Search(p.board, p.toMove, seed, 'uct', +c);
      for (let i = 1; i <= 1000; i++) { s.step(); if (i in hits && best.includes(s.best() as number)) hits[i]++; }
    }
    for (const n of Object.keys(hits)) expect(hits[+n] / 500, `${key} after ${n}`).toBe(rates[n]);
  }
});

test('P9.8: exact move values, and the numbers the lesson quotes', () => {
  for (const [pid, ref] of Object.entries(REF.presets) as [string, any][]) {
    const p = presetOf(pid);
    const ex = exactMoveValues(p.board, p.toMove);
    for (const [m, v] of Object.entries(ref.exact)) expect(ex[+m]).toBe(v);
  }
  expect(REF.presets.fork.bestCells).toEqual([3]); // cell 4
  expect(REF.presets.block.bestCells).toEqual([7]); // cell 8
  // seed 1, 300 iterations of the first position: cell 4, 118 visits, score 0.85; rollouts only choose cell 7 (0.80 against 0.77)
  const p = presetOf('fork');
  const s = new Search(p.board, p.toMove, 1, 'uct');
  s.run(300);
  const c4 = s.root.children.find((x) => x.move === 3)!;
  expect(s.best()).toBe(3);
  expect(c4.N).toBe(118);
  expect(c4.q).toBeCloseTo(0.847, 3);
  const f = new Search(p.board, p.toMove, 1, 'flat');
  f.run(300);
  expect(f.best()).toBe(6);
  expect(f.root.children.find((x) => x.move === 6)!.q).toBeCloseTo(0.8, 6);
  expect(f.root.children.find((x) => x.move === 3)!.q).toBeCloseTo(0.7667, 3);
  const b = presetOf('block');
  const sb = new Search(b.board, b.toMove, 1, 'uct');
  sb.run(10);
  expect(sb.best()).toBe(7);
  // numbers worked by hand in the text
  const ucb = (w: number, n: number, parent: number, c: number) => w / n + c * Math.sqrt(Math.log(parent) / n);
  expect([ucb(6, 10, 21, 1.41), ucb(4, 8, 21, 1.41), ucb(1, 2, 21, 1.41)].map((x) => +x.toFixed(3))).toEqual([1.378, 1.37, 2.24]);
  expect([ucb(3.5, 5, 10, 1), ucb(1, 3, 10, 1), ucb(0.5, 1, 10, 1)].map((x) => +x.toFixed(2))).toEqual([1.38, 1.21, 2.02]);
  const puct = (q: number, p: number, n: number, sum: number, c: number) => q + (c * p * Math.sqrt(sum)) / (1 + n);
  expect([puct(0.6, 0.5, 10, 14, 1.5), puct(0.5, 0.3, 4, 14, 1.5), puct(0, 0.2, 0, 14, 1.5)].map((x) => +x.toFixed(3))).toEqual([0.855, 0.837, 1.122]);
});

test('P9.8: the Python world of the Dyna cells is the shared gridworld (slip off)', () => {
  const m = MDX.match(/title="Dyna-Q: planning steps against real steps" code=\{`([\s\S]*?)`\}/);
  expect(m).not.toBeNull();
  const code = m![1].split('world = make_world')[0] + '\nimport json\nprint(json.dumps(make_world({5})))\n';
  const out = JSON.parse(execFileSync('python3', ['-I', '-c', code], { encoding: 'utf8' }));
  for (let s = 0; s < ROWS * COLS; s++) {
    for (let a = 0; a < 4; a++) {
      const o = dynamics(s, a, { slip: 0, stepReward: 0 });
      if (o.length === 0) continue; // terminal and wall cells are never left
      expect(o.length).toBe(1);
      expect(out[s][a][1], `next cell of ${s},${a}`).toBe(o[0].next);
      expect(out[s][a][0], `reward of ${s},${a}`).toBe(o[0].reward);
    }
  }
  void COLS;
});

test('P9.8: the Python cells give the outputs shown on the page', async ({ page }) => {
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
    console.log(`P9.8 cell ${i + 1} ran in ${Date.now() - t0} ms`);
    expect(got).toBe(expected);
  }
});

test('P9.8: the widget runs the search, reset, methods and exact answers', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = widget(page);
  await ready(w);
  await expect(w).toHaveAttribute('data-iter', '0');
  await t(w, 'mt-step').click();
  await expect(w).toHaveAttribute('data-iter', '1');
  await expect(t(w, 'mt-readout')).toContainText('Iteration 1');
  await expect(t(w, 'mt-readout')).toContainText('Expansion');
  await t(w, 'mt-run100').click();
  await t(w, 'mt-run100').click();
  await t(w, 'mt-run100').click();
  await expect(w).toHaveAttribute('data-iter', '301');
  await t(w, 'mt-reset').click();
  await expect(w).toHaveAttribute('data-iter', '0');
  for (let i = 0; i < 3; i++) await t(w, 'mt-run100').click();
  await expect(w).toHaveAttribute('data-best', '3');
  await expect(t(w, 'mt-row-4')).toHaveAttribute('data-n', '118');
  await expect(t(w, 'mt-best')).toHaveText('cell 4');
  // exact results
  await t(w, 'mt-exact').click();
  await expect(t(w, 'mt-exact-4')).toHaveText('win');
  await expect(t(w, 'mt-exact-7')).toHaveText('draw');
  await expect(t(w, 'mt-exact-2')).toHaveText('loss');
  // random rollouts only
  await t(w, 'mt-mode-flat').click();
  await expect(w).toHaveAttribute('data-mode', 'flat');
  await expect(w).toHaveAttribute('data-iter', '0');
  for (let i = 0; i < 3; i++) await t(w, 'mt-run100').click();
  await expect(w).toHaveAttribute('data-best', '6');
  await expect(t(w, 'mt-readout')).toContainText('Only that move');
  // the other position
  await t(w, 'mt-preset-block').click();
  await expect(w).toHaveAttribute('data-preset', 'block');
  await t(w, 'mt-mode-uct').click();
  await t(w, 'mt-run10').click();
  await expect(w).toHaveAttribute('data-best', '7');
  // the exploration slider reaches the search
  await w.getByRole('slider').fill('0');
  await expect(w).toHaveAttribute('data-c', '0');
  const html = await page.content();
  expect(html).not.toContain('NaN');
  expect(html).not.toContain('Infinity');
  expect(errors).toEqual([]);
});

test('P9.8: keyboard, Lite Mode, autoplay and a phone-sized layout', async ({ page }, info) => {
  await page.goto(URL);
  const w = widget(page);
  await ready(w);
  // keyboard: buttons are real buttons and can be pressed with Enter and Space
  await t(w, 'mt-step').focus();
  await page.keyboard.press('Enter');
  await expect(w).toHaveAttribute('data-iter', '1');
  await page.keyboard.press('Space');
  await expect(w).toHaveAttribute('data-iter', '2');
  await expect(t(w, 'mt-step')).toBeFocused();
  // autoplay
  await t(w, 'mt-play').click();
  await expect(w).toHaveAttribute('data-playing', 'true');
  await expect.poll(async () => +((await w.getAttribute('data-iter')) as string)).toBeGreaterThan(4);
  await t(w, 'mt-play').click();
  await expect(w).toHaveAttribute('data-playing', 'false');
  // Lite Mode: no autoplay, Step still works
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
  await expect(t(w, 'mt-play')).toBeDisabled();
  await expect(w).toHaveAttribute('data-lite', 'true');
  const before = +((await w.getAttribute('data-iter')) as string);
  await t(w, 'mt-step').click();
  await expect(w).toHaveAttribute('data-iter', String(before + 1));
  // layout
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  const inner = await w.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(inner).toBeLessThanOrEqual(0);
  if (info.project.name === 'phone') {
    const bs = await w.locator('button').evaluateAll((els) => els.map((e) => (e as HTMLElement).getBoundingClientRect().height));
    for (const h of bs) expect(h).toBeGreaterThanOrEqual(30);
  }
});

test('P9.8: the widget updates fast under 4x CPU throttling', async ({ page }) => {
  await page.goto(URL);
  const w = widget(page);
  await ready(w);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const worst = await page.evaluate(async () => {
    const root = document.querySelector('[data-testid="mt-root"]') as HTMLElement;
    const btn = (id: string) => root.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
    const out: Record<string, number> = {};
    for (const id of ['mt-step', 'mt-run10', 'mt-run100']) {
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
  console.log('P9.8 in-page update time (click to second frame) at 4x throttle:', JSON.stringify(worst));
  for (const v of Object.values(worst)) expect(v).toBeLessThan(PHONE_MS);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});

test('P9.8: the text promises are on the page', async ({ page }) => {
  await page.goto(URL);
  const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  for (const s of ['distribution model', 'sample model', 'Dyna-Q', 'Dyna-Q+', 'UCT', 'PUCT', 'AlphaGo Zero', 'AlphaZero', 'MuZero', 'Dreamer', 'compound', 'P9.2', 'P9.3', 'P9.7']) expect(text).toContain(s);
  await expect(page.locator('details', { hasText: 'Where to spend the planning steps' })).toHaveCount(1);
  await expect(page.locator('details', { hasText: 'Why Go was hard' })).toHaveCount(1);
  await expect(page.locator('details', { hasText: 'MuZero’s training targets' })).toHaveCount(1);
});
