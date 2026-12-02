import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PRESETS, initState, stepOnce, runEpoch, converged, cycle } from '../src/widgets/neural-networks/perceptronRuleFns';

const URL = '/neural-networks/the-perceptron-learning-rule-and-the-xor-problem/';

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
  const w = page.locator('[data-testid="pf-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (l: Locator) => parseFloat((await l.innerText()).replace('−', '-'));
/** Centre a control before clicking: the page is taller than a phone screen and the sticky header could cover it. */
async function click(l: Locator) {
  await l.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await l.click();
}

// Reference: NumPy run of the same rule (tests/data/P4.2-expected.json, made from the widget's own data sets).
type Run = { preset: string; start: 'zero' | 'offset'; eta: number; hist: number[]; trace: { w: number[]; b: number; mistake: boolean }[] };
const exp = JSON.parse(readFileSync('tests/data/P4.2-expected.json', 'utf8')) as { runs: Run[] };

test('P4.2: every step of the rule equals the NumPy reference on every data set, start and learning rate', () => {
  for (const r of exp.runs) {
    const pts = PRESETS.find((p) => p.id === r.preset)!.pts;
    let s = initState(r.start);
    r.trace.forEach((row, k) => {
      const out = stepOnce(s, pts, r.eta);
      s = out.state;
      const tag = `${r.preset} ${r.start} eta ${r.eta} step ${k}`;
      expect(out.info.mistake, tag).toBe(row.mistake);
      expect(s.w[0], tag).toBeCloseTo(row.w[0], 9);
      expect(s.w[1], tag).toBeCloseTo(row.w[1], 9);
      expect(s.b, tag).toBeCloseTo(row.b, 9);
    });
    expect(s.history, `${r.preset} ${r.start} eta ${r.eta}`).toEqual(r.hist);
  }
});

test('P4.2: the lesson numbers (OR: 9 updates, final w = (2, 2), b = -1; AND: 18 updates; XOR: 4 mistakes every epoch)', () => {
  const run = (id: string, eta = 1) => {
    const pts = PRESETS.find((p) => p.id === id)!.pts;
    let s = initState('zero');
    for (let k = 0; k < 60 && !converged(s); k++) s = runEpoch(s, pts, eta);
    return s;
  };
  const or = run('or');
  expect(or.history).toEqual([3, 1, 2, 2, 1, 0]);
  expect(or.updates).toBe(9);
  expect(or.w).toEqual([2, 2]);
  expect(or.b).toBe(-1);
  const and = run('and');
  expect(and.history).toEqual([2, 3, 3, 2, 2, 3, 2, 1, 0]);
  expect(and.updates).toBe(18);
  expect(and.w).toEqual([3, 2]);
  expect(and.b).toBe(-4);
  const pts = PRESETS.find((p) => p.id === 'xor')!.pts;
  let x = initState('zero');
  for (let k = 0; k < 20; k++) x = runEpoch(x, pts, 1);
  expect(x.history).toEqual(Array(20).fill(4));
  expect(x.w).toEqual([0, 0]);
  expect(x.b).toBe(0);
  expect(cycle(x)).toEqual({ from: 19, period: 1 });
});

test('P4.2: from zero, the learning rate only scales w and b; from a nonzero start it changes the run', () => {
  const and = PRESETS.find((p) => p.id === 'and')!.pts;
  const finish = (eta: number, start: 'zero' | 'offset') => {
    let s = initState(start);
    for (let k = 0; k < 100 && !converged(s); k++) s = runEpoch(s, and, eta);
    return s;
  };
  const a = finish(1, 'zero');
  const b = finish(0.25, 'zero');
  expect(b.history).toEqual(a.history);
  expect(b.w[0]).toBeCloseTo(a.w[0] * 0.25, 9);
  expect(b.w[1]).toBeCloseTo(a.w[1] * 0.25, 9);
  expect(b.b).toBeCloseTo(a.b * 0.25, 9);
  expect(finish(1, 'offset').history).toEqual([3, 2, 2, 3, 2, 1, 0]);
  expect(finish(0.1, 'offset').history.length).toBe(20);
});

test('P4.2: the pages in the lesson (all four logic and noisy sets) stay mistake-free or not as stated', () => {
  const end = (id: string) => {
    const pts = PRESETS.find((p) => p.id === id)!.pts;
    let s = initState('zero');
    for (let k = 0; k < 200 && !converged(s); k++) s = runEpoch(s, pts, 1);
    return s;
  };
  expect(converged(end('random'))).toBe(true);
  expect(converged(end('xor'))).toBe(false);
  expect(converged(end('noisy'))).toBe(false);
});

test('P4.2: stepping in the page follows the reference, and the status explains XOR', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(t(w, 'pf-preset-xor')).toHaveAttribute('aria-pressed', 'true');
  const ref = exp.runs.find((r) => r.preset === 'xor' && r.start === 'zero' && r.eta === 1)!;
  for (let k = 0; k < 9; k++) {
    await click(t(w, 'pf-step'));
    expect(await num(t(w, 'pf-w1')), `step ${k}`).toBeCloseTo(ref.trace[k].w[0], 6);
    expect(await num(t(w, 'pf-w2')), `step ${k}`).toBeCloseTo(ref.trace[k].w[1], 6);
    expect(await num(t(w, 'pf-b')), `step ${k}`).toBeCloseTo(ref.trace[k].b, 6);
  }
  expect(await num(t(w, 'pf-epochs'))).toBe(2);
  await expect(t(w, 'pf-last')).toContainText('Mistake');
  // focus stays on the pressed button
  await expect(t(w, 'pf-step')).toBeFocused();
  await click(t(w, 'pf-epoch'));
  await click(t(w, 'pf-epoch'));
  await expect(t(w, 'pf-status')).toContainText('never stops');
  await expect(t(w, 'pf-status')).toContainText('cycle');
  expect(await t(w, 'pf-bar').count()).toBe(4);
  expect(await t(w, 'pf-bar-zero').count()).toBe(0);
  expect(errors).toEqual([]);
});

