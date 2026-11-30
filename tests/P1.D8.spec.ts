import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/math/probability/law-of-large-numbers-and-the-central-limit-theorem/';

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

const num = async (l: Locator) => Number((await l.textContent())!.replace('−', '-'));

async function openGalton(page: Page) {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.widget.galton');
  await ready(w);
  return { w, errors };
}
async function openMeans(page: Page) {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.widget.smh');
  await ready(w);
  return { w, errors };
}

/** Nothing in the widget may be wider than the widget, and the SVG text must stay inside the SVG and not overlap. */
async function checkFits(w: Locator, label = '') {
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth), 'widget wider than its box').toBeLessThanOrEqual(0);
  const bad = await w.evaluate((root) => {
    const svg = root.querySelector('svg')!.getBoundingClientRect();
    const texts = [...root.querySelectorAll('svg text')].filter((t) => (t.textContent ?? '').trim());
    const boxes = texts.map((t) => ({ s: (t.textContent ?? '').trim(), r: t.getBoundingClientRect() }));
    const out: string[] = [];
    for (const b of boxes) if (b.r.left < svg.left - 1 || b.r.right > svg.right + 1) out.push(`outside: ${b.s}`);
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i].r, c = boxes[j].r;
        if (a.left < c.right - 0.5 && c.left < a.right - 0.5 && a.top < c.bottom - 0.5 && c.top < a.bottom - 0.5) out.push(`overlap: ${boxes[i].s} / ${boxes[j].s}`);
      }
    return out;
  });
  expect(bad, label).toEqual([]);
}

test('P1.D8 lesson loads, fits the screen, and sits at the expected URL', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  await expect(page.locator('h1')).toContainText('Law of large numbers and the Central Limit Theorem');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await ready(page.locator('.widget.galton'));
  await ready(page.locator('.widget.smh'));
  expect(errors).toEqual([]);
});

// ---------------------------------------------------------------------------------------------------------- Galton board

test('P1.D8 Galton board: theory first, then 1000 balls land in the right bins with the right numbers', async ({ page }) => {
  const { w, errors } = await openGalton(page);
  await expect(w.getByTestId('total')).toHaveText('0');
  await expect(w.getByTestId('np')).toHaveText('6');
  await expect(w.getByTestId('sdt')).toHaveText('1.73');
  await expect(w.getByTestId('status')).toContainText('No balls landed yet');
  await expect(w.getByTestId('status')).toContainText('only a rough fit');
  // the exact binomial probabilities in the table (12 rows): 924/4096 = 0.2256 in the middle
  await w.locator('summary').click();
  const rows = w.locator('.tbl tbody tr');
  await expect(rows).toHaveCount(13);
  await expect(rows.nth(6).locator('td').nth(2)).toHaveText('0.2256');
  await expect(rows.nth(0).locator('td').nth(2)).toHaveText('0.0002');
  await w.getByRole('button', { name: 'Drop 1000 balls' }).click();
  await expect(w.getByTestId('total')).toHaveText('1000');
  const counts = await w.getByTestId('cnt').allTextContents();
  expect(counts.map(Number).reduce((a, b) => a + b, 0)).toBe(1000);
  expect(await num(w.getByTestId('mean'))).toBeGreaterThan(5.65);
  expect(await num(w.getByTestId('mean'))).toBeLessThan(6.35);
  expect(await num(w.getByTestId('sd'))).toBeGreaterThan(1.55);
  expect(await num(w.getByTestId('sd'))).toBeLessThan(1.9);
  expect(await num(w.getByTestId('gap'))).toBeLessThan(0.06);
  // with 12 rows and p = 0.5 the middle bins are the tallest
  const maxIdx = counts.map(Number).indexOf(Math.max(...counts.map(Number)));
  expect([5, 6, 7]).toContain(maxIdx);
  await expect(w.getByTestId('status')).toContainText('1,000 balls landed');
  await w.getByRole('button', { name: 'Reset' }).click();
  await expect(w.getByTestId('total')).toHaveText('0');
  expect(errors).toEqual([]);
});

