import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/math/probability/common-distributions/';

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

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('.widget.gallery');
  await ready(w);
  return w;
}

/** Set a range slider by its label. */
async function setSlider(w: Locator, label: string, value: number) {
  const s = w.locator('.slider').filter({ has: w.page().locator('label span', { hasText: new RegExp('^' + esc(label) + '$') }) });
  await s.locator('input').evaluate((el: HTMLInputElement, v) => { el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); }, value);
}
const pick = (w: Locator, name: string) => w.getByRole('group', { name: 'Choose a distribution' }).getByRole('button', { name, exact: true }).click();
const t = (w: Locator, id: string) => w.getByTestId(id).textContent().then((s) => s!.replace('−', '-'));

/** Text inside the plot must stay inside the SVG and must not overlap other text; the widget must fit its box. */
async function checkLabels(w: Locator) {
  const svgs = w.locator('svg');
  for (let s = 0; s < (await svgs.count()); s++) {
    const svg = svgs.nth(s);
    const sb = (await svg.boundingBox())!;
    const texts = svg.locator('text');
    const boxes: { x: number; y: number; w: number; h: number; t: string }[] = [];
    for (let i = 0; i < (await texts.count()); i++) {
      const b = await texts.nth(i).boundingBox();
      if (!b) continue;
      const label = (await texts.nth(i).textContent()) ?? '';
      boxes.push({ x: b.x, y: b.y, w: b.width, h: b.height, t: label });
      expect(b.x, `label "${label}" leaves the plot on the left`).toBeGreaterThanOrEqual(sb.x - 1);
      expect(b.x + b.width, `label "${label}" leaves the plot on the right`).toBeLessThanOrEqual(sb.x + sb.width + 1);
      expect(b.y + b.height).toBeLessThanOrEqual(sb.y + sb.height + 2);
    }
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
        expect(overlap, `labels "${a.t}" and "${b.t}" overlap`).toBe(false);
      }
  }
  const wb = await w.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(wb, 'widget wider than its box').toBeLessThanOrEqual(0);
}

test('P1.D3 lesson loads, fits the screen, and sits at the expected URL', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); }
  });
  await expect(page.locator('h1')).toContainText('Common distributions');
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(errors).toEqual([]);
  await page.goto('/curriculum/');
  await expect(page.locator(`a[href="${URL}"]`).first()).toBeVisible();
});

test('P1.D3 gallery: Binomial(10, 0.3) gives the numbers in the lesson, and p = 0 or 1 is handled', async ({ page }) => {
  const w = await open(page);
  await expect(w.getByTestId('what')).toContainText('number of successes');
  await setSlider(w, 'n (number of trials)', 10);
  await setSlider(w, 'p (success probability per trial)', 0.3);
  await setSlider(w, 'Value k to read', 3);
  await expect(w.getByTestId('pk')).toHaveText('0.2668');
  await expect(w.getByTestId('pcdf')).toHaveText('0.6496');
  await expect(w.getByTestId('mean')).toHaveText('3');
  await expect(w.getByTestId('var')).toHaveText('2.1');
  await expect(w.getByTestId('sd')).toHaveText('1.4491');
  await expect(w.getByTestId('total')).toHaveText('1');
  // p = 0.5: P(X = 5) = 252 / 1024
  await setSlider(w, 'p (success probability per trial)', 0.5);
  await setSlider(w, 'Value k to read', 5);
  await expect(w.getByTestId('pk')).toHaveText('0.2461');
  // p = 0 and p = 1: all probability on one bar, variance 0
  await setSlider(w, 'p (success probability per trial)', 0);
  await expect(w.getByTestId('status')).toContainText('every trial fails');
  await expect(w.getByTestId('var')).toHaveText('0');
  await setSlider(w, 'Value k to read', 0);
  await expect(w.getByTestId('pk')).toHaveText('1');
  await setSlider(w, 'p (success probability per trial)', 1);
  await expect(w.getByTestId('status')).toContainText('every trial succeeds');
  await expect(w.getByTestId('var')).toHaveText('0');
  await expect(w.getByTestId('mean')).toHaveText('10');
  // n = 1 is Bernoulli
  await setSlider(w, 'p (success probability per trial)', 0.4);
  await setSlider(w, 'n (number of trials)', 1);
  await expect(w.getByTestId('status')).toContainText('Bernoulli');
  await expect(w.getByTestId('var')).toHaveText('0.24');
});

