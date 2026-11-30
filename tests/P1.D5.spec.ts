import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/math/probability/joint-marginal-and-conditional-probability/';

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
const preset = (w: Locator, name: string) => w.getByRole('button', { name, exact: true }).click();

async function open(page: Page) {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.widget.joint');
  await ready(w);
  return { w, errors };
}

/** Nothing in the widget may be wider than the widget, and the table's text must stay inside its own box. */
async function checkFits(w: Locator) {
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth), 'widget wider than its box').toBeLessThanOrEqual(0);
  const bad = await w.evaluate((root) => {
    const map = root.querySelector('.map')!.getBoundingClientRect();
    const out: string[] = [];
    root.querySelectorAll('.map *').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      if (r.right > map.right + 1 || r.left < map.left - 1) out.push(`${el.className} ${(el.textContent ?? '').slice(0, 12)}`);
    });
    // text elements inside one cell or edge must not overflow their parent
    root.querySelectorAll('.map .cell, .map .hd, .map .edge').forEach((el) => {
      if (el.scrollWidth > el.clientWidth + 1) out.push(`overflow ${(el.textContent ?? '').slice(0, 12)}`);
    });
    return out;
  });
  expect(bad).toEqual([]);
}

/** No two visible numbers or labels in the table area may overlap. */
async function checkNoOverlap(w: Locator) {
  const hits = await w.evaluate((root) => {
    const els = [...root.querySelectorAll('.map .j, .map .cd, .map .num, .map .hd, .map .corner')].filter((e) => (e.textContent ?? '').trim());
    const boxes = els.map((e) => ({ t: (e.textContent ?? '').trim(), r: e.getBoundingClientRect() }));
    const out: string[] = [];
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i].r, b = boxes[j].r;
        if (a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5) out.push(`${boxes[i].t} / ${boxes[j].t}`);
      }
    return out;
  });
  expect(hits).toEqual([]);
}

test('P1.D5 lesson loads, fits the screen, and sits at the expected URL', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  await expect(page.locator('h1')).toContainText('Joint, marginal and conditional probability');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await ready(page.locator('.widget.joint'));
  expect(errors).toEqual([]);
});

test('P1.D5 widget: the weather table has the verified marginals, and a cell shows joint, marginal and conditional numbers', async ({ page }) => {
  const { w, errors } = await open(page);
  expect(await num(w.getByTestId('px-0'))).toBeCloseTo(0.4, 6);
  expect(await num(w.getByTestId('px-1'))).toBeCloseTo(0.3, 6);
  expect(await num(w.getByTestId('px-2'))).toBeCloseTo(0.3, 6);
  expect(await num(w.getByTestId('py-0'))).toBeCloseTo(0.62, 6);
  expect(await num(w.getByTestId('py-1'))).toBeCloseTo(0.38, 6);
  // (Rainy, Yes) is selected first
  await expect(w.getByTestId('selected-name')).toContainText('weather = Rainy');
  await expect(w.getByTestId('r-joint')).toHaveText('0.240');
  await expect(w.getByTestId('r-cy')).toHaveText('0.240 / 0.300 = 0.800');
  await expect(w.getByTestId('r-cx')).toHaveText('0.240 / 0.380 = 0.632');
  await expect(w.getByTestId('r-prod')).toHaveText('0.114');
  await expect(w.getByTestId('r-dev')).toHaveText('0.126');
  await expect(w.getByTestId('status')).toContainText('Dependent');
  expect(errors).toEqual([]);
});

test('P1.D5 widget: conditioning on a row slices, renormalizes, and shows the conditional beside the marginal', async ({ page }) => {
  const { w } = await open(page);
  await w.getByTestId('row-2').click(); // Rainy
  await expect(w.getByTestId('row-2')).toHaveAttribute('aria-pressed', 'true');
  expect(await num(w.getByTestId('cond-2-0'))).toBeCloseTo(0.2, 6);
  expect(await num(w.getByTestId('cond-2-1'))).toBeCloseTo(0.8, 6);
  expect(await num(w.getByTestId('cy-0'))).toBeCloseTo(0.2, 6);
  expect(await num(w.getByTestId('cy-1'))).toBeCloseTo(0.8, 6);
  await expect(w.getByTestId('r-slice')).toContainText('No: 0.200, Yes: 0.800');
  await expect(w.getByTestId('r-slice')).toContainText('adding to 1.000');
  await expect(w.getByTestId('status')).toContainText('Conditioning on weather = Rainy');
  await expect(w.getByTestId('status')).toContainText('changes what you expect');
  // the other rows are faded, the slice is highlighted
  await expect(w.getByTestId('cell-0-0')).toHaveClass(/dim/);
  await expect(w.getByTestId('cell-2-0')).toHaveClass(/slice/);
  // tapping the same label again clears the conditioning
  await w.getByTestId('row-2').click();
  await expect(w.getByTestId('cond-2-0')).toHaveCount(0);
  await expect(w.getByTestId('status')).toContainText('Tap a row label');
  // a column: P(X | Y = Yes) = (2/19, 5/19, 12/19)
  await w.getByTestId('col-1').click();
  expect(await num(w.getByTestId('cx-0'))).toBeCloseTo(0.11, 2);
  expect(await num(w.getByTestId('cx-1'))).toBeCloseTo(0.26, 2);
  expect(await num(w.getByTestId('cx-2'))).toBeCloseTo(0.63, 2);
});

