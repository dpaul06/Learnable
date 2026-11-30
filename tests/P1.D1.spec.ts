import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/math/probability/probability-basics/';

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
const g = (x: number) => String(+x.toFixed(3));

/** Text inside the plots must stay inside the SVG and tick labels must not overlap each other. */
async function checkLabels(w: Locator) {
  const svgs = w.locator('svg');
  const count = await svgs.count();
  for (let s = 0; s < count; s++) {
    const svg = svgs.nth(s);
    const sb = (await svg.boundingBox())!;
    const texts = svg.locator('text');
    const boxes: { x: number; y: number; w: number; h: number; t: string }[] = [];
    for (let i = 0; i < (await texts.count()); i++) {
      const b = await texts.nth(i).boundingBox();
      if (!b) continue;
      boxes.push({ ...b, w: b.width, h: b.height, t: (await texts.nth(i).textContent()) ?? '' });
      expect(b.x, `label "${await texts.nth(i).textContent()}" leaves the plot on the left`).toBeGreaterThanOrEqual(sb.x - 1);
      expect(b.x + b.width, `label "${await texts.nth(i).textContent()}" leaves the plot on the right`).toBeLessThanOrEqual(sb.x + sb.width + 1);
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

test('P1.D1 lesson loads, fits the screen, and sits at the expected URL', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); }
  });
  await expect(page.locator('h1')).toContainText('Probability basics');
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(errors).toEqual([]);
  // the curriculum links to it
  await page.goto('/curriculum/');
  await expect(page.locator(`a[href="${URL}"]`).first()).toBeVisible();
});

test('P1.D1 simulator: counts, frequencies and true probabilities are consistent (fair coin, two dice)', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('.widget.dice');
  await ready(w);
  await expect(w.getByTestId('status')).toContainText('No flips yet');
  await w.getByRole('button', { name: 'Flip 100 times' }).click();
  expect(await num(w.getByTestId('n'))).toBe(100);
  const k = await num(w.getByTestId('count'));
  expect(k).toBeGreaterThanOrEqual(0);
  expect(k).toBeLessThanOrEqual(100);
  await expect(w.getByTestId('freq')).toHaveText(g(k / 100));
  await expect(w.getByTestId('truep')).toHaveText('0.5');
  await expect(w.getByTestId('status')).toContainText(`“heads” happened ${k} time`);
  await expect(w.getByTestId('status')).toContainText(`${k}/100 = ${g(k / 100)}`);
  await expect(w.getByTestId('status')).toContainText('true probability is 1/2 = 0.5');
  await expect(w.getByTestId('status')).toContainText(`the gap is ${g(Math.abs(k / 100 - 0.5))}`);
  const d = k - 50;
  await expect(w.getByTestId('diff')).toHaveText((d >= 0 ? '+' : '') + String(+d.toFixed(1)).replace('-', '−'));
  await w.locator('details.tbl summary').click();
  let sum = 0;
  const cells = w.getByTestId('cnt');
  for (let i = 0; i < (await cells.count()); i++) sum += await num(cells.nth(i));
  expect(sum).toBe(100);
  await checkLabels(w);

  // two dice
  await w.getByRole('button', { name: 'Two dice, sum' }).click();
  expect(await num(w.getByTestId('n'))).toBe(0);
  await w.getByRole('button', { name: 'Roll 1000 times' }).click();
  await w.getByRole('button', { name: 'Roll 100 times' }).click();
  expect(await num(w.getByTestId('n'))).toBe(1100);
  await expect(w.getByTestId('truep')).toHaveText('0.167');
  await expect(w.getByTestId('status')).toContainText('true probability is 6/36 = 0.167');
  const tail = w.getByTestId('cnt');
  expect(await tail.count()).toBe(11);
  sum = 0;
  for (let i = 0; i < 11; i++) sum += await num(tail.nth(i));
  expect(sum).toBe(1100);
  // the bar for 7 is the sum-7 count
  expect(await num(tail.nth(5))).toBe(await num(w.getByTestId('count')));
  await checkLabels(w);
  const sel = w.getByLabel('Event to follow');
  const expected: Record<string, string> = { 'sum is 2': '1/36 = 0.028', 'sum is at least 10': '6/36 = 0.167', 'doubles (both dice equal)': '6/36 = 0.167', 'at least one six': '11/36 = 0.306' };
  for (const [label, text] of Object.entries(expected)) {
    await sel.selectOption({ label });
    await expect(w.getByTestId('status')).toContainText(`true probability is ${text}`);
  }
  // an event that is not a set of whole bars says so
  await expect(w.getByText('so no bars are darkened')).toBeVisible();
  await sel.selectOption({ label: 'sum is 7' });
  await expect(w.getByText('so no bars are darkened')).toHaveCount(0);
  // reset
  await w.getByRole('button', { name: 'Reset' }).click();
  expect(await num(w.getByTestId('n'))).toBe(0);
});

