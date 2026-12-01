import { test, expect, type Page, type Locator } from '@playwright/test';
import {
  BASE, CI_ROWS, K_MAX, M, N_STEPS, binomQuantile, coverageExact, deltaOf, drawIntervals, gapHistogram, nForPower, plotHalf, simulate,
  theoryAny, theoryReject, waldInterval,
} from '../src/widgets/probability/fooledModel';

const URL = '/math/probability/statistical-thinking-for-ml/';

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

const num = async (l: Locator) => Number((await l.textContent())!.replace('−', '-').replace('%', '').replace('±', '').replace('+', '').trim());

async function openFool(page: Page) {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.widget.fool');
  await ready(w);
  return { w, errors };
}
async function openCov(page: Page) {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.widget.cov');
  await ready(w);
  return { w, errors };
}

/** Nothing in the widget may be wider than the widget, and in every SVG the text must stay inside and not overlap. */
async function checkFits(w: Locator, label = '') {
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth), `widget wider than its box ${label}`).toBeLessThanOrEqual(0);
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
      // drawn marks must stay inside the picture
      for (const m of s.querySelectorAll('rect.bar, rect.flag, rect.cell, path.diamond')) {
        const r = m.getBoundingClientRect();
        if (r.left < svg.left - 1 || r.right > svg.right + 1) out.push(`mark outside: ${m.getAttribute('class')}`);
      }
    }
    return out;
  });
  expect(bad, label).toEqual([]);
}

test('P1.D13 lesson loads, fits the screen, and sits at the expected URL', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  await expect(page.locator('h1')).toContainText('Statistical thinking for ML');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await ready(page.locator('.widget.fool'));
  await ready(page.locator('.widget.cov'));
  expect(errors).toEqual([]);
});

test('P1.D13 opened Go-deeper boxes and tabs do not widen the page', async ({ page }) => {
  await page.goto(URL);
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => ((d as HTMLDetailsElement).open = true)));
  for (const name of ['Math', 'Code']) {
    const tab = page.getByRole('tab', { name, exact: true });
    if (await tab.count()) await tab.first().click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), name).toBeLessThanOrEqual(0);
  }
});

// ------------------------------------------------------------------------------------------------------------ the model

test('P1.D13 model: Gaussian theory matches the numbers in the lesson', () => {
  expect(theoryReject(1000, 0)).toBeCloseTo(0.05, 3);
  expect(theoryReject(10000, 0)).toBeCloseTo(0.05, 3);
  expect(theoryReject(1000, 0.02)).toBeCloseTo(0.207, 3);
  expect(theoryReject(5000, 0.02)).toBeCloseTo(0.722, 3);
  expect(theoryReject(10000, 0.02)).toBeCloseTo(0.95, 2);
  expect(theoryReject(10000, 0.01)).toBeCloseTo(0.431, 3);
  expect(theoryReject(100, 0.02)).toBeCloseTo(0.065, 3);
  for (const [k, v] of [[1, 0.05], [5, 0.226], [20, 0.642]] as const) expect(theoryAny(0.05, k)).toBeCloseTo(v, 3);
  expect(theoryAny(0.05, 100)).toBeCloseTo(0.994, 3);
  // P1.D8: 6604 examples per model make a one point gap 1.96 standard errors; for 80 percent power about 13,500
  expect(1.96 ** 2 * (0.09 + 0.0819) / 0.01 ** 2).toBeCloseTo(6603.7, 1);
  expect(nForPower(0.9, 0.91, 0.8416212)).toBeCloseTo(13492.6, 0);
  expect(deltaOf(10)).toBe(0.05);
  expect(deltaOf(1)).toBe(0.005);
});

