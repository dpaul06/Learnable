import { test, expect, type Page, type Locator } from '@playwright/test';
import { HIST_DATA, HIST_WIDTHS, MAX_POINTS, PRESETS, histCounts, histFacts, quantileSorted, summarize } from '../src/widgets/probability/descStats';

const URL = '/math/probability/descriptive-statistics-and-visualization/';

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

const num = async (l: Locator) => Number((await l.textContent())!.replace('−', '-').replace('+', ''));

async function openOmm(page: Page, preset?: string) {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.widget.omm');
  await ready(w);
  if (preset) await w.getByRole('button', { name: preset, exact: true }).click();
  return { w, errors };
}
async function openBins(page: Page) {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.widget.binw');
  await ready(w);
  return { w, errors };
}

/** Nothing in the widget may be wider than the widget, and in every SVG the text must stay inside and not overlap. */
async function checkFits(w: Locator, label = '') {
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth), 'widget wider than its box').toBeLessThanOrEqual(0);
  const bad = await w.evaluate((root) => {
    const out: string[] = [];
    for (const s of root.querySelectorAll('svg')) {
      const svg = s.getBoundingClientRect();
      const boxes = [...s.querySelectorAll('text')]
        .filter((t) => (t.textContent ?? '').trim())
        .map((t) => ({ s: (t.textContent ?? '').trim(), r: t.getBoundingClientRect() }));
      for (const b of boxes) if (b.r.left < svg.left - 1 || b.r.right > svg.right + 1) out.push(`outside: ${b.s}`);
      for (let i = 0; i < boxes.length; i++)
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i].r, c = boxes[j].r;
          if (a.left < c.right - 0.5 && c.left < a.right - 0.5 && a.top < c.bottom - 0.5 && c.top < a.bottom - 0.5) out.push(`overlap: ${boxes[i].s} / ${boxes[j].s}`);
        }
      // dots must stay inside the picture
      for (const c of s.querySelectorAll('circle.vis')) {
        const r = c.getBoundingClientRect();
        if (r.left < svg.left - 1 || r.right > svg.right + 1 || r.top < svg.top - 1 || r.bottom > svg.bottom + 1) out.push('dot outside');
      }
    }
    return out;
  });
  expect(bad, label).toEqual([]);
}

test('P1.D12 lesson loads, fits the screen, and sits at the expected URL', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  await expect(page.locator('h1')).toContainText('Descriptive statistics and visualization');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await ready(page.locator('.widget.omm'));
  await ready(page.locator('.widget.binw'));
  expect(errors).toEqual([]);
});

// ------------------------------------------------------------------------------------------------------------ the model

test('P1.D12 model: quantiles, summary of the seven values, conventions, and the histogram counts', () => {
  const s = [1, 2, 3, 4];
  expect(quantileSorted(s, 0.25)).toBeCloseTo(1.75, 12);
  expect(quantileSorted(s, 0.5)).toBe(2.5);
  const seven = summarize([30, 2, 3, 3, 5, 7, 8]);
  expect(seven.mean).toBeCloseTo(58 / 7, 12);
  expect(seven.median).toBe(5);
  expect(seven.sd).toBeCloseTo(9.8271, 3);
  expect([seven.q1, seven.q3, seven.iqr, seven.mad]).toEqual([3, 7.5, 4.5, 2]);
  expect([seven.fenceLo, seven.fenceHi]).toEqual([-3.75, 14.25]);
  expect(seven.whiskerLo).toBe(2);
  expect(seven.whiskerHi).toBe(8);
  expect(seven.outliers).toEqual([30]);
  for (const w of HIST_WIDTHS) expect(histCounts(HIST_DATA, w).reduce((a, b) => a + b, 0)).toBe(60);
  expect(histCounts(HIST_DATA, 5)).toEqual([0, 0, 1, 7, 13, 7, 0, 0, 3, 8, 7, 11, 2, 1, 0, 0]);
  expect(histFacts(histCounts(HIST_DATA, 16)).innerEmpty).toBe(0);
  for (const w of [4, 5, 8, 10]) expect(histFacts(histCounts(HIST_DATA, w)).innerEmpty).toBeGreaterThan(0);
  // the max |z| bound (n - 1) / sqrt(n)
  const typo = [50, 51, 49, 50, 52, 48, 50, 51, 49, 1000];
  const m = typo.reduce((a, b) => a + b) / 10;
  const sd = Math.sqrt(typo.reduce((a, b) => a + (b - m) ** 2, 0) / 9);
  expect((1000 - m) / sd).toBeLessThanOrEqual(9 / Math.sqrt(10) + 1e-12);
  // counterexample: right tail and mean below the median
  const ce = summarize([0, 0, 0, 3, 3, 3, 10]);
  expect(ce.mean).toBeLessThan(ce.median);
});

