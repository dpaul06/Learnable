import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const URL = '/neural-networks/the-training-recipe-and-debugging/';
const MDX = 'src/content/lessons/neural-networks/the-training-recipe-and-debugging/index.mdx';
const FIXTURE = 'src/widgets/neural-networks/lossCurves.json';
const KEYS = ['healthy', 'low_lr', 'high_lr', 'overfit', 'underfit', 'dropout', 'plateau', 'noisy'];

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
  const w = page.locator('[data-testid="lg-root"]');
  await ready(w);
  return w;
}
const t = (w: Locator, id: string) => w.locator(`[data-testid="${id}"]`);

test('P4.22 fixture: the curves equal the NumPy reference script and the lesson cell uses the same code', () => {
  const fixture = JSON.parse(readFileSync(FIXTURE, 'utf8'));
  const expected = JSON.parse(readFileSync('tests/data/P4.22-expected.json', 'utf8'));
  expect(fixture).toEqual(expected);
  expect(Object.keys(fixture.curves)).toEqual(KEYS);
  for (const k of KEYS) {
    expect(fixture.curves[k].train.length).toBe(81);
    expect(fixture.curves[k].val.length).toBe(81);
  }
  // regenerate with the script when NumPy is available (the CI runner may not have it)
  let numpy = true;
  try { execFileSync('python3', ['-I', '-c', 'import numpy']); } catch { numpy = false; }
  if (numpy) {
    const out = join(mkdtempSync(join(tmpdir(), 'p422-')), 'out.json');
    execFileSync('python3', ['tests/data/P4.22-reference.py', out]);
    const fresh = JSON.parse(readFileSync(out, 'utf8'));
    for (const k of KEYS) {
      fresh.curves[k].train.forEach((v: number, i: number) => expect(Math.abs(v - fixture.curves[k].train[i])).toBeLessThan(1.5e-3));
      fresh.curves[k].val.forEach((v: number, i: number) => expect(Math.abs(v - fixture.curves[k].val[i])).toBeLessThan(1.5e-3));
    }
  }
  // the lesson's code cell carries the shared block of the reference script word for word
  const ref = readFileSync('tests/data/P4.22-reference.py', 'utf8');
  const shared = ref.split('# --- shared: begin\n')[1].split('# --- shared: end')[0].trim();
  expect(readFileSync(MDX, 'utf8')).toContain(shared);
});

test('P4.22 facts quoted in the lesson match the fixture', () => {
  const c = JSON.parse(readFileSync(FIXTURE, 'utf8')).curves;
  const last = (a: number[]) => a[a.length - 1];
  expect(last(c.healthy.train)).toBeCloseTo(0.074, 3);
  expect(last(c.healthy.val)).toBeCloseTo(0.124, 3);
  expect(last(c.low_lr.train)).toBeCloseTo(0.677, 3);
  expect(Math.max(...c.high_lr.train)).toBeCloseTo(5.531, 3);
  expect(Math.max(...c.high_lr.val)).toBeCloseTo(5.855, 3);
  expect(last(c.high_lr.val)).toBeCloseTo(1.139, 3);
  const best = Math.min(...c.overfit.val);
  expect(best).toBeCloseTo(0.602, 3);
  expect(c.overfit.val.indexOf(best) * 5).toBe(35);
  expect(last(c.overfit.val)).toBeCloseTo(0.855, 3);
  expect(last(c.underfit.train)).toBeCloseTo(0.688, 3);
  expect(last(c.dropout.train)).toBeCloseTo(0.481, 3);
  expect(last(c.dropout.val)).toBeCloseTo(0.36, 3);
  expect(c.plateau.train.findIndex((v: number) => v < 0.65) * 5).toBe(120);
  expect(Math.max(...c.noisy.train)).toBeCloseTo(1.11, 3);
  expect(last(c.noisy.val)).toBeCloseTo(0.365, 3);
});

