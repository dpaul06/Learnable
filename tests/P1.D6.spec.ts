import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/math/probability/bayes-theorem/';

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
const txt = async (l: Locator) => ((await l.textContent()) ?? '').replace(/\s+/g, ' ').trim();

async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('.widget.bgrid');
  await ready(w);
  return w;
}

/** Set a range input to a value and fire the events Svelte listens for. */
async function setSlider(w: Locator, index: number, value: number) {
  await w.locator('input[type=range]').nth(index).fill(String(value));
}
const PREV = 0, SENS = 1, SPEC = 2;

const exact = async (w: Locator) => ({
  TP: await num(w.getByTestId('exact-TP')),
  FN: await num(w.getByTestId('exact-FN')),
  FP: await num(w.getByTestId('exact-FP')),
  TN: await num(w.getByTestId('exact-TN')),
});
const shown = async (w: Locator) => {
  const o: Record<string, number> = {};
  for (const k of ['TP', 'FN', 'FP', 'TN']) o[k] = Number((await txt(w.getByTestId(`grid-${k}`))).replace(/\D+.*$/, ''));
  return o;
};
const marks = (w: Locator) => w.locator('svg.grid .m');

test('P1.D6 lesson loads, fits the screen, and sits at the expected URL', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); }
  });
  await expect(page.locator('h1')).toContainText("Bayes' theorem");
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(errors).toEqual([]);
  await page.goto('/curriculum/');
  await expect(page.locator(`a[href="${URL}"]`).first()).toBeVisible();
});

test('P1.D6 widget: the default shows 9, 1, 99, 891, a posterior of 1/12, and 1000 marks', async ({ page }) => {
  const w = await open(page);
  expect(await exact(w)).toEqual({ TP: 9, FN: 1, FP: 99, TN: 891 });
  expect(await shown(w)).toEqual({ TP: 9, FN: 1, FP: 99, TN: 891 });
  await expect(marks(w)).toHaveCount(1000);
  await expect(w.getByTestId('post-pos')).toContainText('9 / 108 = 8.3%');
  await expect(w.getByTestId('post-neg')).toContainText('1 / 892 = 0.11%');
  await expect(w.getByTestId('odds')).toContainText('likelihood ratio (sensitivity / (1 − specificity)) 9 = posterior odds 0.091');
  await expect(w.getByTestId('rounding')).toContainText('all four are whole numbers');
  const st = await txt(w.getByTestId('status'));
  expect(st).toContain('Of the 108 people expected to test positive, 9 have the condition');
  expect(st).toContain('99) outnumber true positives (9)');
  // marks by kind: 9 filled squares + 1 hollow square, 99 filled circles, 891 hollow circles
  for (const [k, n] of [['TP', 9], ['FN', 1], ['FP', 99], ['TN', 891]] as const) await expect(w.locator(`svg.grid [data-kind="${k}"]`)).toHaveCount(n);
});

test('P1.D6 widget: posteriors for the verified settings (prevalence 0.1, 10 and 50 percent; sensitivity and specificity variants)', async ({ page }) => {
  const w = await open(page);
  const post = () => txt(w.getByTestId('post-pos'));
  await setSlider(w, PREV, 10);
  await expect(w.getByTestId('post-pos')).toContainText('= 50%');
  await setSlider(w, PREV, 50);
  await expect(w.getByTestId('post-pos')).toContainText('= 90%');
  await setSlider(w, PREV, 0.1);
  expect(await post()).toContain('0.89%');
  await setSlider(w, PREV, 1);
  await setSlider(w, SPEC, 99);
  expect(await post()).toContain('47.6%'); // 10/21
  await setSlider(w, SENS, 99);
  await expect(w.getByTestId('post-pos')).toContainText('= 50%');
  await setSlider(w, SPEC, 90);
  expect(await post()).toContain('9.1%');
  // a likelihood ratio of 1 changes nothing
  await setSlider(w, SENS, 30);
  await setSlider(w, SPEC, 70);
  expect(await post()).toContain('= 1%');
  await expect(w.getByTestId('status')).toContainText('A positive result changes nothing');
});