test('P1.D3 gallery: Bernoulli, discrete and continuous uniform', async ({ page }) => {
  const w = await open(page);
  await pick(w, 'Bernoulli');
  await setSlider(w, 'p (probability of 1)', 0.8);
  await setSlider(w, 'Value k to read', 1);
  await expect(w.getByTestId('mean')).toHaveText('0.8');
  await expect(w.getByTestId('var')).toHaveText('0.16');
  await expect(w.getByTestId('sd')).toHaveText('0.4');
  await expect(w.getByTestId('pk')).toHaveText('0.8');
  await setSlider(w, 'p (probability of 1)', 1);
  await expect(w.getByTestId('status')).toContainText('always 1');
  await expect(w.getByTestId('var')).toHaveText('0');
  // discrete uniform: the die
  await pick(w, 'Uniform (whole numbers)');
  await setSlider(w, 'a (smallest value)', 1);
  await setSlider(w, 'b (largest value)', 6);
  await expect(w.getByTestId('mean')).toHaveText('3.5');
  await expect(w.getByTestId('var')).toHaveText('2.9167');
  await setSlider(w, 'Value k to read', 4);
  await expect(w.getByTestId('pk')).toHaveText('0.1667');
  // moving a above b drags b along; a = b is one value only
  await setSlider(w, 'a (smallest value)', 8);
  await expect(w.getByTestId('status')).toContainText('only one value');
  await expect(w.getByTestId('var')).toHaveText('0');
  // continuous uniform
  await pick(w, 'Uniform (any real number)');
  await expect(w.getByTestId('pint')).toHaveText('0.5'); // Uniform(0, 2), P(0.5 <= X <= 1.5)
  await expect(w.getByTestId('mean')).toHaveText('1');
  await expect(w.getByTestId('var')).toHaveText('0.3333');
  await expect(w.getByTestId('peak')).toHaveText('0.5');
  await setSlider(w, 'b (right end)', 0.5);
  await expect(w.getByTestId('peak')).toHaveText('2');
  await expect(w.getByTestId('status')).toContainText('above 1');
  await setSlider(w, 'a (left end)', 2.5);
  await expect(w.getByTestId('peak')).toHaveText('2'); // b is pushed to a + 0.5
});

test('P1.D3 gallery: Gaussian rule, standardizing and a density above 1', async ({ page }) => {
  const w = await open(page);
  await pick(w, 'Gaussian');
  const sigmas = w.getByRole('group', { name: 'Interval around the mean' });
  for (const [m, p] of [[1, '0.6827'], [2, '0.9545'], [3, '0.9973']] as const) {
    await sigmas.getByRole('button', { name: `±${m}σ` }).click();
    await expect(w.getByTestId('pint')).toHaveText(p);
  }
  // the same numbers for another mean and spread
  await setSlider(w, 'μ (centre)', 1.5);
  await setSlider(w, 'σ (standard deviation)', 2);
  await sigmas.getByRole('button', { name: '±1σ' }).click();
  await expect(w.getByTestId('pint')).toHaveText('0.6827');
  await expect(w.getByTestId('mean')).toHaveText('1.5');
  await expect(w.getByTestId('var')).toHaveText('4');
  // P(X <= mu + 1 sigma) = Phi(1) = 0.8413
  await expect(w.getByTestId('pcdf')).toHaveText('0.8413');
  // N(0, 1): peak height 0.3989
  await setSlider(w, 'μ (centre)', 0);
  await setSlider(w, 'σ (standard deviation)', 1);
  await expect(w.getByTestId('peak')).toHaveText('0.3989');
  // narrow Gaussian: density above 1
  await w.getByRole('button', { name: 'Narrow Gaussian' }).click();
  await expect(w.getByTestId('peak')).toHaveText('1.5958');
  await expect(w.getByTestId('status')).toContainText('above 1');
  await expect(w.getByTestId('pint')).toHaveText('0.6827');
  await checkLabels(w);
});