test('P4.22 gallery: explore mode opens and closes diagnoses, with links', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await expect(w).toHaveAttribute('data-open', '');
  const card = t(w, 'lg-card-overfit');
  await expect(card).toHaveAttribute('aria-pressed', 'false');
  await expect(card).toContainText('What does this curve say?');
  await expect(card).not.toContainText('Overfitting');
  await expect(card).not.toHaveAttribute('aria-controls', /./);
  await card.click();
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await expect(card).toHaveAttribute('aria-controls', 'lg-d-overfit');
  await expect(w.locator('#lg-d-overfit')).toBeVisible();
  await expect(card).toContainText('Overfitting');
  await expect(t(w, 'lg-detail-overfit')).toContainText('step 35');
  await expect(t(w, 'lg-detail-overfit').locator('a').first()).toHaveAttribute('href', /regularization-for-neural-nets/);
  await card.click();
  await expect(w).toHaveAttribute('data-open', '');
  await t(w, 'lg-all').click();
  await expect(w).toHaveAttribute('data-open', KEYS.join(','));
  await t(w, 'lg-all').click();
  await expect(w).toHaveAttribute('data-open', '');
  expect(await w.innerText()).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P4.22 gallery: keyboard opens a diagnosis', async ({ page }) => {
  const w = await open(page);
  const card = t(w, 'lg-card-noisy');
  await card.focus();
  await page.keyboard.press('Enter');
  await expect(card).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Space');
  await expect(card).toHaveAttribute('aria-pressed', 'false');
});

test('P4.22 gallery: quiz mode shuffles, scores, and keeps focus on a usable control', async ({ page }) => {
  const errors = watchErrors(page);
  const w = await open(page);
  await t(w, 'lg-mode-quiz').click();
  await expect(w).toHaveAttribute('data-mode', 'quiz');
  const seen: string[] = [];
  let right = 0;
  for (let i = 0; i < 8; i++) {
    const key = (await w.getAttribute('data-quiz-key'))!;
    expect(KEYS).toContain(key);
    seen.push(key);
    expect(await t(w, 'lg-quiz').locator('[data-testid^="lg-opt-"]').count()).toBe(4);
    if (i % 2 === 0) { await t(w, `lg-opt-${key}`).click(); right++; }
    else {
      const wrong = KEYS.find((k) => k !== key && true)!;
      const opts = await t(w, 'lg-quiz').locator('[data-testid^="lg-opt-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')!.slice(7)));
      await t(w, `lg-opt-${opts.find((o) => o !== key) ?? wrong}`).click();
    }
    await expect(t(w, 'lg-feedback')).toBeVisible();
    await expect(t(w, 'lg-next')).toBeFocused();
    await expect(w).toHaveAttribute('data-score', String(right));
    await expect(t(w, 'lg-live')).toContainText('Score');
    await t(w, 'lg-next').click();
    // focus moves to the next question heading, or to the final score
    await expect(t(w, i < 7 ? 'lg-qhead' : 'lg-final')).toBeFocused();
  }
  expect(new Set(seen).size).toBe(8);
  await expect(t(w, 'lg-final')).toContainText(`${right} of 8`);
  await expect(t(w, 'lg-live')).toContainText(`${right} of 8`);
  await t(w, 'lg-reshuffle').first().click();
  await expect(t(w, 'lg-qhead')).toBeFocused();
  await expect(w).toHaveAttribute('data-answered', '0');
  expect(errors).toEqual([]);
});

test('P4.22 gallery: fits 360 px without sideways scrolling and uses dashed validation lines', async ({ page }) => {
  const w = await open(page);
  const box = await w.boundingBox();
  const vw = page.viewportSize()!.width;
  expect(box!.width).toBeLessThanOrEqual(vw);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const dash = await w.locator('path.val').first().evaluate((el) => getComputedStyle(el).strokeDasharray);
  expect(dash).not.toBe('none');
});
