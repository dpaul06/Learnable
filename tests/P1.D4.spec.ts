import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/math/probability/expectation-and-variance/';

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

/** Text inside the plots must stay inside the SVG and must not overlap other text. */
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
      const t = (await texts.nth(i).textContent()) ?? '';
      boxes.push({ x: b.x, y: b.y, w: b.width, h: b.height, t });
      expect(b.x, `label "${t}" leaves the plot on the left`).toBeGreaterThanOrEqual(sb.x - 1);
      expect(b.x + b.width, `label "${t}" leaves the plot on the right`).toBeLessThanOrEqual(sb.x + sb.width + 1);
      expect(b.y + b.height, `label "${t}" leaves the plot at the bottom`).toBeLessThanOrEqual(sb.y + sb.height + 2);
      expect(b.y, `label "${t}" leaves the plot at the top`).toBeGreaterThanOrEqual(sb.y - 2);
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

const preset = (w: Locator, name: string) => w.getByRole('button', { name, exact: true }).click();
const probs = async (w: Locator) => {
  const out: number[] = [];
  for (let x = 0; x <= 10; x++) out.push(await num(w.getByTestId(`p-${x}`)));
  return out;
};

async function open(page: Page) {
  await page.goto(URL);
  const w = page.locator('.widget.fulcrum');
  await ready(w);
  await w.locator('details.tbl summary').click();
  return w;
}

test('P1.D4 lesson loads, fits the screen, and sits at the expected URL', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); }
  });
  await expect(page.locator('h1')).toContainText('Expectation and variance');
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(errors).toEqual([]);
  await page.goto('/curriculum/');
  await expect(page.locator(`a[href="${URL}"]`).first()).toBeVisible();
});

test('P1.D4 widget: the fair die has mean 3.5, variance 35/12, and the shortcut formula agrees', async ({ page }) => {
  const w = await open(page);
  expect(await num(w.getByTestId('mean'))).toBeCloseTo(3.5, 3);
  expect(await num(w.getByTestId('ex2'))).toBeCloseTo(15.167, 3);
  expect(await num(w.getByTestId('var'))).toBeCloseTo(2.917, 3);
  expect(await num(w.getByTestId('sd'))).toBeCloseTo(1.708, 3);
  expect(await num(w.getByTestId('shortcut'))).toBeCloseTo(2.917, 3);
  const st = w.getByTestId('status');
  await expect(st).toContainText('Balanced: the fulcrum is at the mean');
  await expect(st).toContainText('No bar stands at 3.5');
  await checkLabels(w);
});

test('P1.D4 widget: presets give the verified means and variances, and the status is right for each', async ({ page }) => {
  const w = await open(page);
  const st = w.getByTestId('status');
  await preset(w, 'Two humps');
  expect(await num(w.getByTestId('mean'))).toBeCloseTo(5, 3);
  expect(await num(w.getByTestId('var'))).toBeCloseTo(11.8, 3);
  await expect(st).toContainText('No bar stands at 5');
  await checkLabels(w);
  await preset(w, 'One bar');
  expect(await num(w.getByTestId('mean'))).toBeCloseTo(4, 3);
  expect(await num(w.getByTestId('sd'))).toBe(0);
  await expect(st).toContainText('no spread');
  await expect(st).not.toContainText('No bar stands');
  await checkLabels(w);
  await preset(w, 'Skewed');
  expect(await num(w.getByTestId('mean'))).toBeCloseTo(1.47, 3);
  expect(await num(w.getByTestId('var'))).toBeCloseTo(2.349, 3);
  await checkLabels(w);
  await preset(w, 'Flat 0 to 10');
  expect(await num(w.getByTestId('mean'))).toBeCloseTo(5, 3);
  expect(await num(w.getByTestId('var'))).toBeCloseTo(10, 3);
  await expect(st).not.toContainText('No bar stands'); // 5 is a value with probability 1/11
  await checkLabels(w);
});

test('P1.D4 widget: dragging a bar renormalizes the others; arrow keys change a bar by 0.01', async ({ page }) => {
  const w = await open(page);
  await preset(w, 'Flat 0 to 10');
  const hit = w.getByTestId('bar-5');
  await hit.scrollIntoViewIfNeeded();
  const b = (await hit.boundingBox())!;
  const axisY = b.y + b.height; // y of the axis (probability 0); the plot is 150 px tall for 0..1
  await page.mouse.move(b.x + b.width / 2, axisY - 5);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, axisY - 75, { steps: 6 });
  await page.mouse.up();
  const p = await probs(w);
  expect(p[5]).toBeGreaterThan(0.45);
  expect(p[5]).toBeLessThan(0.55);
  expect(p.reduce((s, v) => s + v, 0)).toBeCloseTo(1, 1);
  expect(p[0]).toBeCloseTo(p[10], 3); // the others keep their proportions
  expect(await num(w.getByTestId('mean'))).toBeCloseTo(5, 2);
  // keyboard
  await hit.focus();
  const before = (await probs(w))[5];
  await page.keyboard.press('ArrowUp');
  const after = (await probs(w))[5];
  expect(after - before).toBeCloseTo(0.01, 2);
  await page.keyboard.press('Home');
  expect((await probs(w))[5]).toBe(0);
  expect((await probs(w)).reduce((s, v) => s + v, 0)).toBeCloseTo(1, 1);
});

