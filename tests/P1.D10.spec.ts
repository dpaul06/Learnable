import { test, expect, type Page, type Locator } from '@playwright/test';

const URL = '/math/probability/maximum-likelihood-estimation/';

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

async function openGauss(page: Page) {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.widget.ls');
  await ready(w);
  return { w, errors };
}
async function openCoin(page: Page) {
  const errors = watchErrors(page);
  await page.goto(URL);
  const w = page.locator('.widget.coin');
  await ready(w);
  return { w, errors };
}

const setMu = (w: Locator, v: number) => w.locator('input[type=range]').nth(0).fill(String(v));
const setSigma = (w: Locator, v: number) => w.locator('input[type=range]').nth(1).fill(String(v));

/** Nothing in the widget may be wider than the widget, and SVG text must stay inside its SVG and not overlap. */
async function checkFits(w: Locator, label = '') {
  expect(await w.evaluate((el) => el.scrollWidth - el.clientWidth), `widget wider than its box ${label}`).toBeLessThanOrEqual(0);
  const bad = await w.evaluate((root) => {
    const out: string[] = [];
    for (const svgEl of root.querySelectorAll('svg')) {
      const svg = svgEl.getBoundingClientRect();
      const texts = [...svgEl.querySelectorAll('text')].filter((t) => (t.textContent ?? '').trim());
      const boxes = texts.map((t) => ({ s: (t.textContent ?? '').trim(), r: t.getBoundingClientRect() }));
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

test('P1.D10 lesson loads, fits the screen, and sits at the expected URL', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(URL);
  await expect(page.locator('h1')).toContainText('Maximum Likelihood Estimation');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await ready(page.locator('.widget.ls'));
  await ready(page.locator('.widget.coin'));
  expect(errors).toEqual([]);
});

// -------------------------------------------------------------------------------------------- Gaussian widget

test('P1.D10 Gaussian: the numbers quoted in the lesson (six points)', async ({ page }) => {
  const { w, errors } = await openGauss(page);
  await expect(w.getByTestId('ls-xbar')).toHaveText('4');
  await expect(w.getByTestId('ls-sighat')).toHaveText('1.3229');
  await expect(w.getByTestId('ls-best')).toHaveText('−10.19');
  await setMu(w, 4);
  await setSigma(w, 1);
  expect(await num(w.getByTestId('ls-ll'))).toBeCloseTo(-10.76, 2);
  await setSigma(w, 0.3);
  expect(await num(w.getByTestId('ls-ll'))).toBeCloseTo(-56.62, 2);
  await expect(w.getByTestId('ls-lik')).toHaveText('2.56e−25');
  await expect(w.getByTestId('ls-status')).toContainText('narrower than the best width');
  await setSigma(w, 5);
  expect(await num(w.getByTestId('ls-ll'))).toBeCloseTo(-15.38, 2);
  await expect(w.getByTestId('ls-status')).toContainText('wider than the best width');
  await expect(w.getByTestId('ls-status')).toContainText('μ is at the sample mean 4');
  expect(errors).toEqual([]);
});

test('P1.D10 Gaussian: the table of bars and the jump to the maximum', async ({ page }) => {
  const { w } = await openGauss(page);
  await w.getByTestId('ls-jump').click();
  await expect(w.getByTestId('ls-mu')).toHaveText('4');
  await expect(w.getByTestId('ls-sigma')).toHaveText('1.32');
  await expect(w.getByTestId('ls-ll')).toHaveText('−10.19');
  await expect(w.getByTestId('ls-gap')).toHaveText('0');
  await expect(w.getByTestId('ls-status')).toContainText('This is the maximum');
  await expect(w.getByTestId('ls-status')).toContainText('1.4491');
  await expect(w.getByTestId('ls-nll')).toHaveText('1.699');
  await w.locator('summary').click();
  await expect(w.getByTestId('ls-d-0')).toHaveText('0.0962');
  await expect(w.getByTestId('ls-d-2')).toHaveText('0.2808');
  await expect(w.getByTestId('ls-l-0')).toHaveText('−2.3416');
  // nudging σ leaves the maximum
  await setSigma(w, 1.5);
  await expect(w.getByTestId('ls-status')).not.toContainText('This is the maximum');
  expect(await num(w.getByTestId('ls-gap'))).toBeLessThan(0);
});

test('P1.D10 Gaussian: best μ keeps σ, best σ depends on μ, and the lower plot switches', async ({ page }) => {
  const { w } = await openGauss(page);
  await w.getByTestId('ls-best-mu').click();
  await expect(w.getByTestId('ls-mu')).toHaveText('4');
  await expect(w.getByTestId('ls-sigma')).toHaveText('1');
  await setMu(w, 3);
  await w.getByTestId('ls-best-sigma').click();
  // sum of squares about 3 is 16.5, so the best sigma is sqrt(16.5 / 6) = 1.658
  await expect(w.getByTestId('ls-sigma')).toHaveText('1.66');
  await expect(w.getByTestId('ls-status')).toContainText('best width for this centre');
  await expect(w.getByTestId('ls-status')).toContainText('1 to the left of the sample mean'.replace('1 to', '1 to'));
  await w.getByTestId('ls-tab-sigma').click();
  await expect(w.locator('.widget-row.tabs button[aria-pressed=true]')).toHaveText('Log-likelihood against σ');
  await expect(w.locator('svg').nth(1)).toHaveAttribute('aria-label', /against σ/);
  await w.getByTestId('ls-tab-mu').click();
  await expect(w.locator('svg').nth(1)).toHaveAttribute('aria-label', /against μ/);
});

test('P1.D10 Gaussian: every data set has the right maximum, and the edge cases say so', async ({ page }) => {
  const { w } = await openGauss(page);
  const cases: [string, string, string, string][] = [
    ['outlier', '5', '3.2787', '−15.64'],
    ['clusters', '4', '2.5331', '−14.09'],
  ];
  for (const [key, xbar, sh, best] of cases) {
    await w.getByTestId(`ls-p-${key}`).click();
    await expect(w.getByTestId('ls-xbar')).toHaveText(xbar);
    await expect(w.getByTestId('ls-sighat')).toHaveText(sh);
    await expect(w.getByTestId('ls-best')).toHaveText(best);
    await w.getByTestId('ls-jump').click();
    await expect(w.getByTestId('ls-ll')).toHaveText(best);
    await expect(w.getByTestId('ls-status')).toContainText('This is the maximum');
  }
  // all equal: no best sigma
  await w.getByTestId('ls-p-equal').click();
  await expect(w.getByTestId('ls-sighat')).toContainText('no best σ');
  await expect(w.getByTestId('ls-best')).toContainText('grows without bound');
  await expect(w.getByTestId('ls-status')).toContainText('Move μ to 4 first');
  await w.getByTestId('ls-best-mu').click();
  await expect(w.getByTestId('ls-status')).toContainText('There is no best σ');
  await expect(w.getByTestId('ls-status')).toContainText('4.16');
  await setSigma(w, 1);
  const a = await num(w.getByTestId('ls-ll'));
  await setSigma(w, 0.5);
  const b = await num(w.getByTestId('ls-ll'));
  expect(b - a).toBeCloseTo(6 * Math.LN2, 1); // halving sigma adds N ln 2
  await expect(w.getByTestId('ls-jump')).toHaveText('Jump to the narrowest σ');
  await w.getByTestId('ls-jump').click();
  await expect(w.getByTestId('ls-sigma')).toHaveText('0.05');
  expect(await num(w.getByTestId('ls-ll'))).toBeCloseTo(12.46, 1);
});

test('P1.D10 Gaussian: works by keyboard on the dot, and by dragging', async ({ page }) => {
  const { w } = await openGauss(page);
  const handle = w.getByTestId('ls-handle');
  await handle.focus();
  const before = await num(w.getByTestId('ls-mu'));
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect(await num(w.getByTestId('ls-mu'))).toBeCloseTo(before + 0.1, 2);
  await page.keyboard.press('Home');
  await expect(w.getByTestId('ls-mu')).toHaveText('0');
  await page.keyboard.press('End');
  await expect(w.getByTestId('ls-mu')).toHaveText('8');
  // drag in the top plot to the middle
  const box = (await w.getByTestId('ls-grab').boundingBox())!;
  await page.mouse.move(box.x + 5, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  expect(await num(w.getByTestId('ls-mu'))).toBeCloseTo(4, 0);
  // the lower plot drags σ when it shows σ
  await w.getByTestId('ls-tab-sigma').click();
  const low = (await w.getByTestId('ls-grab-low').boundingBox())!;
  await page.mouse.click(low.x + low.width * 0.25, low.y + low.height / 2);
  expect(await num(w.getByTestId('ls-sigma'))).toBeCloseTo(1, 0);
});

test('P1.D10 Gaussian: labels stay inside the pictures and the widget fits (several settings)', async ({ page }) => {
  const { w } = await openGauss(page);
  await checkFits(w, 'start');
  for (const key of ['outlier', 'clusters', 'equal', 'six']) {
    await w.getByTestId(`ls-p-${key}`).click();
    await checkFits(w, key);
    await w.getByTestId('ls-jump').click();
    await checkFits(w, `${key} maximum`);
    await setSigma(w, 0.1);
    await checkFits(w, `${key} narrow`);
    await w.getByTestId('ls-tab-sigma').click();
    await checkFits(w, `${key} sigma tab`);
    await w.getByTestId('ls-tab-mu').click();
  }
  await w.locator('summary').click();
  await checkFits(w, 'table open');
});

// -------------------------------------------------------------------------------------------- coin widget

test('P1.D10 coin: H, H, T gives the peak 2/3, likelihood 4/27 and area 1/12', async ({ page }) => {
  const { w, errors } = await openCoin(page);
  await expect(w.getByTestId('cl-data')).toHaveText('2 of 3');
  await expect(w.getByTestId('cl-hat')).toHaveText('0.667');
  await expect(w.getByTestId('cl-peak')).toHaveText('0.1481');
  await expect(w.getByTestId('cl-now')).toHaveText('0.125'); // theta starts at 0.5
  await expect(w.getByTestId('cl-area')).toHaveText('0.0833');
  await expect(w.getByTestId('cl-lnpeak')).toHaveText('−1.91');
  await expect(w.getByTestId('cl-status')).toContainText('not 1');
  await w.locator('input[type=range]').nth(2).fill('0.8');
  await expect(w.getByTestId('cl-now')).toHaveText('0.128');
  await w.locator('input[type=range]').nth(2).fill('0');
  await expect(w.getByTestId('cl-status')).toContainText('exactly 0');
  expect(errors).toEqual([]);
});

test('P1.D10 coin: more data sharpens the bump, and edge data warns', async ({ page }) => {
  const { w } = await openCoin(page);
  await w.getByTestId('cl-p-ten').click();
  await expect(w.getByTestId('cl-hat')).toHaveText('0.6');
  await expect(w.getByTestId('cl-status')).toContainText('0.155');
  await expect(w.getByTestId('cl-status')).toContainText('0.818 of its peak');
  await w.getByTestId('cl-p-hundred').click();
  await expect(w.getByTestId('cl-status')).toContainText('0.049');
  await expect(w.getByTestId('cl-status')).toContainText('0.134 of its peak');
  await expect(w.getByTestId('cl-peak')).toHaveText('5.908e−30');
  await expect(w.getByTestId('cl-area')).toContainText('e−31');
  await w.getByTestId('cl-v-log').click();
  await expect(w.locator('svg').first()).toHaveAttribute('aria-label', /log-likelihood/);
  await w.getByTestId('cl-p-hhh').click();
  await expect(w.getByTestId('cl-status')).toContainText('maximum-likelihood estimate is 1');
  await expect(w.getByTestId('cl-status')).toContainText('likelihood 0');
  await expect(w.getByTestId('cl-area')).toHaveText('0.25');
});

test('P1.D10 coin: keeping k valid when N shrinks, keyboard and fit', async ({ page }) => {
  const { w } = await openCoin(page);
  await w.getByTestId('cl-p-hundred').click();
  await w.locator('input[type=range]').nth(0).fill('10');
  await expect(w.getByTestId('cl-data')).toHaveText('10 of 10');
  const handle = w.getByTestId('cl-handle');
  await handle.focus();
  await page.keyboard.press('Home');
  await expect(w.getByTestId('cl-now')).toHaveText('0');
  await page.keyboard.press('End');
  await page.keyboard.press('PageDown');
  await page.keyboard.press('ArrowLeft');
  expect(await w.evaluate((el) => (el as HTMLElement).dataset.th)).toBe('0.89');
  for (const key of ['hht', 'hhh', 'ten', 'hundred']) {
    await w.getByTestId(`cl-p-${key}`).click();
    await checkFits(w, key);
    await w.getByTestId('cl-v-log').click();
    await checkFits(w, `${key} log`);
    await w.getByTestId('cl-v-lik').click();
  }
});

test('P1.D10 widgets work in Lite Mode and dark mode', async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('lml-lite', 'on'); } catch {} });
  await page.emulateMedia({ colorScheme: 'dark' });
  const { w } = await openGauss(page);
  await expect(page.locator('html')).toHaveAttribute('data-lite', 'true');
  await w.getByTestId('ls-jump').click();
  await expect(w.getByTestId('ls-ll')).toHaveText('−10.19');
  const c = page.locator('.widget.coin');
  await ready(c);
  await expect(c.getByTestId('cl-peak')).toHaveText('0.1481');
});

