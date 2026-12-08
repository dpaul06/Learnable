import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PROMPTS, DEFAULTS, VOCAB, run, draw, penalise, type Opts } from '../src/widgets/llm/decodeFns';

const URL = '/llm/building-blocks/decoding-strategies/';
const REF = JSON.parse(readFileSync('tests/data/P10.A5-reference.json', 'utf8'));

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
const root = (page: Page) => page.locator('[data-testid="dc-root"]');
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);
const num = async (w: Locator, attr: string) => Number(await w.getAttribute(attr));
const slider = (w: Locator, label: string) => w.getByRole('slider', { name: new RegExp(label) });
async function setRange(s: Locator, v: number) {
  await s.evaluate((el, val) => {
    const i = el as HTMLInputElement;
    i.value = String(val);
    i.dispatchEvent(new Event('input', { bubbles: true }));
  }, v);
}

test('P10.A5: the TypeScript engine reproduces the NumPy reference for 40 settings', () => {
  expect(VOCAB).toBe(50257);
  for (const r of REF) {
    const o: Opts = { ...DEFAULTS, ...r.opts };
    const res = run(PROMPTS[r.prompt], o);
    const label = JSON.stringify(r.opts) + ' prompt ' + r.prompt;
    expect(res.kept, label).toBe(r.kept);
    expect(res.bits, label).toBeCloseTo(r.bits, 9);
    expect(res.keptMass, label).toBeCloseTo(r.keptMass, 9);
    expect(res.other, label).toBeCloseTo(r.other, 9);
    r.named.forEach((x: number, i: number) => expect(res.named[i], `${label} named ${i}`).toBeCloseTo(x, 9));
    expect(res.pm.reduce((a, b) => a + b, 0), label).toBeCloseTo(1, 9);
  }
});

test('P10.A5: numbers printed in the lesson', () => {
  const [sure, mid, open] = PROMPTS;
  const r = (p: (typeof PROMPTS)[number], o: Partial<Opts>) => run(p, { ...DEFAULTS, ...o });
  expect(r(sure, {}).bits).toBeCloseTo(0.102, 3);
  expect(r(mid, {}).bits).toBeCloseTo(5.222, 3);
  expect(r(open, {}).bits).toBeCloseTo(8.769, 3);
  expect(2 ** r(open, {}).bits).toBeCloseTo(436.2, 0);
  expect(r(open, {}).named[0]).toBeCloseTo(0.0636, 4);
  expect(r(open, {}).other).toBeCloseTo(0.7018, 4);
  expect(r(open, { T: 0.5 }).named[0]).toBeCloseTo(0.3387, 4);
  expect(r(open, { T: 0.5 }).other).toBeCloseTo(0.1319, 4);
  expect(r(sure, { T: 2 }).named[0]).toBeCloseTo(0.3191, 4);
  expect(r(sure, { T: 2 }).other).toBeCloseTo(0.6067, 4);
  expect(r(open, { k: 50 }).keptMass).toBeCloseTo(0.4948, 4);
  expect(r(sure, { k: 50 }).keptMass).toBeCloseTo(0.9995, 4);
  expect([sure, mid, open].map((p) => r(p, { p: 0.9 }).kept)).toEqual([1, 90, 953]);
  expect([sure, mid, open].map((p) => r(p, { minp: 0.05 }).kept)).toEqual([1, 9, 48]);
  expect(r(mid, { T: 0.7, p: 0.9 }).kept).toBe(8);
  expect(r(mid, { p: 0.9 }).kept).toBe(90);
  // repetition penalty on "much" (logit -45.43)
  expect(penalise(-45.43, 1.05)).toBeCloseTo(-47.7015, 4);
  expect(penalise(-45.43, 1.2)).toBeCloseTo(-54.516, 3);
  expect(penalise(2, 1.5)).toBeCloseTo(1.3333, 4);
  expect(penalise(-2, 1.25)).toBeCloseTo(-2.5, 6);
  expect(r(sure, { theta: 1.05, seen: [0] }).named[0]).toBeCloseTo(0.9238, 4);
  expect(r(sure, { theta: 1.2, seen: [0] }).named[0]).toBeCloseTo(0.0131, 4);
  expect(r(mid, { theta: 1.2, seen: [0] }).named[0]).toBeLessThan(0.0005);
  // tail after rank 50 for the summer prompt
  const pm = r(mid, {}).pm;
  let tail = 0;
  for (let i = 50; i < pm.length; i++) tail += pm[i];
  expect(tail).toBeCloseTo(0.1292, 4);
  expect(1 - (1 - tail) ** 40).toBeCloseTo(0.996, 3);
  // draw: the first uniform number below the top probability returns rank 0
  const g = r(mid, { T: 0 });
  expect(draw(g, 0.99)).toBe(0);
});