test('P1.D13 model: exact binomial draws, reproducible seeds, and simulated shares near theory', () => {
  const xs: number[] = [];
  for (let i = 0; i < 20000; i++) xs.push(binomQuantile(1000, 0.8, (i + 0.5) / 20000));
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  expect(m).toBeCloseTo(800, 0);
  expect(Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length)).toBeCloseTo(Math.sqrt(160), 0);
  expect(binomQuantile(100, 0.8, 0.5)).toBe(80);

  const a = simulate(7, 1000, 5, 0);
  const b = simulate(7, 1000, 5, 0);
  expect(Array.from(a.diffs)).toEqual(Array.from(b.diffs));
  expect(Array.from(a.sig)).toEqual(Array.from(b.sig));
  expect(Array.from(simulate(8, 1000, 5, 0).diffs)).not.toEqual(Array.from(a.diffs));

  // 1000 studies: a share near q is within about 4 binomial standard errors of theory
  for (const [n, k, d] of [[1000, 1, 0], [1000, 20, 0], [100, 20, 0], [10000, 5, 0], [1000, 1, 0.02], [5000, 1, 0.02]] as const) {
    const s = simulate(7, n, k, d);
    const th = theoryReject(n, d);
    const tol = 4 * Math.sqrt((th * (1 - th)) / (M * k));
    expect(Math.abs(s.perComparison - th), `per comparison n=${n} k=${k} d=${d}`).toBeLessThan(Math.max(tol, 0.01));
    const any = theoryAny(th, k);
    expect(Math.abs(s.anyStudy - any), `any n=${n} k=${k} d=${d}`).toBeLessThan(4 * Math.sqrt((any * (1 - any)) / M) + 0.005);
    expect(s.meanCount).toBeCloseTo(s.perComparison * k, 10);
  }

  // the same uniform draws are used for every gap, so a larger true gap moves every observed gap up (or leaves it)
  const lo = simulate(7, 1000, 1, 0).diffs;
  const hi = simulate(7, 1000, 1, 0.03).diffs;
  for (let i = 0; i < M; i++) expect(hi[i]).toBeGreaterThanOrEqual(lo[i] - 1e-12);
  expect(N_STEPS[0]).toBe(100);
  expect(K_MAX).toBe(20);
});

test('P1.D13 model: the histogram keeps every study, the flagged counts match the flags, and the picture holds the data', () => {
  for (const [n, d] of [[100, 0], [1000, 0.02], [10000, 0.05], [200, 0.01]] as const) {
    const s = simulate(7, n, 1, d);
    const h = gapHistogram(s, plotHalf(n, d));
    const inside = h.plain.reduce((x, y) => x + y, 0) + h.flagged.reduce((x, y) => x + y, 0);
    expect(inside + h.outside).toBe(M);
    expect(h.outside).toBeLessThan(10);
    let flagged = 0;
    for (let i = 0; i < M; i++) flagged += s.sig[i * K_MAX];
    expect(h.flagged.reduce((x, y) => x + y, 0) + 0).toBeLessThanOrEqual(flagged);
    expect(Math.round(h.width * n) % 2).toBe(1); // odd multiple of 1/n
  }
  expect(BASE).toBe(0.8);
});

test('P1.D13 model: confidence intervals, exact coverage, and the numbers quoted in the lesson', () => {
  const [lo, hi] = waldInterval(842, 1000);
  expect(lo).toBeCloseTo(0.8194, 3);
  expect(hi).toBeCloseTo(0.8646, 3);
  const [l19, h19] = waldInterval(19, 20);
  expect(l19).toBeCloseTo(0.8545, 3);
  expect(h19).toBeCloseTo(1.0455, 3);
  expect(waldInterval(20, 20)).toEqual([1, 1]);
  expect(coverageExact(0.8, 20)).toBeCloseTo(0.9208, 3);
  expect(coverageExact(0.8, 1000)).toBeCloseTo(0.9467, 3);
  expect(coverageExact(0.8, 200)).toBeCloseTo(0.9412, 3);
  expect(coverageExact(0.95, 20)).toBeCloseTo(0.6389, 3);
  expect(coverageExact(0.95, 1000)).toBeCloseTo(0.9417, 3);
  const a = drawIntervals(3, 0.8, 200);
  const b = drawIntervals(3, 0.8, 200);
  expect(a).toEqual(b);
  expect(a.length).toBe(CI_ROWS);
  expect(drawIntervals(4, 0.8, 200)).not.toEqual(a);
  // long run: the share of covering intervals over many draws is close to the exact value
  let hits = 0, tot = 0;
  for (let s = 0; s < 60; s++) for (const r of drawIntervals(s, 0.8, 200)) { hits += r.covers ? 1 : 0; tot++; }
  expect(Math.abs(hits / tot - coverageExact(0.8, 200))).toBeLessThan(0.02);
});

