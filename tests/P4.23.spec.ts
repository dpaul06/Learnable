import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import {
  BUDGETS, gridPoints, randomPoints, coarseFinePoints, bestOf, repeatStats, distinct, type MapKind,
} from '../src/widgets/neural-networks/hyperparamSearchFns';

const URL = '/neural-networks/hyperparameter-tuning/';
const MDX = 'src/content/lessons/neural-networks/hyperparameter-tuning/index.mdx';
// NumPy model (tests/data/P4.23-reference.py): points, best values and 200-seed statistics.
const EXPECTED: {
  cases: { kind: MapKind; n: number; seed: number; random: number[][]; cf: number[][]; randomBest: number; cfBest: number; gridBest: number }[];
  stats: { kind: MapKind; n: number; grid: number; random: number; cf: number; randBeatsGrid: number; cfBeatsGrid: number }[];
} = JSON.parse(readFileSync('tests/data/P4.23-expected.json', 'utf8'));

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
async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('[data-testid="hp-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);

test('P4.23 logic: points, best values and statistics equal the NumPy reference', () => {
  expect(EXPECTED.cases.length).toBe(2 * BUDGETS.length * 3);
  for (const c of EXPECTED.cases) {
    const rp = randomPoints(c.n, c.seed);
    const cp = coarseFinePoints(c.kind, c.n, c.seed);
    expect(rp.length).toBe(c.n);
    expect(cp.length).toBe(c.n);
    rp.forEach((p, i) => { expect(Math.abs(p.u - c.random[i][0])).toBeLessThan(1e-12); expect(Math.abs(p.v - c.random[i][1])).toBeLessThan(1e-12); });
    cp.forEach((p, i) => { expect(Math.abs(p.u - c.cf[i][0])).toBeLessThan(1e-12); expect(Math.abs(p.v - c.cf[i][1])).toBeLessThan(1e-12); });
    expect(Math.abs(bestOf(c.kind, rp).value - c.randomBest)).toBeLessThan(1e-12);
    expect(Math.abs(bestOf(c.kind, cp).value - c.cfBest)).toBeLessThan(1e-12);
    expect(Math.abs(bestOf(c.kind, gridPoints(c.n)).value - c.gridBest)).toBeLessThan(1e-12);
  }
  for (const s of EXPECTED.stats) {
    const g = repeatStats(s.kind, s.n);
    expect(Math.abs(g.grid - s.grid)).toBeLessThan(1e-12);
    expect(Math.abs(g.random - s.random)).toBeLessThan(1e-10);
    expect(Math.abs(g.cf - s.cf)).toBeLessThan(1e-10);
    expect(g.randBeatsGrid).toBe(s.randBeatsGrid);
    expect(g.cfBeatsGrid).toBe(s.cfBeatsGrid);
  }
});

test('P4.23 logic: the numbers the lesson states', () => {
  const st = (kind: MapKind, n: number) => EXPECTED.stats.find((s) => s.kind === kind && s.n === n)!;
  expect(st('one', 9).grid).toBeCloseTo(0.808, 3);
  expect(st('one', 9).random).toBeCloseTo(0.838, 3);
  expect(st('one', 9).randBeatsGrid).toBeCloseTo(0.75, 3);
  expect(st('one', 25).grid).toBeCloseTo(0.810, 3);
  expect(st('one', 25).random).toBeCloseTo(0.889, 3);
  expect(st('one', 25).cf).toBeCloseTo(0.907, 3);
  expect(st('one', 36).grid).toBeCloseTo(0.915, 3);
  expect(st('one', 36).random).toBeCloseTo(0.901, 3);
  expect(st('both', 16).grid).toBeCloseTo(0.901, 3);
  expect(st('both', 16).random).toBeCloseTo(0.837, 3);
  // a grid tests k values per axis, random search n
  expect(distinct(gridPoints(9), 'u')).toBe(3);
  expect(distinct(randomPoints(9, 1), 'u')).toBe(9);
  // chance of hitting the top 5 percent of one setting
  expect(1 - 0.95 ** 60).toBeCloseTo(0.954, 3);
  expect(1 - 0.95 ** 59).toBeGreaterThan(0.95);
  expect(1 - 0.95 ** 58).toBeLessThan(0.95);
  expect(1 - 0.9 ** 20).toBeCloseTo(0.878, 3);
});

test('P4.23 widget: modes, budget, reseed and readouts', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(t(w, 'hp-kind-one')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'hp-method-random')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'hp-best-grid')).toHaveText('0.808');
  await expect(t(w, 'hp-distinct-grid')).toHaveText('3');
  await expect(t(w, 'hp-distinct-other')).toHaveText('9');
  await expect(t(w, 'hp-stat-random')).toHaveText('0.838');
  await expect(t(w, 'hp-stat-rbeat')).toHaveText('75%');
  const c = EXPECTED.cases.find((x) => x.kind === 'one' && x.n === 9 && x.seed === 1)!;
  await expect(t(w, 'hp-best-other')).toHaveText(c.randomBest.toFixed(3));
  await t(w, 'hp-reseed').click();
  await expect(t(w, 'hp-seed')).toHaveText('2');
  const c2 = EXPECTED.cases.find((x) => x.kind === 'one' && x.n === 9 && x.seed === 2)!;
  await expect(t(w, 'hp-best-other')).toHaveText(c2.randomBest.toFixed(3));
  await expect(t(w, 'hp-reseed')).toBeFocused();
  await t(w, 'hp-method-cf').click();
  await expect(t(w, 'hp-method-cf')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'hp-method-random')).toHaveAttribute('aria-pressed', 'false');
  await expect(t(w, 'hp-best-other')).toHaveText(c2.cfBest.toFixed(3));
  await t(w, 'hp-kind-both').click();
  await expect(t(w, 'hp-kind-both')).toHaveAttribute('aria-pressed', 'true');
  // budget slider: index 3 is 25 runs
  const slider = w.getByLabel('Runs per method');
  await slider.fill('3');
  await expect(w).toHaveAttribute('data-n', '25');
  const g25 = EXPECTED.stats.find((s) => s.kind === 'both' && s.n === 25)!;
  await expect(t(w, 'hp-stat-grid')).toHaveText(g25.grid.toFixed(3));
  await expect(t(w, 'hp-distinct-grid')).toHaveText('5');
  await t(w, 'hp-kind-one').click();
  await t(w, 'hp-method-random').click();
  await expect(t(w, 'hp-stat-grid')).toHaveText('0.810');
  await expect(t(w, 'hp-stat-random')).toHaveText('0.889');
  await expect(t(w, 'hp-status')).toContainText('25 runs each');
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity|∞/);
  expect(errors).toEqual([]);
});

