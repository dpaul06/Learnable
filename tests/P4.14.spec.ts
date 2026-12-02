import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { lrAt, lrCurve, train, rangeTest, DEFAULTS, STEPS, type SchedKey } from '../src/widgets/neural-networks/lrScheduleFns';

const URL = '/neural-networks/learning-rate-schedules/';
// NumPy model and torch.optim.lr_scheduler values (tests/data/P4.14-reference.py).
const EXPECTED: {
  steps: number;
  torch: Record<string, number[]>;
  cases: { kind: SchedKey; peak: number; final: number; warmup: number; every: number; lrs: number[]; loss: number[] }[];
  range: { eta: number[]; loss: number[]; iMin: number; etaMin: number; suggested: number };
} = JSON.parse(readFileSync('tests/data/P4.14-expected.json', 'utf8'));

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
  const w = page.locator('[data-testid="lr-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(1e-12, Math.abs(b));

test('P4.14 logic: schedules equal torch.optim.lr_scheduler at peak 0.1', () => {
  expect(EXPECTED.steps).toBe(STEPS);
  const p = { peak: 0.1, final: 0.001, warmup: 30, every: 100 };
  for (const [kind, ref] of Object.entries(EXPECTED.torch)) {
    const got = lrCurve(kind as SchedKey, kind === 'cosine' || kind === 'warmcos' || kind === 'exponential' ? p : p);
    expect(got.length).toBe(ref.length);
    for (let i = 0; i < ref.length; i++) expect(rel(got[i], ref[i]), `${kind} update ${i}`).toBeLessThan(1e-9);
  }
});

test('P4.14 logic: trained losses equal the NumPy model', () => {
  expect(EXPECTED.cases.length).toBe(9);
  for (const c of EXPECTED.cases) {
    const p = { peak: c.peak, final: c.final, warmup: c.warmup, every: c.every };
    const lrs = lrCurve(c.kind, p);
    for (let i = 0; i < lrs.length; i++) expect(rel(lrs[i], c.lrs[i]), `${c.kind} lr ${i}`).toBeLessThan(1e-9);
    const L = train((i) => lrs[i]);
    expect(L.length).toBe(c.loss.length);
    for (let i = 0; i < L.length; i++) expect(Math.abs(L[i] - c.loss[i]), `${c.kind} peak ${c.peak} update ${i}`).toBeLessThan(1e-7 * Math.max(1, c.loss[i]));
  }
});

test('P4.14 logic: range test and the facts the lesson states', () => {
  const R = rangeTest();
  expect(R.iMin).toBe(EXPECTED.range.iMin);
  expect(rel(R.etaMin, EXPECTED.range.etaMin)).toBeLessThan(1e-12);
  expect(R.loss[R.iMin]).toBeCloseTo(0.356, 3);
  expect(R.etaMin).toBeCloseTo(5.822, 3);
  expect(R.suggested).toBeCloseTo(0.5822, 4);
  expect(R.eta[R.iBlow!]).toBeCloseTo(7.341, 3);
  const end = (kind: SchedKey, peak: number) => train((i) => lrAt(kind, { ...DEFAULTS, peak }, i)).at(-1)!;
  expect(end('constant', 3)).toBeCloseTo(0.289, 3);
  expect(end('step', 3)).toBeCloseTo(0.170, 3);
  expect(end('exponential', 3)).toBeCloseTo(0.301, 3);
  expect(end('cosine', 3)).toBeCloseTo(0.152, 3);
  expect(end('warmcos', 3)).toBeCloseTo(0.193, 3);
  expect(end('onecycle', 3)).toBeCloseTo(0.142, 3);
  expect(end('constant', 1)).toBeCloseTo(0.160, 3);
  expect(end('step', 1)).toBeCloseTo(0.193, 3);
  expect(end('cosine', 1)).toBeCloseTo(0.164, 3);
  expect(end('warmcos', 1)).toBeCloseTo(0.152, 3);
  expect(end('constant', 0.3)).toBeCloseTo(0.180, 3);
  expect(end('cosine', 0.3)).toBeCloseTo(0.306, 3);
  expect(end('step', 0.3)).toBeCloseTo(0.405, 3);
  // worked example in the lesson: warmup 10 then cosine over 90, peak 0.1, end 0 (the formula, with T = 100)
  const w = (u: number) => (u < 10 ? (0.1 * (u + 1)) / 10 : 0.05 * (1 + Math.cos((Math.PI * (u - 10)) / 90)));
  expect([w(0), w(4), w(9), w(10), w(55)].map((v) => +v.toFixed(4))).toEqual([0.01, 0.05, 0.1, 0.1, 0.05]);
  expect(w(99)).toBeCloseTo(3.0e-5, 6);
});

test('P4.14 widget: schedules, sliders, range test', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(t(w, 'lr-sched-constant')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'lr-final')).toHaveText('0.289');
  await expect(t(w, 'lr-wobble')).toHaveText('0.047');
  await t(w, 'lr-sched-cosine').click();
  await expect(t(w, 'lr-sched-cosine')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'lr-sched-constant')).toHaveAttribute('aria-pressed', 'false');
  await expect(t(w, 'lr-final')).toHaveText('0.152');
  await t(w, 'lr-sched-warmcos').click();
  await expect(w.getByLabel('Warmup steps')).toBeVisible();
  await expect(t(w, 'lr-final')).toHaveText('0.193');
  await t(w, 'lr-sched-step').click();
  await expect(w.getByLabel('Drop ×0.1 every (steps)')).toBeVisible();
  await expect(t(w, 'lr-final')).toHaveText('0.170');
  await t(w, 'lr-log').click();
  await expect(t(w, 'lr-log')).toHaveAttribute('aria-pressed', 'true');
  await t(w, 'lr-sched-onecycle').click();
  await expect(t(w, 'lr-final')).toHaveText('0.142');
  // peak slider
  await t(w, 'lr-sched-constant').click();
  await w.getByLabel('Peak η').fill(String(Math.log10(0.3)));
  await expect(t(w, 'lr-final')).toHaveText('0.180');
  // range test
  await t(w, 'lr-mode-range').click();
  await expect(t(w, 'lr-mode-range')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'lr-range-etamin')).toHaveText('5.82');
  await expect(t(w, 'lr-range-suggested')).toHaveText('0.58');
  await expect(t(w, 'lr-status')).toContainText('Range test');
  await t(w, 'lr-use').focus();
  await t(w, 'lr-use').press('Enter');
  await expect(t(w, 'lr-note')).toContainText('Peak η set to');
  await expect(t(w, 'lr-use')).toBeDisabled();
  await t(w, 'lr-mode-train').click();
  await expect(t(w, 'lr-final')).toHaveText('0.152');
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity|∞/);
  expect(errors).toEqual([]);
});