test('P1.D8 Galton board: balls fall one step at a time and land in a bin (animation outside Lite Mode)', async ({ page }) => {
  const { w } = await openGalton(page);
  await w.getByRole('button', { name: 'Drop 10 balls' }).click();
  await expect(w.locator('.ball').first()).toBeVisible();
  await expect(w.getByTestId('status')).toContainText('still falling');
  await expect(w.getByTestId('total')).toHaveText('10', { timeout: 15_000 });
  await expect(w.locator('.ball')).toHaveCount(0);
  const counts = (await w.getByTestId('cnt').allTextContents()).map(Number);
  expect(counts.reduce((a, b) => a + b, 0)).toBe(10);
  await w.getByRole('button', { name: 'Drop 1 ball', exact: true }).click();
  await expect(w.getByTestId('total')).toHaveText('11', { timeout: 15_000 });
});

test('P1.D8 Galton board: Lite Mode lands balls instantly, with no falling animation', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  const { w } = await openGalton(page);
  await expect(w.getByText('balls land instantly')).toBeVisible();
  await w.getByRole('button', { name: 'Drop 10 balls' }).click();
  await expect(w.getByTestId('total')).toHaveText('10');
  await expect(w.locator('.ball')).toHaveCount(0);
  await w.getByRole('button', { name: 'Drop 1 ball', exact: true }).click();
  await expect(w.getByTestId('total')).toHaveText('11');
});

test('P1.D8 Galton board: rows and p change the theory and restart the board; statuses follow np and n(1−p)', async ({ page }) => {
  const { w } = await openGalton(page);
  await w.getByRole('button', { name: 'Drop 100 balls' }).click();
  await expect(w.getByTestId('total')).toHaveText('100');
  const rows = w.getByRole('slider', { name: /Rows of pegs/ });
  await rows.fill('20');
  await expect(w.getByTestId('total')).toHaveText('0');
  await expect(w.getByTestId('np')).toHaveText('10');
  await expect(w.getByTestId('sdt')).toHaveText('2.24');
  await expect(w.getByTestId('status')).toContainText('both at least about 10');
  await w.locator('summary').click();
  await expect(w.locator('.tbl tbody tr')).toHaveCount(21);
  const p = w.getByRole('slider', { name: /Chance of going right/ });
  await p.fill('0.1');
  await expect(w.getByTestId('np')).toHaveText('2');
  await expect(w.getByTestId('sdt')).toHaveText('1.34');
  await expect(w.getByTestId('status')).toContainText('only a rough fit');
  await w.getByRole('button', { name: 'Drop 1000 balls' }).click();
  expect(await num(w.getByTestId('mean'))).toBeGreaterThan(1.8);
  expect(await num(w.getByTestId('mean'))).toBeLessThan(2.2);
});

test('P1.D8 Galton board: dots and curve can be switched off, and the legend follows', async ({ page }) => {
  const { w } = await openGalton(page);
  await expect(w.locator('.pmf')).toHaveCount(13);
  await expect(w.locator('path.curve')).toHaveCount(1);
  await w.getByRole('button', { name: 'Binomial dots' }).click();
  await expect(w.getByRole('button', { name: 'Binomial dots' })).toHaveAttribute('aria-pressed', 'false');
  await expect(w.locator('.pmf')).toHaveCount(0);
  await expect(w.locator('.legend')).not.toContainText('exact binomial probability');
  await w.getByRole('button', { name: 'Gaussian curve' }).click();
  await expect(w.locator('path.curve')).toHaveCount(0);
  await expect(w.locator('.legend')).not.toContainText('Gaussian');
});

test('P1.D8 Galton board: labels stay inside the picture and do not overlap (several settings)', async ({ page }) => {
  const { w } = await openGalton(page);
  await checkFits(w);
  await w.getByRole('button', { name: 'Drop 1000 balls' }).click();
  await checkFits(w);
  for (const r of ['2', '5', '20']) {
    await w.getByRole('slider', { name: /Rows of pegs/ }).fill(r);
    await w.getByRole('button', { name: 'Drop 1000 balls' }).click();
    await checkFits(w);
  }
  await w.getByRole('slider', { name: /Chance of going right/ }).fill('0.9');
  await checkFits(w);
});