test('P4.23 widget: keyboard use of the buttons', async ({ page }) => {
  const w = await open(page);
  await t(w, 'hp-kind-both').focus();
  await page.keyboard.press('Enter');
  await expect(t(w, 'hp-kind-both')).toHaveAttribute('aria-pressed', 'true');
  await t(w, 'hp-reseed').focus();
  await page.keyboard.press('Space');
  await expect(t(w, 'hp-seed')).toHaveText('2');
});

test('P4.23 widget: Lite Mode is the same static page', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const w = await open(page);
  await expect(t(w, 'hp-best-grid')).toHaveText('0.808');
  expect(errors).toEqual([]);
});

test('P4.23 widget at 360 px: no horizontal overflow, panels fit the width', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  for (const [kind, method, idx] of [['one', 'random', '1'], ['both', 'cf', '6'], ['one', 'cf', '0']] as const) {
    await t(w, `hp-kind-${kind}`).click();
    await t(w, `hp-method-${method}`).click();
    await w.getByLabel('Runs per method').fill(idx);
    expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    expect((await w.boundingBox())!.width).toBeLessThanOrEqual(360);
    const a = (await t(w, 'hp-panel-grid').boundingBox())!;
    expect(a.width).toBeGreaterThan(250);
    expect(a.x + a.width).toBeLessThanOrEqual(360);
  }
});

test('P4.23 widget: an update takes well under 300 ms', async ({ page }) => {
  const w = await open(page);
  const ms = await w.evaluate(async (el) => {
    const slider = el.querySelector('input[type="range"]') as HTMLInputElement;
    const set = (v: string) => { slider.value = v; slider.dispatchEvent(new Event('input', { bubbles: true })); };
    const t0 = performance.now();
    for (let i = 0; i < 12; i++) { set(String(i % 7)); await new Promise((r) => requestAnimationFrame(() => r(null))); }
    return (performance.now() - t0) / 12;
  });
  expect(ms).toBeLessThan(150);
});

function cell(n: number) {
  const mdx = readFileSync(MDX, 'utf8');
  const re = /code=\{`\n([\s\S]*?)`\} \/>/g;
  let m: RegExpExecArray | null; let i = 0;
  while ((m = re.exec(mdx))) { if (i++ === n) return { code: m[1], mdx, end: re.lastIndex }; }
  throw new Error('cell not found');
}

for (const [n, firstLine] of [[0, 'one run: sd'], [1, 'runs per method: 9']] as const) {
  test(`P4.23 lesson: cell ${n + 1} prints the output shown on the page`, () => {
    const { code, mdx, end } = cell(n);
    const out = execFileSync('python3', ['-I', '-c', code], { encoding: 'utf8' });
    const shown = /```text\n([\s\S]*?)```/.exec(mdx.slice(end))![1];
    expect(shown.startsWith(firstLine)).toBe(true);
    expect(out.trimEnd()).toBe(shown.trimEnd());
    for (const line of out.split('\n')) expect(line.length, line).toBeLessThanOrEqual(40);
  });
}