// ------------------------------------------------------------------------------------------------------------ the outlier widget

for (const p of PRESETS) {
  test(`P1.D12 outlier widget: the readouts of "${p.name}" match the model`, async ({ page }) => {
    const { w } = await openOmm(page, p.name);
    const s = summarize(p.values);
    const r = (n: number) => Math.round(n * 100) / 100;
    expect(await num(w.getByTestId('n'))).toBe(20);
    expect(await num(w.getByTestId('mean'))).toBeCloseTo(r(s.mean), 2);
    expect(await num(w.getByTestId('median'))).toBeCloseTo(r(s.median), 2);
    expect(await num(w.getByTestId('sd'))).toBeCloseTo(r(s.sd), 2);
    expect(await num(w.getByTestId('iqr'))).toBeCloseTo(r(s.iqr), 2);
    expect(await num(w.getByTestId('mad'))).toBeCloseTo(r(s.mad), 2);
    expect(await num(w.getByTestId('nout'))).toBe(s.outliers.length);
    await expect(w.getByTestId('status')).toContainText('Start:');
  });

  test(`P1.D12 outlier widget: adding outliers to "${p.name}" gives the model's numbers, and the mean moves more`, async ({ page }) => {
    const { w } = await openOmm(page, p.name);
    const add = w.getByTestId('add');
    const vals = [...p.values];
    for (let k = 1; k <= 3; k++) {
      await add.click();
      vals.push(p.outlierAt);
      const s = summarize(vals);
      expect(await num(w.getByTestId('n'))).toBe(20 + k);
      expect(await num(w.getByTestId('mean'))).toBeCloseTo(Math.round(s.mean * 100) / 100, 2);
      expect(await num(w.getByTestId('median'))).toBeCloseTo(Math.round(s.median * 100) / 100, 2);
      expect(await num(w.getByTestId('nout'))).toBe(s.outliers.length);
      await expect(w.getByTestId('status')).toContainText('Since the start');
    }
    const s0 = summarize(p.values), s3 = summarize(vals);
    // the median can jump when it sits in a gap (two groups), so the claim is for the other three data sets
    if (p.key !== 'bimodal') expect(Math.abs(s3.mean - s0.mean)).toBeGreaterThan(Math.abs(s3.median - s0.median));
    await w.getByTestId('reset').click();
    expect(await num(w.getByTestId('n'))).toBe(20);
    await expect(w.getByTestId('status')).toContainText('Start:');
  });
}

test('P1.D12 outlier widget: fixing the typo by the buttons gives mean 35.45 and sd 12.04', async ({ page }) => {
  const { w } = await openOmm(page, 'One typo');
  expect(await num(w.getByTestId('selval'))).toBe(120);
  for (let i = 0; i < 10; i++) await w.getByRole('button', { name: 'Move the selected point 10 to the left' }).click();
  expect(await num(w.getByTestId('selval'))).toBe(20);
  expect(await num(w.getByTestId('mean'))).toBeCloseTo(35.45, 2);
  expect(await num(w.getByTestId('sd'))).toBeCloseTo(12.04, 2);
  expect(await num(w.getByTestId('nout'))).toBe(0);
});

test('P1.D12 outlier widget: the keyboard moves the selected dot (arrows 1, Page 10, Home and End)', async ({ page }) => {
  const { w } = await openOmm(page);
  const sel = w.locator('g.dot.sel');
  await sel.focus();
  const v0 = await num(w.getByTestId('selval'));
  await page.keyboard.press('ArrowLeft');
  expect(await num(w.getByTestId('selval'))).toBe(v0 - 1);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect(await num(w.getByTestId('selval'))).toBe(v0 + 1);
  await page.keyboard.press('PageUp');
  expect(await num(w.getByTestId('selval'))).toBe(v0 + 11);
  await page.keyboard.press('End');
  expect(await num(w.getByTestId('selval'))).toBe(100);
  await page.keyboard.press('Home');
  expect(await num(w.getByTestId('selval'))).toBe(0);
  // the status is a text answer, and the aria value of the focused dot follows
  await expect(w.locator('g.dot.sel')).toHaveAttribute('aria-valuenow', '0');
  // Delete removes it
  await page.keyboard.press('Delete');
  expect(await num(w.getByTestId('n'))).toBe(19);
});