// ------------------------------------------------------------------------------------------------------------ the simulator widget

test('P1.D13 simulator: defaults, readouts and status match the model', async ({ page }) => {
  const { w, errors } = await openFool(page);
  const s = simulate(7, 1000, 1, 0);
  await expect(w.getByTestId('n')).toHaveText('1000');
  expect(await num(w.getByTestId('per-sim'))).toBeCloseTo(Math.round(s.perComparison * 1000) / 10, 1);
  expect(await num(w.getByTestId('per-theory'))).toBeCloseTo(5, 1);
  expect(await num(w.getByTestId('any-theory'))).toBeCloseTo(5, 1);
  expect(await num(w.getByTestId('seed'))).toBe(7);
  await expect(w.getByTestId('status')).toContainText('Same true accuracy');
  await expect(w.getByTestId('status')).toContainText('false alarm');
  expect(await num(w.getByTestId('cut'))).toBeCloseTo(3.5, 1);
  let first = 0;
  for (let i = 0; i < 50; i++) first += s.sig[i * K_MAX] ? 1 : 0;
  expect(await num(w.getByTestId('strip-count'))).toBe(first);
  expect(errors).toEqual([]);
});

test('P1.D13 simulator: twenty comparisons give about 64 percent, and the readouts follow the model', async ({ page }) => {
  const { w } = await openFool(page);
  await w.getByRole('button', { name: '20', exact: true }).click();
  const s = simulate(7, 1000, 20, 0);
  expect(await num(w.getByTestId('any-theory'))).toBeCloseTo(64.1, 1);
  expect(await num(w.getByTestId('any-sim'))).toBeCloseTo(Math.round(s.anyStudy * 1000) / 10, 1);
  expect(await num(w.getByTestId('mean-theory'))).toBeCloseTo(1.0, 1);
  expect(await num(w.getByTestId('mean-sim'))).toBeCloseTo(Math.round(s.meanCount * 100) / 100, 2);
  expect(await num(w.getByTestId('per-sim'))).toBeCloseTo(Math.round(s.perComparison * 1000) / 10, 1);
  await w.getByRole('button', { name: '5', exact: true }).click();
  expect(await num(w.getByTestId('any-theory'))).toBeCloseTo(22.6, 1);
});

test('P1.D13 simulator: a real gap shows power, misses and the n slider, by keyboard', async ({ page }) => {
  const { w } = await openFool(page);
  const dSlider = w.getByTestId('delta-slider');
  await dSlider.focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight'); // +2 points
  await expect(w.getByTestId('delta')).toContainText('+2 points');
  expect(await num(w.getByTestId('per-theory'))).toBeCloseTo(20.7, 1);
  await expect(w.getByTestId('status')).toContainText('B is truly 2 points better');
  await expect(w.getByTestId('status')).toContainText('type II');
  const nSlider = w.getByTestId('n-slider');
  await nSlider.focus();
  await page.keyboard.press('End');
  await expect(w.getByTestId('n')).toHaveText('10000');
  expect(await num(w.getByTestId('per-theory'))).toBeCloseTo(95.0, 0);
  const s = simulate(7, 10000, 1, 0.02);
  expect(await num(w.getByTestId('per-sim'))).toBeCloseTo(Math.round(s.perComparison * 1000) / 10, 1);
  await page.keyboard.press('Home');
  await expect(w.getByTestId('n')).toHaveText('100');
  expect(await num(w.getByTestId('per-theory'))).toBeCloseTo(6.5, 1);
  // true gap at the largest setting
  await dSlider.focus();
  await page.keyboard.press('End');
  await expect(w.getByTestId('delta')).toContainText('+5 points');
});

test('P1.D13 simulator: new seed changes the draw and reset restores the start', async ({ page }) => {
  const { w } = await openFool(page);
  const before = await w.getByTestId('per-sim').textContent();
  await w.getByTestId('new-seed').click();
  expect(await num(w.getByTestId('seed'))).toBe(8);
  const s8 = simulate(8, 1000, 1, 0);
  expect(await num(w.getByTestId('per-sim'))).toBeCloseTo(Math.round(s8.perComparison * 1000) / 10, 1);
  void before;
  await w.getByRole('button', { name: '20', exact: true }).click();
  await w.getByTestId('reset').click();
  expect(await num(w.getByTestId('seed'))).toBe(7);
  await expect(w.getByTestId('n')).toHaveText('1000');
  expect(await num(w.getByTestId('any-theory'))).toBeCloseTo(5, 1);
});

