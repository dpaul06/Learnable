import { test, expect, type Page, type Locator } from '@playwright/test';
import { betaPdf, betaMode, betaMean, betaSd, mapEstimate, posteriorMean, posterior, scaledLikelihood, verdict, lgamma } from '../src/widgets/probability/priorPosterior';
import { mapWeight, strength, weightVerdict, dataTerm, penalty } from '../src/widgets/probability/priorPenalty';

const URL = '/math/probability/map-estimation-and-priors/';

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

async function open(page: Page, cls: string) {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator(`.widget.${cls}`);
  await ready(w);
  return { w, errors };
}

/** Nothing in the widget may be wider than the widget, and in every SVG the text must stay inside and not overlap. */
async function checkFits(w: Locator, label = '') {
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth), 'widget wider than its box').toBeLessThanOrEqual(0);
  const bad = await w.evaluate((root) => {
    const out: string[] = [];
    for (const s of root.querySelectorAll('svg[role="img"]')) {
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
      // the markers (diamond, circle, square) must stay inside the plot
      for (const m of s.querySelectorAll('.mk')) {
        const r = m.getBoundingClientRect();
        if (r.left < svg.left - 1 || r.right > svg.right + 1 || r.top < svg.top - 1) out.push('marker outside the plot');
      }
    }
    return out;
  });
  expect(bad, label).toEqual([]);
}

test('P1.D11 lesson loads, fits the screen, and sits at the expected URL', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  await expect(page.locator('h1')).toContainText('MAP estimation and priors');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await ready(page.locator('.widget.ppc'));
  await ready(page.locator('.widget.ppw'));
  expect(errors).toEqual([]);
});

// ------------------------------------------------------------------------------------------------------------ the model

test('P1.D11 model: the numbers quoted in the lesson', () => {
  // lgamma and the Beta density
  expect(lgamma(5)).toBeCloseTo(Math.log(24), 10);
  expect(betaPdf(0.5, 1, 1)).toBeCloseTo(1, 10);
  expect(betaPdf(0.5, 2, 2)).toBeCloseTo(1.5, 10); // 6 * 0.25
  let area = 0;
  for (let i = 0; i < 4000; i++) area += betaPdf((i + 0.5) / 4000, 4, 2) / 4000;
  expect(area).toBeCloseTo(1, 4);
  // P1.D6: Beta(1,1) with 3 heads, 1 tail gives Beta(4,2) with mean 2/3; Beta(2,2) with 5 heads, 1 tail gives Beta(7,3) with mean 0.7
  expect(posterior(1, 1, 3, 4)).toEqual({ A: 4, B: 2 });
  expect(betaMean(4, 2)).toBeCloseTo(2 / 3, 12);
  expect(posterior(2, 2, 5, 6)).toEqual({ A: 7, B: 3 });
  expect(betaMean(7, 3)).toBeCloseTo(0.7, 12);
  expect(betaSd(7, 3)).toBeCloseTo(0.13817, 4);
  expect(betaSd(4, 2)).toBeCloseTo(0.17817, 4);
  // 3 heads in 3 flips
  expect(mapEstimate(1, 1, 3, 3)).toBe(1);
  expect(posteriorMean(1, 1, 3, 3)).toBeCloseTo(0.8, 12);
  expect(mapEstimate(2, 2, 3, 3)).toBeCloseTo(0.8, 12);
  expect(posteriorMean(2, 2, 3, 3)).toBeCloseTo(5 / 7, 12);
  expect(mapEstimate(2, 2, 2, 2)).toBeCloseTo(0.75, 12);
  expect(posteriorMean(1, 1, 2, 2)).toBeCloseTo(0.75, 12);
  // the fading table, prior Beta(20, 20), 80% heads
  expect(mapEstimate(20, 20, 4, 5)).toBeCloseTo(0.5349, 4);
  expect(mapEstimate(20, 20, 8, 10)).toBeCloseTo(0.5625, 4);
  expect(mapEstimate(20, 20, 40, 50)).toBeCloseTo(0.6705, 4);
  expect(mapEstimate(20, 20, 80, 100)).toBeCloseTo(0.7174, 4);
  expect(mapEstimate(20, 20, 800, 1000)).toBeCloseTo(0.789, 4);
  // the wrong strong prior
  expect(betaMode(2, 20)).toBeCloseTo(0.05, 12);
  expect(mapEstimate(2, 20, 8, 10)).toBeCloseTo(0.3, 12);
  expect(mapEstimate(2, 20, 80, 100)).toBeCloseTo(0.675, 12);
  expect(mapEstimate(2, 20, 104, 130)).toBeCloseTo(0.7, 12);
  // the weighted-average form: (N * MLE + m * prior mode) / (N + m)
  for (const [a, b, k, N] of [[3, 3, 6, 8], [20, 20, 8, 10], [2, 20, 80, 100], [5, 2, 0, 4]]) {
    const m = a + b - 2;
    expect(mapEstimate(a, b, k, N)!).toBeCloseTo((N * (k / N) + m * betaMode(a, b)!) / (N + m), 12);
  }
  // edges: flat and no data is undefined; a = 1 with no heads is 0; b = 1 with all heads is 1
  expect(mapEstimate(1, 1, 0, 0)).toBeNull();
  expect(betaMode(1, 1)).toBeNull();
  expect(mapEstimate(1, 5, 0, 7)).toBe(0);
  expect(mapEstimate(3, 1, 6, 6)).toBe(1);
  // the scaled likelihood is Beta(k + 1, N - k + 1)
  expect(scaledLikelihood(0.8, 8, 10)).toBeCloseTo(betaPdf(0.8, 9, 3), 12);
  // the highest point of the posterior curve is at the MAP (grid search)
  for (const [a, b, k, N] of [[2, 2, 3, 3], [20, 20, 8, 10], [2, 20, 80, 100], [1, 1, 3, 4]]) {
    let best = 0, bt = 0;
    const p = posterior(a, b, k, N);
    for (let i = 0; i <= 4000; i++) {
      const d = betaPdf(i / 4000, p.A, p.B);
      if (d > best) { best = d; bt = i / 4000; }
    }
    expect(bt).toBeCloseTo(mapEstimate(a, b, k, N)!, 3);
  }
});