test('P1.D1 simulator: one die and the biased coin use their own true probabilities', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('.widget.dice');
  await ready(w);
  await w.getByRole('button', { name: 'One die' }).click();
  const sel = w.getByLabel('Event to follow');
  const exp: Record<string, [string, string]> = { 'a six': ['1/6 = 0.167', '0.167'], 'an even number': ['3/6 = 0.5', '0.5'], 'at most 2': ['2/6 = 0.333', '0.333'], 'not a six': ['5/6 = 0.833', '0.833'] };
  for (const [label, [status, p]] of Object.entries(exp)) {
    await sel.selectOption({ label });
    await expect(w.getByTestId('truep')).toHaveText(p);
    await w.getByRole('button', { name: 'Roll 10 times' }).click();
    await expect(w.getByTestId('status')).toContainText(`true probability is ${status}`);
    await w.getByRole('button', { name: 'Reset' }).click();
  }
  await w.getByRole('button', { name: 'Biased coin' }).click();
  const slider = w.locator('input[type=range]');
  await expect(w.getByTestId('truep')).toHaveText('0.3');
  await slider.evaluate((el: HTMLInputElement) => { el.value = '0.75'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await expect(w.getByTestId('truep')).toHaveText('0.75');
  await w.getByRole('button', { name: 'Flip 1000 times' }).click();
  await expect(w.getByTestId('status')).toContainText('true probability is 0.75');
  await sel.selectOption({ label: 'tails' });
  await expect(w.getByTestId('truep')).toHaveText('0.25');
  // changing p starts a new run
  await slider.evaluate((el: HTMLInputElement) => { el.value = '0.5'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  expect(await num(w.getByTestId('n'))).toBe(0);
  // zoom keeps labels inside the plot
  await w.getByRole('button', { name: 'Flip 1000 times' }).click();
  await w.getByRole('button', { name: /Zoom in/ }).click();
  await expect(w.getByText(/Zoomed: the vertical range/)).toBeVisible();
  await checkLabels(w);
});

test('P1.D1 simulator: limit of 100,000 rolls, keyboard use, Lite Mode has no auto-rolling', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('.widget.dice');
  await ready(w);
  const b1000 = w.getByRole('button', { name: 'Flip 1000 times' });
  for (let i = 0; i < 100; i++) await b1000.click();
  expect(await num(w.getByTestId('n'))).toBe(100000);
  await expect(b1000).toBeDisabled();
  await expect(w.getByTestId('status')).toContainText('limit of 100,000 flips is reached');
  await checkLabels(w);
  await w.getByRole('button', { name: 'Reset' }).click();
  // keyboard: focus a button and press Enter
  await w.getByRole('button', { name: 'Flip 10 times' }).focus();
  await page.keyboard.press('Enter');
  expect(await num(w.getByTestId('n'))).toBe(10);
  // auto-rolling works, and stops again
  await w.getByRole('button', { name: 'Auto' }).click();
  await expect.poll(async () => num(w.getByTestId('n'))).toBeGreaterThan(30);
  await w.getByRole('button', { name: 'Stop auto' }).click();
  const n1 = await num(w.getByTestId('n'));
  await page.waitForTimeout(500);
  expect(await num(w.getByTestId('n'))).toBe(n1);
});

test('P1.D1 simulator: Lite Mode hides Auto and explains', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('lml-lite', 'on'));
  await page.goto(URL);
  const w = page.locator('.widget.dice');
  await ready(w);
  await expect(w.getByRole('button', { name: /Auto/ })).toHaveCount(0);
  await expect(w.getByText('Auto-rolling is off in Lite Mode')).toBeVisible();
  await w.getByRole('button', { name: 'Flip 10 times' }).click();
  expect(await num(w.getByTestId('n'))).toBe(10);
});

