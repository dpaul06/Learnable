import { test, expect, type Page, type Locator } from '@playwright/test';
import { Darts, MAX_DARTS, sdPi, seriesIndices } from '../src/widgets/probability/dartsPi';
import { mulberry32 } from '../src/widgets/probability/dice';

const URL = '/math/probability/sampling-and-monte-carlo/';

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

async function openDarts(page: Page) {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.widget.darts');
  await ready(w);
  return { w, errors };
}
async function openIcdf(page: Page) {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.widget.icdf');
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
    }
    return out;
  });
  expect(bad, label).toEqual([]);
}

test('P1.D9 lesson loads, fits the screen, and sits at the expected URL', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  await expect(page.locator('h1')).toContainText('Sampling and Monte Carlo');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await ready(page.locator('.widget.darts'));
  await ready(page.locator('.widget.icdf'));
  expect(errors).toEqual([]);
});

// ------------------------------------------------------------------------------------------------------------ the model

test('P1.D9 model: the standard deviation of the estimate, the series, and replay with a seed', () => {
  expect(sdPi(1000)).toBeCloseTo(0.05193, 5);
  expect(sdPi(10)).toBeCloseTo(0.5193, 4);
  expect(1.96 * sdPi(10 ** 6)).toBeCloseTo(0.00322, 5);
  expect(seriesIndices(0)).toEqual([]);
  expect(seriesIndices(5)).toEqual([1, 2, 3, 4, 5]);
  const big = seriesIndices(100000);
  expect(big[big.length - 1]).toBe(100000);
  expect(big.length).toBeLessThan(400);
  expect(big.every((k, i) => i === 0 || k > big[i - 1])).toBe(true);
  // the same seed replays the same darts, a different seed does not
  const a = new Darts(mulberry32(5));
  const b = new Darts(mulberry32(5));
  const c = new Darts(mulberry32(6));
  a.throw(500); b.throw(500); c.throw(500);
  expect(a.hits).toBe(b.hits);
  expect(Array.from(a.xs.slice(0, 20))).toEqual(Array.from(b.xs.slice(0, 20)));
  expect(Array.from(a.xs.slice(0, 20))).not.toEqual(Array.from(c.xs.slice(0, 20)));
  // the cap
  const d = new Darts(mulberry32(1));
  expect(d.throw(MAX_DARTS + 5)).toBe(MAX_DARTS);
  expect(d.throw(10)).toBe(0);
  // a hit is x^2 + y^2 < 1, and the running count agrees with isHit
  let count = 0;
  for (let j = 0; j < a.n; j++) if (a.isHit(j)) count++;
  expect(count).toBe(a.hits);
});

// ------------------------------------------------------------------------------------------------------------ darts

test('P1.D9 darts: the readouts are consistent with each other and with the formulas', async ({ page }) => {
  const { w, errors } = await openDarts(page);
  await expect(w.getByTestId('n')).toHaveText('0');
  await expect(w.getByTestId('status')).toContainText('No darts thrown yet');
  await w.getByRole('button', { name: 'Throw 1000 darts' }).click();
  await expect(w.getByTestId('n')).toHaveText('1000');
  const hits = await num(w.getByTestId('hits'));
  expect(hits).toBeGreaterThan(700);
  expect(hits).toBeLessThan(870);
  const est = await num(w.getByTestId('est'));
  expect(est).toBeCloseTo((4 * hits) / 1000, 3);
  const err = await num(w.getByTestId('err'));
  expect(err).toBeCloseTo(est - Math.PI, 3);
  await expect(w.getByTestId('band')).toHaveText('0.1018');
  const inside = Math.abs(err) <= 0.1018;
  await expect(w.getByTestId('inside')).toHaveText(inside ? 'yes' : 'no');
  const se = await num(w.getByTestId('se'));
  const p = hits / 1000;
  expect(se).toBeCloseTo(4 * Math.sqrt((p * (1 - p)) / 1000), 3);
  await expect(w.getByTestId('status')).toContainText(`${hits} landed inside the quarter circle`);
  await expect(w.getByTestId('status')).toContainText(inside ? 'inside the band' : 'outside the band');
  // 10,000 more darts: the band shrinks with n
  await w.getByRole('button', { name: 'Throw 10000 darts' }).click();
  await expect(w.getByTestId('n')).toHaveText('11000');
  await expect(w.getByTestId('band')).toHaveText(String(+(1.96 * sdPi(11000)).toFixed(4)));
  // the square draws only the latest 3000 darts and says so
  await expect(w.locator('.widget-hint').first()).toContainText('latest 3,000');
  expect(errors).toEqual([]);
});

