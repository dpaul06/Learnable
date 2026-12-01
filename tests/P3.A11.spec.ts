import { test, expect, type Page, type Locator } from '@playwright/test';
import { compute, percentile, fitScaler, TRAIN } from '../src/widgets/ml/featuresScalingFns';
import { SCENARIOS, KINDS } from '../src/widgets/ml/featuresLeakData';

const URL = '/ml/core-concepts/features-scaling-and-data-leakage/';

/** Scroll a widget into view and wait until its JavaScript has loaded (Astro removes `ssr` from the island). */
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

test('P3.A11: the scaling functions equal the NumPy values of the lesson', () => {
  // NumPy percentile rule on the column 2,4,4,4,5,5,7,9: quartiles 4 and 5.5, median 4.5
  const col = [2, 4, 4, 4, 5, 5, 7, 9];
  expect(percentile(col, 25)).toBeCloseTo(4, 12);
  expect(percentile(col, 50)).toBeCloseTo(4.5, 12);
  expect(percentile(col, 75)).toBeCloseTo(5.5, 12);

  const expected: Record<string, number[]> = {
    raw: [501.2, 10000.0, 30000, 20000, 70000],
    standard: [2.834, 0.337, 1.894, 0.921, 3.168],
    minmax: [1.029, 0.115, 0.676, 0.324, 1.112],
    robust: [1.842, 0.343, 1.464, 0.798, 2.766],
  };
  for (const kind of ['raw', 'standard', 'minmax', 'robust'] as const) {
    const r = compute(kind);
    r.rows.forEach((row, i) => expect(row.d).toBeCloseTo(expected[kind][i], kind === 'raw' ? 0 : 3));
    expect(r.nearest.name).toBe(kind === 'raw' ? 'Bob' : 'Carol');
  }
  const std = fitScaler('standard', TRAIN);
  expect(std.center[0]).toBeCloseTo(43.2, 9);
  expect(std.scale[0]).toBeCloseTo(12.3515, 3);
  expect(std.center[1]).toBeCloseTo(68100, 6);
  expect(std.scale[1]).toBeCloseTo(30535.8805, 3);
});

test('P3.A11: the puzzles have defensible, balanced answers', () => {
  expect(SCENARIOS.length).toBe(8);
  const count = (k: string) => SCENARIOS.filter((s) => s.answer === k).length;
  expect(count('none')).toBe(2);
  expect(count('target')).toBe(2);
  expect(count('contam')).toBe(3);
  expect(count('time')).toBe(1);
  expect(KINDS.length).toBe(4);
  for (const s of SCENARIOS) expect(s.explain.length).toBeGreaterThan(60);
});

test('P3.A11: the scaling widget shows raw and scaled neighbours, fitted on the training rows', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.fsd-widget');
  await ready(w);
  await expect(t(w, 'fsd-status')).toContainText('Bob');
  await expect(t(w, 'fsd-d-Bob')).toContainText('501.2');
  await expect(t(w, 'fsd-d-Carol')).toContainText('10,000');
  await expect(t(w, 'fsd-query')).toContainText('25');

  await w.getByText('Standardized', { exact: true }).click();
  await expect(t(w, 'fsd-status')).toContainText('Carol');
  await expect(t(w, 'fsd-d-Carol')).toContainText('0.34');
  await expect(t(w, 'fsd-learned')).toContainText('43.2');
  await expect(t(w, 'fsd-query')).toContainText('−1.47');

  await w.getByText('Min–max', { exact: true }).click();
  await expect(t(w, 'fsd-status')).toContainText('Carol');
  await expect(t(w, 'fsd-d-Bob')).toContainText('1.03');

  await w.getByText('Robust', { exact: true }).click();
  await expect(t(w, 'fsd-d-Finn')).toContainText('2.77');

  // no NaN or Infinity anywhere in the widget
  const text = await w.innerText();
  expect(text).not.toMatch(/NaN|Infinity/);
  expect(errors).toEqual([]);
});

test('P3.A11: the scaling widget works by keyboard (arrow keys move through the radio group)', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('.fsd-widget');
  await ready(w);
  await t(w, 'fsd-kind-raw').focus();
  await page.keyboard.press('ArrowRight');
  await expect(t(w, 'fsd-kind-standard')).toBeChecked();
  await expect(t(w, 'fsd-note')).toContainText('training mean');
});

test('P3.A11: the puzzles lock an answer, explain it, keep a score, and can be reset', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.slp-widget');
  await ready(w);
  await expect(t(w, 'slp-title')).toContainText('Scenario 1 of 8');
  await expect(t(w, 'slp-score')).toContainText('Answered 0 of 8. Correct: 0.');

  // scenario 1 is a target leak: a wrong answer first
  await t(w, 'slp-opt-none').click();
  await expect(t(w, 'slp-result')).toContainText('Not quite');
  await expect(t(w, 'slp-result')).toContainText('Target leak');
  // the answer is locked: a second click changes nothing
  await t(w, 'slp-opt-target').click({ force: true });
  await expect(t(w, 'slp-result')).toContainText('Not quite');
  await expect(t(w, 'slp-score')).toContainText('Answered 1 of 8. Correct: 0.');
  await expect(t(w, 'slp-chip-0')).toContainText('✗');

  // answer all the others correctly with the keyboard-reachable buttons
  for (let i = 1; i < SCENARIOS.length; i++) {
    await t(w, 'slp-next').click();
    await expect(t(w, 'slp-title')).toContainText(`Scenario ${i + 1} of 8`);
    await t(w, `slp-opt-${SCENARIOS[i].answer}`).click();
    await expect(t(w, 'slp-result')).toContainText('Correct');
    await expect(t(w, `slp-chip-${i}`)).toContainText('✓');
  }
  await expect(t(w, 'slp-score')).toContainText('Answered 8 of 8. Correct: 7.');
  await expect(t(w, 'slp-next')).toBeDisabled();

  // jump back with a chip, then start over
  await t(w, 'slp-chip-2').click();
  await expect(t(w, 'slp-title')).toContainText('Scenario 3 of 8');
  await t(w, 'slp-reset').click();
  await expect(t(w, 'slp-score')).toContainText('Answered 0 of 8. Correct: 0.');
  await expect(t(w, 'slp-title')).toContainText('Scenario 1 of 8');
  expect(errors).toEqual([]);
});

test('P3.A11: the puzzle options are real buttons that a keyboard can reach and press', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('.slp-widget');
  await ready(w);
  await t(w, 'slp-opt-target').focus();
  await page.keyboard.press('Enter');
  await expect(t(w, 'slp-result')).toContainText('Correct');
  await expect(t(w, 'slp-opt-target')).toHaveAttribute('aria-pressed', 'true');
  await expect(t(w, 'slp-opt-none')).toHaveAttribute('aria-disabled', 'true');
});

test('P3.A11: nothing is wider than the screen, and both widgets fit', async ({ page }) => {
  await page.goto(URL);
  for (const sel of ['.fsd-widget', '.slp-widget']) await ready(page.locator(sel));
  const vw = page.viewportSize()!.width;
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vw);
  for (const sel of ['.fsd-widget', '.slp-widget']) {
    const box = await page.locator(sel).boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(vw + 0.5);
    // no element inside overflows the widget horizontally
    const overflow = await page.locator(sel).evaluate((el) => {
      const r = el.getBoundingClientRect();
      return Array.from(el.querySelectorAll('*')).filter((c) => c.getBoundingClientRect().right > r.right + 1).length;
    });
    expect(overflow).toBe(0);
  }
});