test('P1.D4 widget: moving the fulcrum tips the plank towards the mean; the squared distance is smallest at the mean', async ({ page }) => {
  const w = await open(page);
  await w.getByRole('button', { name: 'Move the fulcrum myself' }).click();
  const slider = w.locator('input[type=range]').first();
  const st = w.getByTestId('status');
  await slider.fill('3.5');
  await expect(st).toContainText('Balanced: your fulcrum at 3.5 is at the mean');
  const atMean = await num(w.getByTestId('msq'));
  expect(atMean).toBeCloseTo(2.917, 3);
  await slider.fill('2');
  expect(await num(w.getByTestId('pull'))).toBeCloseTo(1.5, 2);
  await expect(st).toContainText('tips to the right');
  expect(await num(w.getByTestId('msq'))).toBeCloseTo(2.917 + 1.5 * 1.5, 2); // Var + (mean - c)^2
  await slider.fill('6');
  expect(await num(w.getByTestId('pull'))).toBeCloseTo(-2.5, 2);
  await expect(st).toContainText('tips to the left');
  expect(await num(w.getByTestId('msq'))).toBeCloseTo(2.917 + 2.5 * 2.5, 2);
  // the squared distance is smallest at the mean; the absolute distance for 1, 2, ... 6 is smallest at the median (any c from 3 to 4)
  expect(await num(w.getByTestId('mad'))).toBeCloseTo(2.5, 2);
  await checkLabels(w);
  // the beam really tips (the group has a rotation) and balanced is flat
  const rot = await w.locator('g.beam').evaluate((el) => getComputedStyle(el).transform);
  expect(rot).not.toBe('none');
});

test('P1.D4 widget: "Put the fulcrum at the mean" balances exactly, even when the mean is off the 0.1 grid', async ({ page }) => {
  const w = await open(page);
  await preset(w, 'Skewed');
  await w.getByRole('button', { name: 'Move the fulcrum myself' }).click();
  await w.locator('input[type=range]').first().fill('3');
  await expect(w.getByTestId('status')).toContainText('tips to the left');
  await w.getByTestId('to-mean').click();
  await expect(w.getByTestId('status')).toContainText('Balanced: your fulcrum at 1.47 is at the mean');
  expect(await num(w.getByTestId('pull'))).toBe(0);
  expect(await num(w.getByTestId('msq'))).toBeCloseTo(await num(w.getByTestId('var')), 3);
  await checkLabels(w);
});

test('P1.D4 widget: Y = aX + b follows the rules for the mean and the standard deviation', async ({ page }) => {
  const w = await open(page);
  await w.getByRole('button', { name: 'Show Y = aX + b' }).click();
  const sliders = w.locator('input[type=range]');
  for (const [a, b] of [[2, 1], [-1, 3], [0.5, -4], [0, 2], [-2, 5]]) {
    await sliders.nth(0).fill(String(a));
    await sliders.nth(1).fill(String(b));
    const meanRule = await num(w.getByTestId('y-mean-rule'));
    const meanDirect = await num(w.getByTestId('y-mean-direct'));
    expect(meanRule).toBeCloseTo(a * 3.5 + b, 2);
    expect(meanDirect).toBeCloseTo(meanRule, 2);
    const sdRule = await num(w.getByTestId('y-sd-rule'));
    expect(sdRule).toBeCloseTo(Math.abs(a) * 1.708, 2);
    expect(await num(w.getByTestId('y-sd-direct'))).toBeCloseTo(sdRule, 2);
    expect(await num(w.getByTestId('y-var-rule'))).toBeCloseTo(a * a * (35 / 12), 2);
    await checkLabels(w);
  }
  // after editing X the rules still hold
  await preset(w, 'Two humps');
  await sliders.nth(0).fill('-1.5');
  await sliders.nth(1).fill('4');
  expect(await num(w.getByTestId('y-mean-direct'))).toBeCloseTo(-1.5 * 5 + 4, 2);
  expect(await num(w.getByTestId('y-sd-direct'))).toBeCloseTo(1.5 * Math.sqrt(11.8), 2);
  await checkLabels(w);
});

test('P1.D4 widget: Lite Mode switches off the tilt animation', async ({ page }) => {
  const w = await open(page);
  await page.evaluate(() => { document.documentElement.dataset.lite = 'true'; window.dispatchEvent(new Event('lml-lite-change')); });
  await expect(w.locator('g.beam.still')).toHaveCount(1);
  expect(await w.locator('g.beam').evaluate((el) => getComputedStyle(el).transitionDuration)).toBe('0s');
});

test('P1.D4 display equations fit their box (Go-deeper boxes, answers and every tab open)', async ({ page }) => {
  await page.goto(URL, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
  for (const b of await page.getByRole('button', { name: 'Show answer' }).all()) await b.click();
  const wide = () => page.evaluate(() => [...document.querySelectorAll('.katex-display')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => (e.textContent ?? '').slice(0, 40)));
  expect(await wide()).toEqual([]);
  for (const name of ['Math', 'Code', 'Intuition']) {
    await page.getByRole('tab', { name }).first().click();
    expect(await wide(), `tab ${name}`).toEqual([]);
  }
});

test('P1.D4 Python cells run in the browser', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  const o0 = runners.nth(0).locator('.runner-out');
  await expect(o0).toContainText('E[X] = 3.5000   E[X^2] = 15.1667', { timeout: 90_000 });
  await expect(o0).toContainText('n = 100: sd of the average = 0.171');
  await expect(o0).toContainText('smallest squared error at c = 4.3, smallest absolute error at c = 2.0');
  await ready(runners.nth(1));
  await runners.nth(1).getByRole('button', { name: /Run/ }).click();
  const o1 = runners.nth(1).locator('.runner-out');
  await expect(o1).toContainText('expected fixed points of a shuffle of 5: 1.0', { timeout: 90_000 });
  await expect(o1).toContainText('Var(X+Z) = 0.0');
  await expect(o1).toContainText('var with n: 2.0   var with n-1: 2.5');
});