test('P1.D5 widget: presets give the verified independence checks and statuses', async ({ page }) => {
  const { w } = await open(page);
  await preset(w, 'Independent');
  await expect(w.getByTestId('r-dev')).toHaveText('0.000');
  await expect(w.getByTestId('status')).toContainText('Independent');
  await w.getByTestId('row-3').click();
  // every conditional row equals the marginal of Y (0.4, 0.3, 0.2, 0.1)
  for (const [j, v] of [[0, 0.4], [1, 0.3], [2, 0.2], [3, 0.1]]) expect(await num(w.getByTestId(`cy-${j}`))).toBeCloseTo(v, 6);
  await expect(w.getByTestId('status')).toContainText('changes nothing');
  await preset(w, 'Dependent (diagonal)');
  await expect(w.getByTestId('r-dev')).toHaveText(/0\.12[78]/);
  await w.getByTestId('row-1').click();
  expect(await num(w.getByTestId('cy-1'))).toBeCloseTo(0.76, 6);
  expect(await num(w.getByTestId('cy-0'))).toBeCloseTo(0.08, 6);
  expect(await num(w.getByTestId('py-0'))).toBeCloseTo(0.25, 6);
  await preset(w, 'Y = X squared');
  await expect(w.getByTestId('r-dev')).toHaveText('0.160');
  await expect(w.getByTestId('status')).toContainText('Dependent');
  expect(await num(w.getByTestId('py-0'))).toBeCloseTo(0.2, 6);
  expect(await num(w.getByTestId('py-2'))).toBeCloseTo(0.4, 6);
  await w.getByTestId('row-0').click(); // X = -2: all the probability goes to Y = 4
  expect(await num(w.getByTestId('cy-2'))).toBeCloseTo(1, 6);
  await w.getByTestId('col-2').click(); // Y = 4: half at X = -2, half at X = 2
  expect(await num(w.getByTestId('cx-0'))).toBeCloseTo(0.5, 6);
  expect(await num(w.getByTestId('cx-4'))).toBeCloseTo(0.5, 6);
});

test('P1.D5 widget: conditioning on an impossible row says so instead of dividing by zero', async ({ page }) => {
  const { w } = await open(page);
  await preset(w, 'Weather and umbrella');
  // empty the Sunny row
  await w.getByTestId('cell-0-0').click();
  for (let i = 0; i < 36; i++) await w.getByTestId('minus').click();
  await w.getByTestId('cell-0-1').click();
  for (let i = 0; i < 4; i++) await w.getByTestId('minus').click();
  await w.getByTestId('row-0').click();
  await expect(w.getByTestId('status')).toContainText('not defined');
  await expect(w.getByTestId('r-slice')).toHaveCount(0);
});

test('P1.D5 widget: editing a cell renormalizes the table; the minus button cannot empty the table', async ({ page }) => {
  const { w } = await open(page);
  await expect(w.getByTestId('total')).toHaveText('100');
  await w.getByTestId('cell-2-1').click();
  await w.getByTestId('plus').click();
  await expect(w.getByTestId('weight')).toHaveText('25');
  await expect(w.getByTestId('total')).toHaveText('101');
  expect(await num(w.getByTestId('r-joint'))).toBeCloseTo(25 / 101, 3);
  expect(await num(w.getByTestId('px-2'))).toBeCloseTo(31 / 101, 2);
  const sum = async () => {
    let s = 0;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) s += await num(w.getByTestId(`p-${i}-${j}`));
    return s;
  };
  expect(await sum()).toBeCloseTo(1, 1);
  // Make the table independent by hand: Y = X squared with all weights equal
  await w.getByRole('button', { name: 'Reset table' }).click();
  await expect(w.getByTestId('total')).toHaveText('100');
  // keyboard: arrows move between cells, + and - change the weight
  await w.getByTestId('cell-0-0').focus();
  await page.keyboard.press('ArrowDown');
  await expect(w.getByTestId('cell-1-0')).toBeFocused();
  await expect(w.getByTestId('selected-name')).toContainText('weather = Cloudy');
  await page.keyboard.press('+');
  await expect(w.getByTestId('weight')).toHaveText('21');
  await page.keyboard.press('-');
  await page.keyboard.press('-');
  await expect(w.getByTestId('weight')).toHaveText('19');
  // reaching zero everywhere is blocked: the minus button is disabled when the last weight is selected
  await preset(w, 'Y = X squared');
  for (const [i, j] of [[0, 2], [1, 1], [2, 0], [3, 1], [4, 2]]) {
    await w.getByTestId(`cell-${i}-${j}`).click();
    const btn = w.getByTestId('minus');
    for (let k = 0; k < 20 && (await btn.isEnabled()); k++) await btn.click();
  }
  await expect(w.getByTestId('total')).toHaveText('1');
  await expect(w.getByTestId('minus')).toBeDisabled();
});