test('P10.A5: widget shows the model numbers, responds to settings, draws and resets', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = root(page);
  await ready(w);
  await expect(w).toHaveAttribute('data-prompt', 'mid');
  const row0 = t(w, 'dc-row').first();
  expect(await num(row0, 'data-p')).toBeCloseTo(0.3077, 3);
  expect(await num(w, 'data-bits')).toBeCloseTo(5.222, 2);
  expect(await num(w, 'data-kept')).toBe(50257);
  // top-p 0.9 keeps 90 tokens
  await setRange(slider(w, 'Top-p'), 0.9);
  await expect(w).toHaveAttribute('data-kept', '90');
  // min-p 0.05 after top-p: 9 tokens
  await setRange(slider(w, 'Min-p'), 0.05);
  await expect(w).toHaveAttribute('data-kept', '9');
  // cut tokens carry a text label, not only a colour
  await expect(t(w, 'dc-row').nth(11)).toContainText('✕ cut');
  // temperature 0 leaves one token
  await setRange(slider(w, 'Temperature'), 0);
  await expect(w).toHaveAttribute('data-kept', '1');
  await expect(row0).toContainText('100%');
  await t(w, 'dc-reset').click();
  await expect(w).toHaveAttribute('data-kept', '50257');
  // presets
  await t(w, 'dc-preset-open').click();
  await expect(w).toHaveAttribute('data-prompt', 'open');
  await expect(t(w, 'dc-preset-open')).toHaveAttribute('aria-pressed', 'true');
  expect(await num(w, 'data-bits')).toBeCloseTo(8.769, 2);
  await t(w, 'dc-preset-sure').click();
  // repetition penalty acts on a marked token only
  await setRange(slider(w, 'Repetition'), 1.05);
  expect(await num(t(w, 'dc-row').first(), 'data-p')).toBeCloseTo(0.9916, 3);
  await t(w, 'dc-row').first().click();
  await expect(t(w, 'dc-row').first()).toHaveAttribute('aria-pressed', 'true');
  expect(await num(t(w, 'dc-row').first(), 'data-p')).toBeCloseTo(0.9238, 3);
  // seeded draws repeat
  await t(w, 'dc-reset').click();
  await t(w, 'dc-preset-mid').click();
  await t(w, 'dc-seed').fill('7');
  await t(w, 'dc-seed').dispatchEvent('change');
  await t(w, 'dc-draw-many').click();
  const a = await t(w, 'dc-result').textContent();
  await t(w, 'dc-draw-many').click();
  expect(await t(w, 'dc-result').textContent()).toBe(a);
  expect(a).toContain('1000 draws, seed 7');
  await t(w, 'dc-draw').click();
  await expect(t(w, 'dc-result')).toContainText('Seed 8');
  await expect(t(w, 'dc-draw')).toBeFocused();
  // nothing prints NaN or Infinity
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P10.A5: widget fits the screen, works by keyboard and without motion', async ({ page }) => {
  await page.goto(URL);
  const w = root(page);
  await ready(w);
  const box = await w.boundingBox();
  const vw = page.viewportSize()!.width;
  expect(box!.x + box!.width).toBeLessThanOrEqual(vw + 1);
  const sw = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(sw).toBeLessThanOrEqual(vw + 1);
  // keyboard: a slider changes with arrow keys
  const s = slider(w, 'Top-k');
  await s.focus();
  await page.keyboard.press('Home');
  await expect(w).toHaveAttribute('data-kept', '1');
  await page.keyboard.press('ArrowRight');
  await expect(w).toHaveAttribute('data-kept', '2');
  // a token row is a button that a key press toggles
  const row = t(w, 'dc-row').first();
  await row.focus();
  await page.keyboard.press('Enter');
  await expect(row).toHaveAttribute('aria-pressed', 'true');
  // Lite Mode: no transition on the bars
  await page.evaluate(() => document.documentElement.setAttribute('data-lite', 'true'));
  const tr = await w.locator('.bar i').first().evaluate((el) => getComputedStyle(el).transitionDuration);
  expect(tr).toBe('0s');
});

test('P10.A5: one update takes well under 300 ms in the page', async ({ page }) => {
  await page.goto(URL);
  const w = root(page);
  await ready(w);
  const ms = await page.evaluate(async () => {
    const s = document.querySelector('[data-testid="dc-root"] input[type="range"]') as HTMLInputElement;
    const t0 = performance.now();
    for (let i = 0; i < 10; i++) {
      s.value = String(0.2 + i * 0.1);
      s.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    }
    return (performance.now() - t0) / 10;
  });
  expect(ms).toBeLessThan(300);
});