test('P1.D9 darts: the same seed replays the same darts, a new seed starts again', async ({ page }) => {
  const { w } = await openDarts(page);
  await w.getByRole('button', { name: 'Throw 1000 darts' }).click();
  const seed = (await w.getByTestId('seed').textContent())!;
  const hits1 = await w.getByTestId('hits').textContent();
  await w.getByRole('button', { name: 'Restart with the same seed' }).click();
  await expect(w.getByTestId('n')).toHaveText('0');
  await expect(w.getByTestId('seed')).toHaveText(seed);
  await w.getByRole('button', { name: 'Throw 1000 darts' }).click();
  await expect(w.getByTestId('hits')).toHaveText(hits1!);
  await w.getByRole('button', { name: 'New seed' }).click();
  await expect(w.getByTestId('n')).toHaveText('0');
  await expect(w.getByTestId('seed')).not.toHaveText(seed);
});

test('P1.D9 darts: the cap stops at 100,000 and says so', async ({ page }) => {
  const { w } = await openDarts(page);
  const b = w.getByRole('button', { name: 'Throw 10000 darts' });
  for (let i = 0; i < 10; i++) await b.click();
  await expect(w.getByTestId('n')).toHaveText('100000');
  await expect(b).toBeDisabled();
  await expect(w.getByTestId('status')).toContainText('limit of 100,000 darts');
  const est = await num(w.getByTestId('est'));
  expect(Math.abs(est - Math.PI)).toBeLessThan(0.02); // five standard deviations of 0.0052
});

test('P1.D9 darts: the first dart gives an estimate of 0 or 4, and the keyboard works', async ({ page }) => {
  const { w } = await openDarts(page);
  const one = w.getByRole('button', { name: 'Throw 1 dart', exact: true });
  await one.focus();
  await page.keyboard.press('Enter');
  await expect(w.getByTestId('n')).toHaveText('1');
  const est = await num(w.getByTestId('est'));
  expect([0, 4]).toContain(est);
  await expect(w.getByTestId('status')).toContainText('After 1 dart,');
  await w.getByRole('button', { name: 'Throw 10 darts' }).focus();
  await page.keyboard.press('Space');
  await expect(w.getByTestId('n')).toHaveText('11');
});

test('P1.D9 darts: Zoom changes the range and says so; Auto runs and stops; Lite Mode removes Auto', async ({ page }) => {
  const { w } = await openDarts(page);
  await w.getByRole('button', { name: 'Throw 100 darts' }).click();
  const zoom = w.getByRole('button', { name: 'Zoom in on π' });
  await zoom.click();
  await expect(w.locator('.widget-hint').filter({ hasText: 'Zoomed' })).toContainText('2.54 to 3.74');
  await expect(w.getByRole('button', { name: 'Show the full range 0 to 4' })).toBeVisible();
  // Auto adds darts, then stops
  const auto = w.getByRole('button', { name: 'Auto', exact: true });
  await auto.click();
  await expect.poll(async () => num(w.getByTestId('n')), { timeout: 5000 }).toBeGreaterThan(100);
  await w.getByRole('button', { name: 'Stop auto' }).click();
  const n1 = await num(w.getByTestId('n'));
  await page.waitForTimeout(500);
  expect(await num(w.getByTestId('n'))).toBe(n1);
  // Lite Mode: no Auto button, and a hint
  await page.evaluate(() => {
    document.documentElement.dataset.lite = 'true';
    window.dispatchEvent(new Event('lml-lite-change'));
  });
  await expect(w.getByRole('button', { name: 'Auto', exact: true })).toHaveCount(0);
  await expect(w.locator('.widget-hint').filter({ hasText: 'Lite Mode' })).toBeVisible();
});