test('P1.D3 gallery: Poisson, its mean and variance, and the binomial overlay', async ({ page }) => {
  const w = await open(page);
  await pick(w, 'Poisson');
  await setSlider(w, 'λ (average count per interval)', 3);
  await setSlider(w, 'Value k to read', 2);
  await expect(w.getByTestId('pk')).toHaveText('0.224');
  await setSlider(w, 'Value k to read', 3);
  await expect(w.getByTestId('pk')).toHaveText('0.224');
  await expect(w.getByTestId('mean')).toHaveText('3');
  await expect(w.getByTestId('var')).toHaveText('3');
  await expect(w.getByTestId('pcdf')).toHaveText('0.6472');
  await w.getByRole('button', { name: 'Binomial(n, λ/n)' }).click();
  await setSlider(w, 'n (number of trials)', 100);
  await expect(w.getByTestId('overlay-status')).toContainText('0.0034');
  await setSlider(w, 'n (number of trials)', 2);
  await expect(w.getByTestId('overlay-status')).toContainText('n must be at least λ');
  // lambda = 0
  await setSlider(w, 'λ (average count per interval)', 0);
  await expect(w.getByTestId('status')).toContainText('no events ever happen');
  await expect(w.getByTestId('var')).toHaveText('0');
});

test('P1.D3 gallery: examples, Poisson and Gaussian approximations of the binomial', async ({ page }) => {
  const w = await open(page);
  await w.getByRole('button', { name: /Rare events/ }).click();
  await expect(w.getByTestId('overlay-status')).toContainText('0.0034');
  await expect(w.getByTestId('overlay-status')).toContainText('approximation');
  await setSlider(w, 'n (number of trials)', 10);
  await setSlider(w, 'p (success probability per trial)', 0.5);
  await expect(w.getByTestId('overlay-status')).toContainText('0.0706');
  await w.getByRole('button', { name: /Large n/ }).click();
  await expect(w.getByTestId('overlay-status')).toContainText('0.0002');
  await expect(w.getByTestId('pk')).toHaveText('0.0485'); // P(X = 55) for Binomial(100, 0.5)
  await expect(w.getByTestId('pcdf')).toHaveText('0.8644');
  // Gaussian overlay needs a variance above 0
  await setSlider(w, 'p (success probability per trial)', 1);
  await expect(w.getByTestId('overlay-status')).toContainText('variance above 0');
  await checkLabels(w);
});

test('P1.D3 gallery: categorical probabilities add to 1 and have no mean', async ({ page }) => {
  const w = await open(page);
  await pick(w, 'Categorical');
  await setSlider(w, 'Logit of class 1', 2);
  await setSlider(w, 'Logit of class 2', 1);
  await setSlider(w, 'Logit of class 3', 0);
  await expect(w.getByTestId('pk')).toHaveText('0.6652');
  await expect(w.getByTestId('onehot')).toHaveText('(1, 0, 0)');
  await expect(w.getByTestId('total')).toHaveText('1');
  await expect(w.getByTestId('mean')).toContainText('not defined');
  const read = w.getByRole('group', { name: 'Class to read' });
  await read.getByRole('button', { name: '2', exact: true }).click();
  await expect(w.getByTestId('pk')).toHaveText('0.2447');
  await expect(w.getByTestId('onehot')).toHaveText('(0, 1, 0)');
  // five classes: five sliders, still adding to 1
  await w.getByRole('group', { name: 'Number of classes' }).getByRole('button', { name: '5', exact: true }).click();
  await expect(w.locator('.slider')).toHaveCount(5);
  await expect(w.getByTestId('total')).toHaveText('1');
  // equal logits: uniform
  for (let i = 1; i <= 5; i++) await setSlider(w, `Logit of class ${i}`, 0);
  await expect(w.getByTestId('status')).toContainText('every class has probability 1/5');
  await expect(w.getByTestId('pk')).toHaveText('0.2');
  await checkLabels(w);
});