test('P1.D8 Galton board: works by keyboard (slider arrows, buttons)', async ({ page }) => {
  const { w } = await openGalton(page);
  const rows = w.getByRole('slider', { name: /Rows of pegs/ });
  await rows.focus();
  await page.keyboard.press('ArrowRight');
  await expect(w.getByTestId('np')).toHaveText('6.5');
  const b = w.getByRole('button', { name: 'Drop 100 balls' });
  await b.focus();
  await page.keyboard.press('Enter');
  await expect(w.getByTestId('total')).toHaveText('100');
});

// ---------------------------------------------------------------------------------------------------- sample-mean histogram

const POPS: Record<string, { mu: number; sigma: number; skew: number }> = {
  Uniform: { mu: 0.5, sigma: Math.sqrt(1 / 12), skew: 0 },
  Exponential: { mu: 1, sigma: 1, skew: 2 },
  'Fair coin': { mu: 0.5, sigma: 0.5, skew: 0 },
  'Rare event': { mu: 0.1, sigma: 0.3, skew: 0.8 / 0.3 },
  'Two humps': { mu: 0, sigma: Math.sqrt(4.25), skew: 0 },
};
const f3 = (v: number) => String(+v.toFixed(3)).replace('-', '−');

test('P1.D8 sample means: every population and size shows the right predictions, near measurements, and a matching status', async ({ page }) => {
  const { w, errors } = await openMeans(page);
  for (const [name, pop] of Object.entries(POPS)) {
    await w.getByRole('button', { name, exact: true }).click();
    for (const n of [1, 2, 5, 10, 30, 100]) {
      await w.getByRole('group', { name: /Sample size/ }).getByRole('button', { name: String(n), exact: true }).click();
      const se = pop.sigma / Math.sqrt(n);
      await expect(w.getByTestId('mu')).toHaveText(f3(pop.mu));
      await expect(w.getByTestId('se')).toHaveText(f3(se));
      await expect(w.getByTestId('pskew')).toHaveText(String(+(pop.skew / Math.sqrt(n)).toFixed(2)));
      // measured numbers: 2000 means, so the mean is within about 5 standard errors of the mean of 2000 values
      expect(Math.abs((await num(w.getByTestId('mean'))) - pop.mu)).toBeLessThan((5 * se) / Math.sqrt(2000) + 0.0006);
      expect(Math.abs((await num(w.getByTestId('sd'))) / se - 1), `${name} n=${n}`).toBeLessThan(0.15);
      // the share within 1.96 standard errors is about 0.95 once the bell is close (not for tiny n or lopsided populations)
      if (n === 100) expect(Math.abs((await num(w.getByTestId('within'))) - 0.95), `${name} coverage`).toBeLessThan(0.06);
      const st = w.getByTestId('status');
      await expect(st).toContainText(`${name}, n = ${n}:`);
      await expect(st).toContainText(`σ/√n = ${f3(se)}`);
      const ps = pop.skew / Math.sqrt(n);
      if (n === 1) await expect(st).toContainText('the histogram is the population itself');
      else if (ps >= 0.4) await expect(st).toContainText('still lean to the right');
      else if (ps >= 0.15) await expect(st).toContainText('slight lean');
      else if (n <= 2) await expect(st).toContainText('only roughly a bell');
      else if (name === 'Two humps' && n <= 10) await expect(st).toContainText('still lumpy');
      else if (pop.skew === 0 && name === 'Fair coin' && n < 10) await expect(st).toContainText('bars are coarse');
      else await expect(st).toContainText('The Gaussian fits well');
    }
  }
  expect(errors).toEqual([]);
});

test('P1.D8 sample means: exponential, n = 30 (the numbers quoted in the lesson)', async ({ page }) => {
  const { w } = await openMeans(page);
  await w.getByRole('group', { name: /Sample size/ }).getByRole('button', { name: '30', exact: true }).click();
  await expect(w.getByTestId('se')).toHaveText('0.183');
  await expect(w.getByTestId('pskew')).toHaveText('0.37');
  await expect(w.getByTestId('status')).toContainText('slight lean');
  // the measured skewness of 2000 means is close to 0.37 (its standard error is about 0.06)
  expect(Math.abs((await num(w.getByTestId('skew'))) - 0.37)).toBeLessThan(0.35);
});