test('P1.D11 model: status sentences for the edge cases', () => {
  expect(verdict(1, 1, 0, 0).text).toContain('undefined');
  expect(verdict(2, 5, 0, 0).text).toContain('No data yet');
  expect(verdict(1, 1, 7, 10).text).toContain('equals the MLE');
  expect(verdict(1, 1, 3, 3).kind).toBe('bad');
  expect(verdict(1, 4, 0, 6).text).toContain('edge');
  expect(verdict(5, 1, 6, 6).text).toContain('edge');
  expect(verdict(2, 2, 3, 3).text).not.toContain('edge');
  expect(verdict(20, 20, 8, 10).text).toContain('The prior dominates');
  expect(verdict(2, 2, 400, 500).text).toContain('The data dominate');
  expect(verdict(2, 2, 8, 10).text).toContain('compromise');
  expect(verdict(20, 20, 8, 10).text).toContain('79% of the weight');
});

test('P1.D11 model: one weight, L2 and L1', () => {
  expect(mapWeight(3, 'gaussian', 1)).toBeCloseTo(1.5, 12);
  expect(mapWeight(3, 'gaussian', 0.5)).toBeCloseTo(0.6, 12);
  expect(strength('gaussian', 0.5)).toBeCloseTo(4, 12);
  expect(mapWeight(3, 'laplace', 1)).toBeCloseTo(2, 12);
  expect(mapWeight(0.8, 'laplace', 1)).toBe(0);
  expect(mapWeight(-2.5, 'laplace', 1)).toBeCloseTo(-1.5, 12);
  expect(mapWeight(-2.5, 'gaussian', 1)).toBeCloseTo(-1.25, 12);
  // the MAP is the lowest point of data + penalty
  for (const kind of ['gaussian', 'laplace'] as const)
    for (const [z, s] of [[3, 1], [0.8, 1], [-2.5, 0.5], [4, 3]]) {
      let best = Infinity, bw = 0;
      for (let i = -5000; i <= 5000; i++) {
        const w = i / 1000;
        const c = dataTerm(w, z) + penalty(w, kind, s);
        if (c < best) { best = c; bw = w; }
      }
      expect(bw).toBeCloseTo(mapWeight(z, kind, s), 2);
    }
  expect(weightVerdict(0.8, 'laplace', 1).text).toContain('exactly 0');
  expect(weightVerdict(3, 'laplace', 1).text).not.toContain('exactly 0. The prior');
  expect(weightVerdict(3, 'gaussian', 1).text).toContain('not exactly 0');
});