test('P1.D6 widget: rounding keeps 1000 marks, shows exact counts, and explains itself', async ({ page }) => {
  const w = await open(page);
  await setSlider(w, SPEC, 91);
  expect(await exact(w)).toEqual({ TP: 9, FN: 1, FP: 89.1, TN: 900.9 });
  const g = await shown(w);
  expect(g.TP + g.FN + g.FP + g.TN).toBe(1000);
  expect(g).toEqual({ TP: 9, FN: 1, FP: 89, TN: 901 }); // largest remainder: .9 rounds up, .1 down
  await expect(marks(w)).toHaveCount(1000);
  await expect(w.getByTestId('rounding')).toContainText('not a whole number here');
  await expect(w.getByTestId('post-pos')).toContainText('9.2%');
  // many awkward settings: always exactly 1000 marks and grid counts within 1 of the exact counts
  for (const [pv, se, sp] of [[0.1, 50, 50], [0.3, 83, 77], [3.7, 61, 99], [49.9, 1, 1], [12.3, 100, 0], [0.1, 0, 100]]) {
    await setSlider(w, PREV, pv); await setSlider(w, SENS, se); await setSlider(w, SPEC, sp);
    const e = await exact(w), s = await shown(w);
    expect(s.TP + s.FN + s.FP + s.TN, `sum at ${pv},${se},${sp}`).toBe(1000);
    for (const k of ['TP', 'FN', 'FP', 'TN'] as const) expect(Math.abs(s[k] - e[k]), `${k} at ${pv},${se},${sp}`).toBeLessThan(1);
    await expect(marks(w)).toHaveCount(1000);
  }
});

test('P1.D6 widget: edge cases are undefined or exact, never NaN', async ({ page }) => {
  const w = await open(page);
  // nobody tests positive
  await setSlider(w, SENS, 0);
  await setSlider(w, SPEC, 100);
  await expect(w.getByTestId('post-pos')).toContainText('undefined');
  await expect(w.getByTestId('status')).toContainText('Nobody tests positive');
  await expect(w.getByTestId('odds')).toContainText('undefined');
  await w.getByRole('button', { name: 'Test the positives a second time' }).click();
  await expect(w.getByTestId('second-post')).toContainText('undefined');
  await w.getByRole('button', { name: 'Test the positives a second time' }).click();
  // sensitivity 0 but specificity 90: positives are all false
  await setSlider(w, SPEC, 90);
  await expect(w.getByTestId('post-pos')).toContainText('= 0%');
  // perfect specificity: every positive is real, infinite likelihood ratio
  await setSlider(w, SENS, 90);
  await setSlider(w, SPEC, 100);
  await expect(w.getByTestId('post-pos')).toContainText('= 100%');
  await expect(w.getByTestId('odds')).toContainText('likelihood ratio (sensitivity / (1 − specificity)) infinite = posterior odds infinite');
  await expect(w.getByTestId('status')).toContainText('so most positives are real');
  // nobody tests negative
  await setSlider(w, SENS, 100);
  await setSlider(w, SPEC, 0);
  await expect(w.getByTestId('post-neg')).toContainText('undefined');
  await expect(w.getByTestId('status')).toContainText('Nobody tests negative');
  // a positive result makes the condition less likely
  await setSlider(w, SENS, 20);
  await setSlider(w, SPEC, 30);
  await expect(w.getByTestId('status')).toContainText('less likely than before');
  expect(await txt(w)).not.toMatch(/NaN|Infinity|undefined undefined/);
});

test('P1.D6 widget: group by result, show only the positives, reset', async ({ page }) => {
  const w = await open(page);
  const kinds = () => marks(w).evaluateAll((els) => els.map((e) => e.getAttribute('data-kind')));
  let k = await kinds();
  expect(k.slice(0, 10)).toEqual(['TP', 'TP', 'TP', 'TP', 'TP', 'TP', 'TP', 'TP', 'TP', 'FN']); // by condition: sick first
  await w.getByRole('button', { name: 'Group by test result' }).click();
  k = await kinds();
  expect(k.slice(0, 108).every((x) => x === 'TP' || x === 'FP')).toBe(true); // by result: the 108 positives first
  expect(k[108]).not.toBe('TP');
  // only the positives: the negatives are faded
  await w.getByRole('button', { name: 'Show only the positives' }).click();
  await expect(w.locator('svg.grid .m.dim')).toHaveCount(892);
  await expect(w.locator('svg.grid .m:not(.dim)')).toHaveCount(108);
  await w.getByRole('button', { name: 'Show only the positives' }).click();
  await expect(w.locator('svg.grid .m.dim')).toHaveCount(0);
  // reset
  const reset = w.getByRole('button', { name: /Reset/ });
  await expect(reset).toBeDisabled();
  await setSlider(w, PREV, 7);
  await expect(reset).toBeEnabled();
  await reset.click();
  expect(await exact(w)).toEqual({ TP: 9, FN: 1, FP: 99, TN: 891 });
});