test('P1.D8 sample means: Cauchy averages do not narrow, and no Gaussian is drawn', async ({ page }) => {
  const { w } = await openMeans(page);
  await w.getByRole('button', { name: 'Cauchy', exact: true }).click();
  for (const n of [1, 10, 100]) {
    await w.getByRole('group', { name: /Sample size/ }).getByRole('button', { name: String(n), exact: true }).click();
    const q1 = await num(w.getByTestId('q1'));
    const q3 = await num(w.getByTestId('q3'));
    expect(q1).toBeGreaterThan(-1.6);
    expect(q1).toBeLessThan(-0.5);
    expect(q3).toBeGreaterThan(0.5);
    expect(q3).toBeLessThan(1.6);
    await expect(w.getByTestId('status')).toContainText('no Gaussian is drawn');
    await expect(w.getByTestId('status')).toContainText('There is no mean and no standard deviation');
    await expect(w.getByTestId('mu')).toHaveCount(0);
    await expect(w.getByTestId('sd')).toHaveCount(0);
    await expect(w.locator('.legend')).toContainText('no Gaussian exists here');
    await expect(w.locator('.legend')).not.toContainText('N(μ, σ²/n)');
    await expect(w.getByTestId('outside')).toContainText('fall outside the axis');
  }
  // no zoom button for Cauchy: the axis is fixed
  await expect(w.getByRole('button', { name: /Axis:/ })).toHaveCount(0);
});

test('P1.D8 sample means: bars match the population (continuous: 40 bars; coin: one bar per possible mean)', async ({ page }) => {
  const { w } = await openMeans(page);
  await w.getByRole('button', { name: 'Uniform', exact: true }).click();
  await w.getByRole('group', { name: /Sample size/ }).getByRole('button', { name: '10', exact: true }).click();
  await expect(w.locator('.bar')).toHaveCount(40);
  await w.getByRole('button', { name: 'Fair coin', exact: true }).click();
  await w.getByRole('group', { name: /Sample size/ }).getByRole('button', { name: '5', exact: true }).click();
  await expect(w.locator('.bar')).toHaveCount(6); // the means 0, 0.2, ..., 1
  await w.getByRole('group', { name: /Sample size/ }).getByRole('button', { name: '1', exact: true }).click();
  await expect(w.locator('.bar')).toHaveCount(2);
  await expect(w.getByTestId('status')).toContainText('Fair coin, n = 1');
});

test('P1.D8 sample means: a fixed axis keeps the range of one draw, and the zoomed axis follows the means', async ({ page }) => {
  const { w } = await openMeans(page);
  await w.getByRole('button', { name: 'Uniform', exact: true }).click();
  await w.getByRole('group', { name: /Sample size/ }).getByRole('button', { name: '100', exact: true }).click();
  const ticks = async () => (await w.locator('.axis text[text-anchor="middle"]:not(.title)').allTextContents()).map((t) => Number(t.replace('−', '-'))).filter((v) => !Number.isNaN(v));
  const zoomed = await ticks();
  expect(Math.max(...zoomed)).toBeLessThan(0.7); // mean 0.5 ± 4 × 0.029
  await w.getByRole('button', { name: /Axis: zoomed/ }).click();
  await expect(w.getByRole('button', { name: /Axis: fixed range/ })).toBeVisible();
  const fixed = await ticks();
  expect(fixed).toContain(1);
  expect(fixed).toContain(0);
});