// ------------------------------------------------------------------------------------------------------------ widget 1

test('P1.D11 coin: the default, the presets and the readouts', async ({ page }) => {
  const { w, errors } = await open(page, 'ppc');
  // default: Beta(2, 2) prior, 8 heads in 10 flips
  await expect(w.getByTestId('post')).toHaveText('Beta(10, 4)');
  await expect(w.getByTestId('map')).toHaveText('0.75');
  await expect(w.getByTestId('mean')).toHaveText('0.714');
  await expect(w.getByTestId('mle')).toHaveText('0.8');
  await expect(w.getByTestId('status')).toContainText('compromise');
  await expect(w.getByRole('button', { name: /Weak/ })).toHaveAttribute('aria-pressed', 'true');

  await w.getByRole('button', { name: /^Flat/ }).click();
  await w.getByRole('button', { name: '3 of 3', exact: true }).click();
  await expect(w.getByTestId('post')).toHaveText('Beta(4, 1)');
  await expect(w.getByTestId('map')).toHaveText('1');
  await expect(w.getByTestId('mean')).toHaveText('0.8');
  await expect(w.getByTestId('status')).toContainText('equals the MLE');

  await w.getByRole('button', { name: /^Weak/ }).click();
  await expect(w.getByTestId('post')).toHaveText('Beta(5, 2)');
  await expect(w.getByTestId('map')).toHaveText('0.8');
  await expect(w.getByTestId('mean')).toHaveText('0.714');

  await w.getByRole('button', { name: /^Strong fair/ }).click();
  await w.getByRole('button', { name: '8 of 10', exact: true }).click();
  await expect(w.getByTestId('map')).toHaveText('0.563'); // 0.5625
  await expect(w.getByTestId('status')).toContainText('The prior dominates');
  await w.getByRole('button', { name: '80 of 100', exact: true }).click();
  await expect(w.getByTestId('map')).toHaveText('0.717');
  await expect(w.getByTestId('status')).toContainText('28% of the weight');

  await w.getByRole('button', { name: /^Wrong, strong/ }).click();
  await w.getByRole('button', { name: '8 of 10', exact: true }).click();
  await expect(w.getByTestId('map')).toHaveText('0.3');
  await expect(w.getByTestId('prior-mode')).toHaveText('0.05');
  await w.getByRole('button', { name: '80 of 100', exact: true }).click();
  await expect(w.getByTestId('map')).toHaveText('0.675');
  expect(errors).toEqual([]);
});

test('P1.D11 coin: edge cases (no data, a flat prior, an edge MAP) and the sliders', async ({ page }) => {
  const { w } = await open(page, 'ppc');
  await w.getByRole('button', { name: /^Flat/ }).click();
  await w.getByRole('button', { name: 'No data', exact: true }).click();
  await expect(w.getByTestId('map')).toHaveText('undefined');
  await expect(w.getByTestId('status')).toContainText('undefined');
  await expect(w.getByTestId('mle')).toHaveText('—');
  await expect(w.getByTestId('mean')).toHaveText('0.5');
  await expect(w.getByTestId('prior-mode')).toContainText('none');

  // a = 1, b = 3, no heads in 5 flips: the MAP is 0 and the status warns
  await w.getByLabel('Prior tails count b').fill('3');
  await w.getByLabel('Flips N').fill('5');
  await w.getByLabel('Heads k').fill('0');
  await expect(w.getByTestId('map')).toHaveText('0');
  await expect(w.getByTestId('status')).toContainText('edge');

  // lowering N pulls k down with it
  await w.getByLabel('Flips N').fill('20');
  await w.getByLabel('Heads k').fill('15');
  await w.getByLabel('Flips N').fill('9');
  await expect(w.getByTestId('data')).toHaveText('9 heads in 9');

  // keyboard: arrows on the slider for a
  await w.getByLabel('Prior heads count a').focus();
  await page.keyboard.press('ArrowRight');
  await expect(w.getByTestId('post')).toHaveText(`Beta(${2 + 9}, 3)`);
});