for (const [label, scheme] of [['light', 'light'], ['dark', 'dark']] as const) {
  test(`P1.D13 simulator: fits and keeps labels apart in ${label} mode at every n and gap`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const { w, errors } = await openFool(page);
    const dSlider = w.getByTestId('delta-slider');
    const nSlider = w.getByTestId('n-slider');
    for (let ni = 0; ni < N_STEPS.length; ni++) {
      await nSlider.focus();
      await page.keyboard.press('Home');
      for (let i = 0; i < ni; i++) await page.keyboard.press('ArrowRight');
      for (const g of [0, 4, 10]) {
        await dSlider.focus();
        await page.keyboard.press('Home');
        for (let i = 0; i < g; i++) await page.keyboard.press('ArrowRight');
        await checkFits(w, `${label} n=${N_STEPS[ni]} gap=${g}`);
      }
    }
    await w.getByRole('button', { name: '20', exact: true }).click();
    await checkFits(w, `${label} k=20`);
    expect(errors).toEqual([]);
  });
}

test('P1.D13 simulator: Lite Mode and reduced motion change nothing (no animation loops)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { w } = await openFool(page);
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
  const before = await w.getByTestId('readouts').textContent();
  await page.waitForTimeout(300);
  expect(await w.getByTestId('readouts').textContent()).toBe(before);
  const anims = await w.evaluate((el) => el.getAnimations({ subtree: true }).length);
  expect(anims).toBe(0);
});

// ------------------------------------------------------------------------------------------------------------ the coverage widget

test('P1.D13 coverage: readouts match the model, drawing again changes the picture, exact values match', async ({ page }) => {
  const { w, errors } = await openCov(page);
  const rows = drawIntervals(1, 0.8, 200);
  const hits = rows.filter((r) => r.covers).length;
  expect(await num(w.getByTestId('hits'))).toBe(hits);
  expect(hits).toBe(93);
  expect(await num(w.getByTestId('misses'))).toBe(CI_ROWS - hits);
  expect(await w.locator('path.diamond').count()).toBe(CI_ROWS - hits);
  expect(await num(w.getByTestId('exact'))).toBeCloseTo(94.1, 1);
  await w.getByTestId('draw').click();
  const rows2 = drawIntervals(2, 0.8, 200);
  expect(await num(w.getByTestId('hits'))).toBe(rows2.filter((r) => r.covers).length);
  expect(errors).toEqual([]);
});

test('P1.D13 coverage: p = 0.95 with 20 examples shows the failure of the simple interval', async ({ page }) => {
  const { w } = await openCov(page);
  await w.getByRole('button', { name: '0.95', exact: true }).click();
  await w.getByRole('button', { name: '20', exact: true }).click();
  expect(await num(w.getByTestId('exact'))).toBeCloseTo(63.9, 1);
  const rows = drawIntervals(1, 0.95, 20);
  expect(await num(w.getByTestId('hits'))).toBe(rows.filter((r) => r.covers).length);
  expect(await num(w.getByTestId('zero'))).toBe(rows.filter((r) => r.k === 20).length);
  expect(await num(w.getByTestId('above1'))).toBe(rows.filter((r) => r.hi > 1).length);
  await expect(w.getByTestId('status')).toContainText('noticeably below');
  await w.getByRole('button', { name: '1000', exact: true }).click();
  expect(await num(w.getByTestId('exact'))).toBeCloseTo(94.2, 1);
  await expect(w.getByTestId('status')).toContainText('close to the 95%');
});

for (const [label, scheme] of [['light', 'light'], ['dark', 'dark']] as const) {
  test(`P1.D13 coverage: fits in ${label} mode at every setting`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const { w, errors } = await openCov(page);
    for (const p of ['0.5', '0.8', '0.95'])
      for (const n of ['20', '50', '200', '1000']) {
        await w.getByRole('button', { name: p, exact: true }).click();
        await w.getByRole('button', { name: n, exact: true }).click();
        await checkFits(w, `${label} p=${p} n=${n}`);
      }
    expect(errors).toEqual([]);
  });
}