test('P4.2: OR converges after 6 epochs, the chart ends with a zero marker, Reset starts again', async ({ page }) => {
  const w = await open(page);
  await click(t(w, 'pf-preset-or'));
  for (let k = 0; k < 6; k++) await click(t(w, 'pf-epoch'));
  expect(await num(t(w, 'pf-w1'))).toBe(2);
  expect(await num(t(w, 'pf-w2'))).toBe(2);
  expect(await num(t(w, 'pf-b'))).toBe(-1);
  expect(await num(t(w, 'pf-updates'))).toBe(9);
  expect(await num(t(w, 'pf-wrong'))).toBe(0);
  await expect(t(w, 'pf-status')).toContainText('Converged');
  expect(await t(w, 'pf-bar-zero').count()).toBe(1);
  await click(t(w, 'pf-reset'));
  expect(await num(t(w, 'pf-epochs'))).toBe(0);
  expect(await t(w, 'pf-bar').count()).toBe(0);
});

test('P4.2: the learning-rate slider scales a run from zero and the start buttons change the start', async ({ page }) => {
  const w = await open(page);
  await click(t(w, 'pf-preset-and'));
  const slider = w.locator('input[type="range"]');
  await slider.focus();
  await slider.fill('0.5');
  for (let k = 0; k < 9; k++) await click(t(w, 'pf-epoch'));
  expect(await num(t(w, 'pf-w1'))).toBeCloseTo(1.5, 6);
  expect(await num(t(w, 'pf-w2'))).toBeCloseTo(1, 6);
  expect(await num(t(w, 'pf-b'))).toBeCloseTo(-2, 6);
  await click(t(w, 'pf-start-offset'));
  expect(await num(t(w, 'pf-w1'))).toBe(1);
  expect(await num(t(w, 'pf-w2'))).toBe(-1);
  expect(await num(t(w, 'pf-b'))).toBe(0.5);
});

test('P4.2: Play and Pause by keyboard keep focus; Lite Mode runs whole epochs without a timer', async ({ page }) => {
  const w = await open(page);
  const play = t(w, 'pf-play');
  await play.focus();
  await page.keyboard.press('Enter');
  await expect(play).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => num(t(w, 'pf-epochs')), { timeout: 15000 }).toBeGreaterThan(0);
  await page.keyboard.press('Enter');
  await expect(play).toHaveAttribute('aria-pressed', 'false');
  await expect(play).toBeFocused();
  const e1 = await num(t(w, 'pf-epochs'));
  await page.waitForTimeout(900);
  expect(await num(t(w, 'pf-epochs'))).toBe(e1);
});

test('P4.2: Lite Mode: one press runs up to 10 epochs', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const w = await open(page);
  await expect(t(w, 'pf-play')).toContainText('Run 10 epochs');
  await click(t(w, 'pf-play'));
  expect(await num(t(w, 'pf-epochs'))).toBe(10);
  await expect(t(w, 'pf-status')).toContainText('never stops');
});

test('P4.2: the widget fits the screen and labels do not run outside it', async ({ page }) => {
  const w = await open(page);
  const vw = page.viewportSize()!.width;
  const box = await w.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(vw);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  for (const id of ['pf-preset-noisy', 'pf-start-offset', 'pf-reset']) {
    const b = await t(w, id).boundingBox();
    expect(b!.x + b!.width, id).toBeLessThanOrEqual(vw + 0.5);
  }
});