test('P1.D5 widget: an edited independent table stays independent only when scaled consistently', async ({ page }) => {
  const { w } = await open(page);
  await preset(w, 'Independent');
  await expect(w.getByTestId('r-dev')).toHaveText('0.000');
  await w.getByTestId('cell-0-0').click();
  await w.getByTestId('plus').click();
  expect(await num(w.getByTestId('r-dev'))).toBeGreaterThan(0.001);
  await expect(w.getByTestId('status')).toContainText('Dependent');
});

test('P1.D5 widget: table, labels and numbers fit and do not overlap (every preset, with and without a slice)', async ({ page }) => {
  const { w } = await open(page);
  for (const name of ['Weather and umbrella', 'Independent', 'Dependent (diagonal)', 'Y = X squared']) {
    await preset(w, name);
    await checkFits(w);
    await checkNoOverlap(w);
    await w.getByTestId('row-0').click();
    await checkFits(w);
    await checkNoOverlap(w);
    await w.getByTestId('col-1').click();
    await checkFits(w);
    await checkNoOverlap(w);
    await w.getByTestId('col-1').click();
  }
});

test('P1.D5 widget: Lite Mode switches off the bar and cell transitions', async ({ page }) => {
  const { w } = await open(page);
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
  await expect(w).toHaveClass(/lite/);
  expect(await w.locator('.cell').first().evaluate((el) => getComputedStyle(el).transitionDuration)).toBe('0s');
});

test('P1.D5 widget: colour is not the only signal (every cell shows its number; the conditional is labelled by text and by stripes)', async ({ page }) => {
  const { w } = await open(page);
  await w.getByTestId('col-0').click();
  await expect(w.getByTestId('p-0-0')).toHaveText('0.36');
  await expect(w.getByTestId('cond-0-0')).toHaveText('0.58');
  await expect(w.locator('.legend')).toContainText('conditional');
  expect(await w.locator('.bar.c').first().evaluate((el) => getComputedStyle(el).backgroundImage)).toContain('repeating-linear-gradient');
});

test('P1.D5 widget: conditional means for numeric tables, none for the weather table', async ({ page }) => {
  const { w } = await open(page);
  await expect(w.getByTestId('r-ey')).toHaveCount(0);
  await expect(w.getByTestId('readouts')).toContainText('conditional means are not shown');
  await preset(w, 'Hours and score');
  expect(await num(w.getByTestId('r-ex'))).toBeCloseTo(2, 6);
  expect(await num(w.getByTestId('r-ey'))).toBeCloseTo(70.8, 6);
  expect(await num(w.getByTestId('r-total'))).toBeCloseTo(70.8, 6);
  for (const [i, m] of [[0, 58], [1, 72], [2, 82]]) {
    await w.getByTestId(`row-${i}`).click();
    expect(await num(w.getByTestId('r-slicemean'))).toBeCloseTo(m, 6);
  }
  await w.getByTestId('col-0').click(); // E[X | Y = 50] = 1.4
  expect(await num(w.getByTestId('r-slicemean'))).toBeCloseTo(1.4, 6);
  await preset(w, 'Y = X squared');
  await w.getByTestId('row-0').click();
  expect(await num(w.getByTestId('r-slicemean'))).toBeCloseTo(4, 6);
  expect(await num(w.getByTestId('r-ey'))).toBeCloseTo(2, 6);
  // the law of total expectation still holds after an edit
  await w.getByTestId('cell-2-0').click();
  await w.getByTestId('plus').click();
  expect(await num(w.getByTestId('r-total'))).toBeCloseTo(await num(w.getByTestId('r-ey')), 2);
});

test('P1.D5 widget: the grid has one tab stop (roving tabindex)', async ({ page }) => {
  const { w } = await open(page);
  expect(await w.locator('.cell[tabindex="0"]').count()).toBe(1);
  await w.getByTestId('cell-0-0').click();
  await expect(w.getByTestId('cell-0-0')).toHaveAttribute('tabindex', '0');
  expect(await w.locator('.cell[tabindex="0"]').count()).toBe(1);
});

test('P1.D5 display equations fit their box (Go-deeper boxes, answers and every tab open)', async ({ page }) => {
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

test('P1.D5 Python cells run in the browser', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  const o0 = runners.nth(0).locator('.runner-out');
  await expect(o0).toContainText('largest |P(x,y) - P(x)P(y)|: 0.126 -> independent? False', { timeout: 90_000 });
  await expect(o0).toContainText('law of total probability, P(Yes) = 0.38');
  await ready(runners.nth(1));
  await runners.nth(1).getByRole('button', { name: /Run/ }).click();
  const o1 = runners.nth(1).locator('.runner-out');
  await expect(o1).toContainText('P(second heads | first heads) = 53/70 = 0.757', { timeout: 90_000 });
  await expect(o1).toContainText('all three together: 1/4 but product is 1/8');
  await expect(o1).toContainText('P(three hearts) = 11/850');
});