test('P1.D9 darts: nothing overflows or overlaps at any stage', async ({ page }) => {
  const { w } = await openDarts(page);
  await checkFits(w, 'empty');
  for (const k of [1, 10, 100, 1000, 10000]) {
    await w.getByRole('button', { name: `Throw ${k} dart${k === 1 ? '' : 's'}`, exact: true }).click();
    await checkFits(w, `after ${k}`);
  }
  await w.getByRole('button', { name: 'Zoom in on π' }).click();
  await checkFits(w, 'zoomed');
});

// ------------------------------------------------------------------------------------------------------------ inverse CDF

test('P1.D9 inverse CDF: x = -ln(1 - u)/lambda for the chosen u and rate, by slider and by keyboard', async ({ page }) => {
  const { w, errors } = await openIcdf(page);
  await expect(w.getByTestId('x')).toHaveText('0.693');
  await expect(w.getByTestId('status')).toContainText('F(0.693)');
  const u = w.getByLabel('Uniform number u');
  await u.fill('0.9');
  await expect(w.getByTestId('x')).toHaveText('2.303');
  await u.focus();
  await page.keyboard.press('ArrowRight');
  await expect(w.getByTestId('u')).toHaveText('0.91');
  await expect(w.getByTestId('x')).toHaveText('2.408');
  await w.getByLabel('Rate λ').fill('2');
  await expect(w.getByTestId('x')).toHaveText('1.204'); // -ln(0.09)/2
  await expect(w.getByTestId('status')).toContainText('rate λ = 2');
  expect(errors).toEqual([]);
});

test('P1.D9 inverse CDF: drawn numbers have the exponential mean; changing the rate clears them', async ({ page }) => {
  const { w } = await openIcdf(page);
  await w.getByRole('button', { name: 'Draw 1000 random numbers' }).click();
  await expect(w.getByTestId('n')).toHaveText('1000');
  const mean = await num(w.getByTestId('mean'));
  expect(mean).toBeGreaterThan(0.85); // sd of the mean is 0.032 for rate 1
  expect(mean).toBeLessThan(1.15);
  await expect(w.getByTestId('status')).toContainText('1,000 random u values');
  await w.getByRole('button', { name: 'Draw 10 random numbers' }).click();
  await expect(w.getByTestId('n')).toHaveText('1010');
  await w.getByLabel('Rate λ').fill('3');
  await expect(w.getByTestId('n')).toHaveText('0');
  await w.getByRole('button', { name: 'Draw 1000 random numbers' }).click();
  const mean3 = await num(w.getByTestId('mean'));
  expect(mean3).toBeGreaterThan(0.28); // 1/3, sd of the mean 0.011
  expect(mean3).toBeLessThan(0.39);
  await w.getByRole('button', { name: 'Clear' }).click();
  await expect(w.getByTestId('n')).toHaveText('0');
});

test('P1.D9 inverse CDF: nothing overflows or overlaps', async ({ page }) => {
  const { w } = await openIcdf(page);
  await checkFits(w, 'start');
  await w.getByRole('button', { name: 'Draw 1000 random numbers' }).click();
  await checkFits(w, 'after 1000');
  await w.getByLabel('Rate λ').fill('0.5');
  await w.getByRole('button', { name: 'Draw 1000 random numbers' }).click();
  await checkFits(w, 'rate 0.5');
});