test('P1.D3 gallery: labels stay in the plot and nothing is wider than the box, for every distribution', async ({ page }) => {
  const w = await open(page);
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const name of ['Bernoulli', 'Binomial', 'Categorical', 'Uniform (whole numbers)', 'Uniform (any real number)', 'Gaussian', 'Poisson']) {
      await pick(w, name);
      await expect(w.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
      await checkLabels(w);
    }
  }
  // widest settings
  await pick(w, 'Binomial');
  await setSlider(w, 'n (number of trials)', 100);
  await setSlider(w, 'p (success probability per trial)', 0.5);
  await checkLabels(w);
  await pick(w, 'Poisson');
  await setSlider(w, 'λ (average count per interval)', 20);
  await checkLabels(w);
});

test('P1.D3 gallery: controls are touch-sized and keyboard operable', async ({ page }) => {
  const w = await open(page);
  const chips = w.getByRole('group', { name: 'Choose a distribution' }).getByRole('button');
  expect(await chips.count()).toBe(7);
  for (let i = 0; i < 7; i++) {
    const b = (await chips.nth(i).boundingBox())!;
    expect(b.height).toBeGreaterThanOrEqual(30);
  }
  // keyboard: focus the first range input and press the right arrow
  const input = w.locator('input[type=range]').first();
  await input.focus();
  const before = await t(w, 'mean');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect(await t(w, 'mean')).not.toBe(before);
  // Lite Mode changes nothing visible in this widget (no animation), and the widget still works
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
  await pick(w, 'Gaussian');
  await expect(w.getByTestId('peak')).toHaveText('0.3989');
});

test('P1.D3 Python cells run in the browser', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  await expect(runners.nth(0).locator('.runner-out')).toContainText('P(X=3) = 0.2668', { timeout: 90_000 });
  await expect(runners.nth(0).locator('.runner-out')).toContainText('P(within 3 sd) = 0.9973');
  await ready(runners.nth(1));
  await runners.nth(1).getByRole('button', { name: /Run/ }).click();
  await expect(runners.nth(1).locator('.runner-out')).toContainText('categorical (0.7, 0.2, 0.1)', { timeout: 90_000 });
});

test('P1.D3 display equations fit their box, with every Go-deeper box, tab and answer open', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.locator('details.go-deeper').evaluateAll((els) => els.forEach((e) => ((e as HTMLDetailsElement).open = true)));
  for (const name of ['Math', 'Code']) for (const tab of await page.getByRole('tab', { name }).all()) await tab.click();
  for (const b of await page.getByRole('button', { name: 'Show answer' }).all()) await b.click();
  const wide = await page.evaluate(() => [...document.querySelectorAll('.katex-display')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => (e.textContent ?? '').slice(0, 40)));
  expect(wide).toEqual([]);
});

test('P1.D3 gallery: a tiny positive probability is never shown as 0', async ({ page }) => {
  const w = await open(page);
  await pick(w, 'Gaussian');
  await setSlider(w, 'Lower end', -4);
  await setSlider(w, 'Upper end', -4);
  await expect(w.getByTestId('pcdf')).toHaveText('< 0.0001');
  await setSlider(w, 'Lower end', -1);
  await setSlider(w, 'Upper end', 0);
  await expect(w.getByTestId('pcdf')).toHaveText('0.5');
  await pick(w, 'Poisson');
  await setSlider(w, 'λ (average count per interval)', 0.5);
  await setSlider(w, 'Value k to read', 3);
  await expect(w.getByTestId('pk')).not.toHaveText('0');
});