test('P1.D11 coin: nothing overflows or overlaps at any setting', async ({ page }) => {
  const { w } = await open(page, 'ppc');
  await checkFits(w, 'default');
  for (const prior of [/^Flat/, /^Weak/, /^Strong fair/, /^Wrong, strong/])
    for (const data of ['No data', '3 of 3', '8 of 10', '80 of 100']) {
      await w.getByRole('button', { name: prior }).click();
      await w.getByRole('button', { name: data, exact: true }).click();
      await checkFits(w, `${prior} ${data}`);
    }
  await w.getByLabel('Prior heads count a').fill('40');
  await w.getByLabel('Prior tails count b').fill('40');
  await w.getByLabel('Flips N').fill('200');
  await w.getByLabel('Heads k').fill('200');
  await checkFits(w, 'extreme');
});

// ------------------------------------------------------------------------------------------------------------ widget 2

test('P1.D11 weight: L2 shrinks by a fraction, L1 subtracts and stops at exactly 0', async ({ page }) => {
  const { w, errors } = await open(page, 'ppw');
  await expect(w.getByTestId('z')).toHaveText('3');
  await expect(w.getByTestId('w')).toHaveText('1.5'); // tau = 1
  await expect(w.getByTestId('lam')).toHaveText('1');
  await expect(w.getByTestId('kept')).toHaveText('50%');
  await expect(w.getByTestId('status')).toContainText('not exactly 0');

  await w.getByRole('button', { name: /Laplace/ }).click();
  await expect(w.getByTestId('w')).toHaveText('2'); // 3 - 1/beta
  await w.getByLabel('Best weight for the data alone').fill('0.8');
  await expect(w.getByTestId('w')).toHaveText('0');
  await expect(w.getByTestId('status')).toContainText('exactly 0');
  await w.getByRole('button', { name: /Gaussian/ }).click();
  await expect(w.getByTestId('w')).toHaveText('0.4');
  await w.getByLabel('Prior spread').fill('0.5');
  await expect(w.getByTestId('w')).toHaveText('0.16');
  await expect(w.getByTestId('lam')).toHaveText('4');
  await w.getByLabel('Best weight for the data alone').fill('0');
  await expect(w.getByTestId('w')).toHaveText('0');
  await expect(w.getByTestId('kept')).toHaveText('—');
  expect(errors).toEqual([]);
});

test('P1.D11 weight: nothing overflows, including at the extremes', async ({ page }) => {
  const { w } = await open(page, 'ppw');
  await checkFits(w, 'default');
  for (const kind of [/Laplace/, /Gaussian/])
    for (const z of ['-4', '0', '4'])
      for (const s of ['0.2', '5']) {
        await w.getByRole('button', { name: kind }).click();
        await w.getByLabel('Best weight for the data alone').fill(z);
        await w.getByLabel(/Prior (spread|scale)/).fill(s);
        await checkFits(w, `${kind} ${z} ${s}`);
      }
});

test('P1.D11 Lite Mode: both widgets work the same', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const { w } = await open(page, 'ppc');
  await expect(w.getByTestId('map')).toHaveText('0.75');
  const w2 = page.locator('.widget.ppw');
  await ready(w2);
  await expect(w2.getByTestId('w')).toHaveText('1.5');
});