test('P1.D12 outlier widget: dragging a dot with the pointer changes its value, and selecting neighbours works', async ({ page }) => {
  const { w } = await openOmm(page);
  const chart = w.getByTestId('chart');
  const sel = w.locator('g.dot.sel circle.vis');
  const b = (await sel.boundingBox())!;
  const c = (await chart.boundingBox())!;
  const before = await num(w.getByTestId('selval'));
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(c.x + c.width * 0.2, b.y + b.height / 2, { steps: 6 });
  await page.mouse.up();
  const after = await num(w.getByTestId('selval'));
  expect(after).toBeLessThan(before - 5);
  expect(await num(w.getByTestId('n'))).toBe(20);
  // the neighbour buttons walk through the sorted values
  await w.getByRole('button', { name: 'Select the one to its right' }).click();
  expect(await num(w.getByTestId('selval'))).toBeGreaterThanOrEqual(after);
  await w.getByRole('button', { name: 'Select the one to its left' }).click();
  expect(await num(w.getByTestId('selval'))).toBe(after);
});

test('P1.D12 outlier widget: the cap of 30 points and the floor of 5 are respected', async ({ page }) => {
  const { w } = await openOmm(page);
  const add = w.getByTestId('add');
  for (let i = 0; i < 12; i++) if (await add.isEnabled()) await add.click();
  expect(await num(w.getByTestId('n'))).toBe(MAX_POINTS);
  await expect(add).toBeDisabled();
  const rem = w.getByTestId('remove');
  for (let i = 0; i < 40; i++) if (await rem.isEnabled()) await rem.click();
  expect(await num(w.getByTestId('n'))).toBe(5);
  await expect(rem).toBeDisabled();
  await checkFits(w, 'five points');
});

test('P1.D12 outlier widget: Lite Mode changes nothing, and nothing overflows or overlaps at any stage', async ({ page }) => {
  const { w, errors } = await openOmm(page);
  await page.evaluate(() => {
    document.documentElement.dataset.lite = 'true';
    window.dispatchEvent(new Event('lml-lite-change'));
  });
  for (const p of PRESETS) {
    await w.getByRole('button', { name: p.name, exact: true }).click();
    await checkFits(w, `${p.name}: start`);
    for (let k = 0; k < 4; k++) {
      await w.getByTestId('add').click();
      await checkFits(w, `${p.name}: after ${k + 1} outliers`);
    }
    // push the selected dot to both ends: labels must stay inside
    await w.locator('g.dot.sel').focus();
    await page.keyboard.press('Home');
    await checkFits(w, `${p.name}: low end`);
    await page.keyboard.press('End');
    await checkFits(w, `${p.name}: high end`);
  }
  expect(errors).toEqual([]);
});

// ------------------------------------------------------------------------------------------------------------ the histogram widget

test('P1.D12 histogram: the slider changes only the bin width; counts add up to 60 and match the model', async ({ page }) => {
  const { w } = await openBins(page);
  const slider = w.getByTestId('slider');
  for (let i = 0; i < HIST_WIDTHS.length; i++) {
    await slider.fill(String(i));
    const f = histFacts(histCounts(HIST_DATA, HIST_WIDTHS[i]));
    expect(await num(w.getByTestId('rw'))).toBe(HIST_WIDTHS[i]);
    expect(await num(w.getByTestId('bars'))).toBe(f.bins);
    expect(await num(w.getByTestId('tallest'))).toBe(f.tallest);
    expect(await num(w.getByTestId('empty'))).toBe(f.empty);
    await checkFits(w, `width ${HIST_WIDTHS[i]}`);
  }
  await slider.fill('0');
  await expect(w.getByTestId('status')).toContainText('jagged');
  await slider.fill('2');
  await expect(w.getByTestId('status')).toContainText('Several stretches');
  await slider.fill('3');
  await expect(w.getByTestId('status')).toContainText('two clusters');
  await slider.fill('7');
  await expect(w.getByTestId('status')).toContainText('no empty bar is left');
  await slider.fill('9');
  await expect(w.getByTestId('status')).toContainText('shape is gone');
  // the keyboard works on the slider
  await slider.focus();
  await page.keyboard.press('ArrowLeft');
  expect(await num(w.getByTestId('rw'))).toBe(40);
});