test('P1.D10 chips and buttons are at least 36 px tall and fit at this width', async ({ page }) => {
  await page.goto(URL);
  for (const sel of ['.widget.ls', '.widget.coin']) {
    const w = page.locator(sel);
    await ready(w);
    for (const b of await w.locator('button').all()) {
      const box = await b.boundingBox();
      expect(box!.height, await b.textContent()).toBeGreaterThanOrEqual(35.5);
    }
  }
});

test('P1.D10 display equations fit their box (Go-deeper boxes, answers and every tab open)', async ({ page }) => {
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

test('P1.D10 Python cells run in the browser', async ({ page }) => {
  test.skip(!process.env.NETWORK_TESTS, 'Downloads ~9 MB from a CDN; set NETWORK_TESTS=1 to run.');
  await page.goto(URL);
  const runners = page.locator('.runner');
  await ready(runners.nth(0));
  await runners.nth(0).getByRole('button', { name: /Run/ }).click();
  const o0 = runners.nth(0).locator('.runner-out');
  await expect(o0).toContainText('coin: best theta on the grid = 0.67', { timeout: 90_000 });
  await expect(o0).toContainText('closed form mu = 4.00, sigma = 1.3229');
  await expect(o0).toContainText('binary cross-entropy (average): 0.3635');
  await ready(runners.nth(1));
  await runners.nth(1).getByRole('button', { name: /Run/ }).click();
  const o1 = runners.nth(1).locator('.runner-out');
  await expect(o1).toContainText('step 100: theta = 0.6667, average NLL = 0.6365', { timeout: 90_000 });
  await expect(o1).toContainText('narrow component sigma = 0.001: log-likelihood =   -6.236');
});