test('P1.D1 event grid: counts, inclusion-exclusion and mutually exclusive events', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('.widget.evgrid');
  await ready(w);
  await expect(w.getByTestId('pa')).toContainText('|A| = 11, so P(A) = 11/36 = 0.306');
  await expect(w.getByTestId('pb')).toContainText('|B| = 6, so P(B) = 6/36 = 0.167');
  await expect(w.getByTestId('pand')).toContainText('|A ∩ B| = 5');
  await expect(w.getByTestId('por')).toContainText('|A ∪ B| = 12, so P(A or B) = 12/36 = 0.333');
  await expect(w.getByTestId('ie')).toContainText('= 12 / 36, and counting A ∪ B directly gives 12 / 36');
  await expect(w.getByTestId('disjoint')).toContainText('5 outcomes are in both');
  await w.getByRole('button', { name: 'not A', exact: true }).click();
  await expect(w.getByTestId('view')).toContainText('25 outcomes');
  await expect(w.getByTestId('view')).toContainText('1 − P(A) = 1 − 11/36');
  // A = sum is 7, B = doubles: mutually exclusive
  await w.getByLabel('Event A').selectOption({ label: 'sum is 7' });
  await w.getByLabel('Event B').selectOption({ label: 'doubles (both dice equal)' });
  await expect(w.getByTestId('disjoint')).toContainText('mutually exclusive');
  await expect(w.getByTestId('pand')).toContainText('|A ∩ B| = 0');
  await expect(w.getByTestId('por')).toContainText('|A ∪ B| = 12');
  // tap a cell: A gains an outcome; the sum-7 cell (1,1) is not in A
  await w.getByRole('button', { name: /First die 1, second die 1,/ }).click();
  await expect(w.getByTestId('pa')).toContainText('|A| = 7');
  await expect(w.getByTestId('pand')).toContainText('|A ∩ B| = 1');
  await expect(w.getByTestId('ie')).toContainText('= 12 / 36, and counting A ∪ B directly gives 12 / 36');
  // keyboard toggles the same cell back
  const cell = w.getByRole('button', { name: /First die 1, second die 1,/ });
  await cell.focus();
  await page.keyboard.press('Space');
  await expect(w.getByTestId('pa')).toContainText('|A| = 6');
  // edit B
  await w.getByRole('button', { name: 'B', exact: true }).last().click();
  await cell.click();
  await expect(w.getByTestId('pb')).toContainText('|B| = 5');
  // inclusion-exclusion always matches
  await expect(w.getByTestId('ie')).toContainText(`= ${6 + 5 - 0} / 36`);
});

test('P1.D1 event grid: cells are touch-sized and nothing is wider than the box', async ({ page }) => {
  await page.goto(URL);
  const w = page.locator('.widget.evgrid');
  await ready(w);
  const cells = w.locator('button.cell');
  expect(await cells.count()).toBe(36);
  for (const i of [0, 5, 35]) {
    const b = (await cells.nth(i).boundingBox())!;
    expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44);
  }
  const over = await w.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(over).toBeLessThanOrEqual(0);
  // dark mode: the widget is still readable (cells have a visible border and text)
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(cells.first()).toBeVisible();
});

test('P1.D1 Python cells run in the browser', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  await expect(runners.nth(0).locator('.runner-out')).toContainText('P(sum is 7) = 1/6', { timeout: 90_000 });
  await expect(runners.nth(0).locator('.runner-out')).toContainText('birthday, 23 people: 0.5073');
  await ready(runners.nth(1));
  await runners.nth(1).getByRole('button', { name: /Run/ }).click();
  await expect(runners.nth(1).locator('.runner-out')).toContainText('relative frequency 0.540', { timeout: 90_000 });
  await expect(runners.nth(1).locator('.runner-out')).toContainText('5030 heads');
});