test('P4.14 widget: Lite Mode is the same static page', async ({ page }) => {
  const errors = watchErrors(page);
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const w = await open(page);
  await expect(t(w, 'lr-final')).toHaveText('0.289');
  expect(errors).toEqual([]);
});

test('P4.14 widget at 360 px: no horizontal overflow in any schedule or mode', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  for (const k of ['constant', 'step', 'exponential', 'cosine', 'warmcos', 'onecycle']) {
    await t(w, `lr-sched-${k}`).click();
    const box = await w.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(360);
    expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  }
  await t(w, 'lr-mode-range').click();
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  expect((await t(w, 'lr-range-chart').boundingBox())!.width).toBeLessThanOrEqual(360);
});

test('P4.14 widget: an update takes well under 300 ms', async ({ page }) => {
  const w = await open(page);
  const ms = await w.evaluate(async (el) => {
    const slider = el.querySelector('input[type="range"]') as HTMLInputElement;
    const set = (v: string) => { slider.value = v; slider.dispatchEvent(new Event('input', { bubbles: true })); };
    const t0 = performance.now();
    for (let i = 0; i < 10; i++) { set(String(-1 + i * 0.1)); await new Promise((r) => requestAnimationFrame(() => r(null))); }
    return (performance.now() - t0) / 10;
  });
  expect(ms).toBeLessThan(150);
});

test('P4.14 lesson: the cell prints the output shown on the page', () => {
  const mdx = readFileSync('src/content/lessons/neural-networks/learning-rate-schedules/index.mdx', 'utf8');
  const code = /code=\{`\n([\s\S]*?)`\} \/>/.exec(mdx)![1];
  const out = execFileSync('python3', ['-I', '-c', code], { encoding: 'utf8' });
  const shown = /```text\n(peak eta 1\.0[\s\S]*?)```/.exec(mdx)![1];
  expect(out.trimEnd()).toBe(shown.trimEnd());
  for (const line of out.split('\n')) expect(line.length, line).toBeLessThanOrEqual(40);
});