test('P1.D6 widget: the second independent test gives 45 percent after two positives and returns to 1 percent after positive then negative', async ({ page }) => {
  const w = await open(page);
  await w.getByRole('button', { name: 'Test the positives a second time' }).click();
  const counts = await txt(w.getByTestId('second-counts'));
  expect(counts).toContain('8.1 with the condition and positive again');
  expect(counts).toContain('9.9 without it and positive again');
  await expect(w.getByTestId('second-post')).toContainText('8.1 / 18 = 45%');
  await w.getByRole('button', { name: 'Second test negative' }).click();
  await expect(w.getByTestId('second-post')).toContainText('0.9 / 90 = 1%'); // positive then negative: back to the prior
  await w.getByRole('button', { name: 'Second test positive' }).click();
  await setSlider(w, SPEC, 99);
  // sens 90, spec 99, prevalence 1: first positives TP 9, FP 9.9; second positive: 8.1 and 0.099
  await expect(w.getByTestId('second-post')).toContainText('98.8%');
});

test('P1.D6 widget: works in Lite Mode and with the keyboard', async ({ page }) => {
  const w = await open(page);
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
  const slider = w.locator('input[type=range]').nth(PREV);
  await slider.focus();
  for (let i = 0; i < 90; i++) await page.keyboard.press('ArrowRight'); // 1.0 -> 10.0 in steps of 0.1
  await expect(w.getByTestId('post-pos')).toContainText('= 50%');
  const btn = w.getByRole('button', { name: 'Show only the positives' });
  await btn.focus();
  await page.keyboard.press('Enter');
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
});

test('P1.D6 widget: the 360 px layout has no overflow and the grid keeps its aspect', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const w = await open(page);
  await w.getByRole('button', { name: 'Test the positives a second time' }).click();
  const over = await w.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(over, 'widget wider than its box').toBeLessThanOrEqual(0);
  const ov2 = await w.evaluate((el) => [...el.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > el.getBoundingClientRect().right + 1).map((e) => e.tagName + '.' + (e.getAttribute('class') ?? '')).slice(0, 5));
  expect(ov2).toEqual([]);
  const g = (await w.locator('svg.grid').boundingBox())!;
  expect(g.width / g.height).toBeCloseTo(25 / 40, 1); // 25 columns on a phone
});

test('P1.D6 display equations fit their box (Go-deeper boxes, answers and every tab open)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
  for (const b of await page.getByRole('button', { name: 'Show answer' }).all()) await b.click();
  const wide = () => page.evaluate(() => [...document.querySelectorAll('.katex-display')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => (e.textContent ?? '').slice(0, 40)));
  expect(await wide()).toEqual([]);
  for (const name of ['Math', 'Code', 'Intuition']) {
    await page.getByRole('tab', { name }).first().click();
    expect(await wide(), `tab ${name}`).toEqual([]);
  }
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(360);
});

test('P1.D6 Python cells run in the browser', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  const o0 = runners.nth(0).locator('.runner-out');
  await expect(o0).toContainText('TP=9 FN=1 FP=99 TN=891   positives=108', { timeout: 90_000 });
  await expect(o0).toContainText('P(condition | positive) = 0.0833');
  await expect(o0).toContainText('after two positives: odds 0.8182  ->  probability 0.4500');
  await ready(runners.nth(1));
  await runners.nth(1).getByRole('button', { name: /Run/ }).click();
  const o1 = runners.nth(1).locator('.runner-out');
  await expect(o1).toContainText('after HH: [0.269 0.688 0.043]', { timeout: 90_000 });
  await expect(o1).toContainText('prior spam = 0.20: P(spam | \'free\') = 0.789');
});