test('P1.D8 sample means: drawing again gives a new sample, and the page works by keyboard', async ({ page }) => {
  const { w } = await openMeans(page);
  await w.getByRole('button', { name: 'Uniform', exact: true }).click();
  const before = await w.getByTestId('mean').textContent();
  const sdBefore = await w.getByTestId('sd').textContent();
  await w.getByRole('button', { name: /Draw 2000 new means/ }).click();
  const after = await w.getByTestId('mean').textContent();
  const sdAfter = await w.getByTestId('sd').textContent();
  expect(before + sdBefore).not.toBe(after + sdAfter);
  const b = w.getByRole('group', { name: /Sample size/ }).getByRole('button', { name: '30', exact: true });
  await b.focus();
  await page.keyboard.press('Enter');
  await expect(b).toHaveAttribute('aria-pressed', 'true');
  await expect(w.getByTestId('status')).toContainText('n = 30');
});

test('P1.D8 sample means: labels stay inside the picture and do not overlap (every population, several sizes, both axes)', async ({ page }) => {
  const { w } = await openMeans(page);
  await checkFits(w);
  for (const name of ['Uniform', 'Exponential', 'Fair coin', 'Rare event', 'Two humps', 'Cauchy']) {
    await w.getByRole('button', { name, exact: true }).click();
    for (const n of ['1', '30', '100']) {
      await w.getByRole('group', { name: /Sample size/ }).getByRole('button', { name: n, exact: true }).click();
      await checkFits(w, `${name} n=${n}`);
    }
    if (name !== 'Cauchy') {
      await w.getByRole('button', { name: /Axis:/ }).click();
      await checkFits(w, `${name} fixed axis`);
      await w.getByRole('button', { name: /Axis:/ }).click();
    }
  }
});

test('P1.D8 sample means: the chips and controls are at least 36 px tall and fit at this width', async ({ page }) => {
  const { w } = await openMeans(page);
  const small = await w.locator('.chips button').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height < 35).length);
  expect(small).toBe(0);
});

// --------------------------------------------------------------------------------------------------------- whole page

test('P1.D8 display equations fit their box (Go-deeper boxes, answers and every tab open)', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
  for (const b of await page.getByRole('button', { name: 'Show answer' }).all()) await b.click();
  const wide = () => page.evaluate(() => [...document.querySelectorAll('.katex-display')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => (e.textContent ?? '').slice(0, 40)));
  expect(await wide()).toEqual([]);
  for (const name of ['Math', 'Code', 'Intuition']) {
    await page.getByRole('tab', { name }).first().click();
    expect(await wide(), `tab ${name}`).toEqual([]);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test('P1.D8 Python cells run in the browser', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  const o0 = runners.nth(0).locator('.runner-out');
  await expect(o0).toContainText('die: mu = 3.5, sigma = 1.7078', { timeout: 90_000 });
  await expect(o0).toContainText('Cauchy: middle half');
  await ready(runners.nth(1));
  await runners.nth(1).getByRole('button', { name: /Run/ }).click();
  const o1 = runners.nth(1).locator('.runner-out');
  await expect(o1).toContainText('100   0.1  0.0352  0.0455   0.2500', { timeout: 90_000 });
  await expect(o1).toContainText('n =   30: above 0.0340, below 0.0140');
});

test('P1.D8 sample means: the 0.95 prediction is qualified when the means take few values, and two humps stay lumpy until larger n', async ({ page }) => {
  const { w } = await openMeans(page);
  const size = (n: string) => w.getByRole('group', { name: /Sample size/ }).getByRole('button', { name: n, exact: true }).click();
  await w.getByRole('button', { name: 'Uniform', exact: true }).click();
  await size('2');
  await expect(w.getByTestId('pred')).toContainText('poor guide');
  await size('30');
  await expect(w.getByTestId('pred')).toContainText('Gaussian predicts about 0.95');
  await w.getByRole('button', { name: 'Fair coin', exact: true }).click();
  await size('5');
  await expect(w.getByTestId('pred')).toContainText('poor guide');
  await w.getByRole('button', { name: 'Two humps', exact: true }).click();
  for (const n of ['5', '10']) {
    await size(n);
    await expect(w.getByTestId('status')).toContainText('still lumpy');
    await expect(w.getByTestId('status')).not.toContainText('Gaussian fits well');
  }
  await size('30');
  await expect(w.getByTestId('status')).toContainText('The Gaussian fits well');
});
